-- =====================================================================
-- MIGRACION: precios con vigencia e historial para Ofertas
-- Revisar y ejecutar manualmente en el SQL Editor de Supabase.
-- Es idempotente (se puede correr mas de una vez) y NO borra ni recrea nada.
-- =====================================================================

create extension if not exists btree_gist;

do $mig$
declare
  t_of text;
begin
  -- Tipo REAL del id de productos_descuento (bigint, uuid, int...)
  select format_type(a.atttypid, a.atttypmod) into t_of
  from pg_attribute a
  where a.attrelid = 'public.productos_descuento'::regclass
    and a.attname = 'id' and not a.attisdropped;
  if t_of is null then
    raise exception 'No se encontro productos_descuento.id';
  end if;

  -- Historial de precios (una fila por vigencia)
  if to_regclass('public.ofertas_precios') is null then
    execute format($f$
      create table public.ofertas_precios (
        id             bigint generated always as identity primary key,
        oferta_id      %s not null references public.productos_descuento(id) on delete cascade,
        precio         numeric(12,2) not null check (precio > 0),
        vigente_desde  date not null default current_date,
        vigente_hasta  date null,
        creado_en      timestamptz not null default now(),
        creado_por     text null,
        constraint ofertas_precios_rango_chk
          check (vigente_hasta is null or vigente_hasta >= vigente_desde),
        -- Imposible tener dos precios aplicables a la vez para la misma oferta
        constraint ofertas_precios_sin_solape
          exclude using gist (oferta_id with =, daterange(vigente_desde, vigente_hasta, '[]') with &&)
      )$f$, t_of);
  end if;

  -- Extension de descuento_empleados (solo ADD COLUMN, nada destructivo)
  alter table public.descuento_empleados
    add column if not exists precio_unitario_aplicado numeric(12,2),
    add column if not exists precio_id bigint,
    add column if not exists origen_precio text,
    add column if not exists descuento_pct numeric(5,2);

  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='descuento_empleados' and column_name='oferta_id') then
    execute format('alter table public.descuento_empleados add column oferta_id %s', t_of);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'descuento_empleados_oferta_fk') then
    alter table public.descuento_empleados
      add constraint descuento_empleados_oferta_fk
      foreign key (oferta_id) references public.productos_descuento(id) on delete set null;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'descuento_empleados_precio_fk') then
    alter table public.descuento_empleados
      add constraint descuento_empleados_precio_fk
      foreign key (precio_id) references public.ofertas_precios(id) on delete set null;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'descuento_empleados_origen_chk') then
    alter table public.descuento_empleados
      add constraint descuento_empleados_origen_chk
      check (origen_precio is null or origen_precio in ('oferta','manual'));
  end if;
end
$mig$;

-- Indices (consultas por articulo y vigencia)
create index if not exists ofertas_precios_oferta_vig_idx
  on public.ofertas_precios (oferta_id, vigente_desde desc);
create index if not exists productos_descuento_codigo_idx
  on public.productos_descuento (codigo);
create index if not exists descuento_empleados_oferta_idx
  on public.descuento_empleados (oferta_id);
create index if not exists descuento_empleados_precio_idx
  on public.descuento_empleados (precio_id);

-- Precio inicial de las ofertas ya existentes: vigente desde su fecha de
-- creacion, sin fecha final. (No toca ofertas que ya tengan historial.)
insert into public.ofertas_precios (oferta_id, precio, vigente_desde, creado_por)
select p.id, p.precio, coalesce(p.creado_en::date, current_date), 'migracion'
from public.productos_descuento p
where p.precio > 0
  and not exists (select 1 from public.ofertas_precios x where x.oferta_id = p.id);

-- RLS: lectura para usuarios autenticados; escritura SOLO via la funcion RPC
alter table public.ofertas_precios enable row level security;
drop policy if exists ofertas_precios_select on public.ofertas_precios;
create policy ofertas_precios_select on public.ofertas_precios
  for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- Precio vigente de un producto en una fecha (por codigo interno o barras)
-- ---------------------------------------------------------------------
create or replace function public.precio_oferta_vigente(p_codigos text[], p_fecha date default current_date)
returns table (
  oferta_id text, precio_id bigint, precio numeric,
  vigente_desde date, vigente_hasta date, descripcion text, codigo text
)
language sql stable security invoker set search_path = public
as $fn$
  select o.id::text, v.id, v.precio, v.vigente_desde, v.vigente_hasta,
         o.descripcion::text, o.codigo::text
  from public.productos_descuento o
  join public.ofertas_precios v on v.oferta_id = o.id
  where o.codigo::text = any(p_codigos)
    and v.vigente_desde <= p_fecha
    and (v.vigente_hasta is null or v.vigente_hasta >= p_fecha)
  order by v.vigente_desde desc, v.id desc
  limit 1;
$fn$;

-- ---------------------------------------------------------------------
-- Registrar un nuevo precio: cierra el anterior y crea el nuevo (atomico)
-- ---------------------------------------------------------------------
create or replace function public.registrar_precio_oferta(
  p_oferta_id text, p_precio numeric,
  p_desde date default current_date, p_hasta date default null
)
returns bigint
language plpgsql security definer set search_path = public
as $fn$
declare
  v_new bigint;
  v_choque date;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_precio is null or p_precio <= 0 then
    raise exception 'El precio debe ser mayor a 0';
  end if;
  p_desde := coalesce(p_desde, current_date);
  if p_hasta is not null and p_hasta < p_desde then
    raise exception 'La fecha final no puede ser anterior a la fecha de inicio';
  end if;

  -- Bloquea la oferta para que dos usuarios no registren a la vez
  perform 1 from public.productos_descuento o where o.id::text = p_oferta_id for update;
  if not found then
    raise exception 'La oferta % no existe', p_oferta_id;
  end if;

  -- Vigencia ambigua: ya hay un precio que empieza en esa fecha o despues
  select max(v.vigente_desde) into v_choque
  from public.ofertas_precios v
  join public.productos_descuento o on o.id = v.oferta_id
  where o.id::text = p_oferta_id and v.vigente_desde >= p_desde;
  if v_choque is not null then
    raise exception 'Ya existe un precio que inicia el % (igual o posterior al %). Usa una fecha de inicio posterior para evitar vigencias ambiguas.',
      to_char(v_choque, 'DD/MM/YYYY'), to_char(p_desde, 'DD/MM/YYYY');
  end if;

  -- Cierra el precio vigente el dia anterior al inicio del nuevo
  update public.ofertas_precios v
     set vigente_hasta = p_desde - 1
   where v.oferta_id in (select o.id from public.productos_descuento o where o.id::text = p_oferta_id)
     and v.vigente_desde < p_desde
     and (v.vigente_hasta is null or v.vigente_hasta >= p_desde);

  insert into public.ofertas_precios (oferta_id, precio, vigente_desde, vigente_hasta, creado_por)
  select o.id, p_precio, p_desde, p_hasta,
         coalesce(auth.jwt() ->> 'email', auth.uid()::text)
  from public.productos_descuento o where o.id::text = p_oferta_id
  returning id into v_new;

  -- productos_descuento.precio refleja el precio vigente HOY (lo lee la tabla de Ofertas)
  update public.productos_descuento o
     set precio = coalesce(
           (select v.precio from public.ofertas_precios v
             where v.oferta_id = o.id and v.vigente_desde <= current_date
               and (v.vigente_hasta is null or v.vigente_hasta >= current_date)
             order by v.vigente_desde desc limit 1),
           o.precio)
   where o.id::text = p_oferta_id;

  return v_new;
end
$fn$;

revoke all on function public.registrar_precio_oferta(text, numeric, date, date) from public, anon;
grant execute on function public.registrar_precio_oferta(text, numeric, date, date) to authenticated;
revoke all on function public.precio_oferta_vigente(text[], date) from public, anon;
grant execute on function public.precio_oferta_vigente(text[], date) to authenticated;

notify pgrst, 'reload schema';
