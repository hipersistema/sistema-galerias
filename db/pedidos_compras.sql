begin;
create schema if not exists hg_pedidos;
revoke all on schema hg_pedidos from public, anon, authenticated;

create table if not exists hg_pedidos.estado (
  fuente text primary key check (fuente in ('catalogo','stock')),
  version uuid, corte timestamptz
);
insert into hg_pedidos.estado(fuente) values ('catalogo'),('stock') on conflict do nothing;
create table if not exists hg_pedidos.lotes (
  ciclo uuid, numero integer, filas jsonb not null, recibido timestamptz default now(),
  primary key(ciclo,numero)
);
create table if not exists hg_pedidos.datos (
  fuente text references hg_pedidos.estado, id text, dato jsonb not null,
  primary key(fuente,id)
);
create index if not exists pedidos_barras on hg_pedidos.datos using gin ((dato->'barras')) where fuente='catalogo';
create index if not exists pedidos_nombre on hg_pedidos.datos ((dato->>'nombre'), id) where fuente='catalogo';
create table if not exists hg_pedidos.pedidos (
  id uuid primary key, autor uuid not null, revision int not null default 1,
  estado text not null check (estado in ('borrador','finalizado','anulado')),
  documento jsonb not null, actualizado timestamptz not null default now()
);
create index if not exists pedidos_historial on hg_pedidos.pedidos (autor,actualizado desc);

create or replace function public.pedidos_lote(ciclo_id uuid, indice int, cambios jsonb)
returns void language sql security definer set search_path='' as $$
  insert into hg_pedidos.lotes(ciclo,numero,filas) values(ciclo_id,indice,cambios)
  on conflict(ciclo,numero) do update set filas=excluded.filas;
$$;

create or replace function public.pedidos_publicar(origen text, ciclo_id uuid, anterior uuid,
  fecha timestamptz, paquetes int, total int, completo boolean, ultimo jsonb default '[]')
returns void language plpgsql security definer set search_path='' as $$
declare actual hg_pedidos.estado;
begin
  select * into strict actual from hg_pedidos.estado where fuente=origen for update;
  if actual.version is distinct from anterior and not completo then
    raise exception 'Requiere carga completa' using errcode='P4001';
  end if;
  if fecha <= actual.corte or fecha > now()+interval '1 minute' or total<1 or paquetes<0 then
    raise exception 'Corte inválido';
  end if;
  if (select count(*) from hg_pedidos.lotes where ciclo=ciclo_id and numero>=0 and numero<paquetes) <> paquetes then
    raise exception 'Carga incompleta';
  end if;
  if jsonb_array_length(ultimo)>0 then
    perform public.pedidos_lote(ciclo_id,paquetes,ultimo);
  end if;
  if completo then
    delete from hg_pedidos.datos where fuente=origen;
  else
    delete from hg_pedidos.datos d using hg_pedidos.lotes l, lateral jsonb_array_elements(l.filas) f
      where l.ciclo=ciclo_id and d.fuente=origen and d.id=f->>'id' and f ? 'baja';
  end if;
  insert into hg_pedidos.datos(fuente,id,dato)
    select origen, f->>'id', f-'id' from hg_pedidos.lotes l, lateral jsonb_array_elements(l.filas) f
    where l.ciclo=ciclo_id and not (f ? 'baja')
    on conflict(fuente,id) do update set dato=excluded.dato;
  if (select count(*) from hg_pedidos.datos where fuente=origen)<>total then
    raise exception 'Total incorrecto' using errcode='P4001';
  end if;
  update hg_pedidos.estado set version=ciclo_id,corte=fecha where fuente=origen;
  delete from hg_pedidos.lotes where ciclo=ciclo_id or recibido<now()-interval '1 day';
end $$;

create or replace function hg_pedidos.usuario() returns uuid language plpgsql stable set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or public.tiene_rol(array['admin','compras','sistemas']) is not true then
    raise insufficient_privilege;
  end if;
  return uid;
end $$;

-- Solo se publica la señal de actividad. El inventario queda fuera de Realtime.
create table if not exists public.pedidos_demanda (
  id int primary key check(id=1), hasta timestamptz not null
);
alter table public.pedidos_demanda enable row level security;
revoke all on public.pedidos_demanda from public,anon,authenticated;
grant select on public.pedidos_demanda to service_role;
insert into public.pedidos_demanda values(1,'epoch') on conflict do nothing;
do $$ begin
  if exists(select from pg_publication where pubname='supabase_realtime') and not exists(
    select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='pedidos_demanda'
  ) then alter publication supabase_realtime add table public.pedidos_demanda; end if;
end $$;

create or replace function public.pedidos_activar() returns void language plpgsql security definer set search_path='' as $$
begin
  perform hg_pedidos.usuario();
  update public.pedidos_demanda set hasta=now()+interval '10 minutes'
    where id=1 and hasta<now()+interval '9 minutes';
end $$;
revoke all on function public.pedidos_activar from public,anon;
grant execute on function public.pedidos_activar to authenticated;

-- Permiso efímero para fotos, sin enviar el JWT del usuario a la red local.
create table if not exists hg_pedidos.fotos_sesiones (
  permiso uuid primary key default gen_random_uuid(), vence timestamptz not null
);
create or replace function public.pedidos_fotos() returns uuid language plpgsql security definer set search_path='' as $$
declare llave uuid;
begin
  perform hg_pedidos.usuario();
  delete from hg_pedidos.fotos_sesiones where vence<now();
  insert into hg_pedidos.fotos_sesiones(vence) values(now()+interval '5 minutes') returning permiso into llave;
  return llave;
end $$;
create or replace function public.pedidos_permiso(llave uuid) returns timestamptz language sql stable security definer set search_path='' as $$
  select vence from hg_pedidos.fotos_sesiones where permiso=llave and vence>now();
$$;
revoke all on function public.pedidos_fotos,public.pedidos_permiso from public,anon,authenticated;
grant execute on function public.pedidos_fotos to authenticated;
grant execute on function public.pedidos_permiso to service_role;

create or replace function public.pedidos_proveedores(buscar text)
returns table(codigo text,nombre text) language plpgsql stable security definer set search_path='' as $$
begin
  perform hg_pedidos.usuario();
  return query select p.supply_id::text,p.nombre::text from public.proveedores p
    where length(trim(buscar))>=2 and (p.supply_id::text=buscar or strpos(lower(p.nombre),lower(buscar))>0)
    order by p.nombre limit 20;
end $$;
revoke all on function public.pedidos_proveedores from public,anon;
grant execute on function public.pedidos_proveedores to authenticated;

create table if not exists hg_pedidos.reglas (
  clave text primary key, incluir boolean not null, motivo text not null, nombre text not null,
  autor uuid, creado timestamptz not null default now(), activo boolean not null default true
);
insert into hg_pedidos.reglas(clave,incluir,motivo,nombre) values
 ('producto:008073',false,'Producto de prueba','%BERNICE%'),
 ('producto:048718',false,'Elaboración interna','1 POLLO A LA BROASTER'),
 ('producto:048719',false,'Elaboración interna','3 PIEZA POLLO BROASTER'),
 ('producto:048720',false,'Elaboración interna','5 PIEZA POLLO BROASTER')
on conflict do nothing;

create or replace function hg_pedidos.admin() returns boolean language sql stable set search_path='' as $$
  select exists(select from public.perfiles where id=auth.uid() and rol::text='admin');
$$;
create or replace function hg_pedidos.mapa() returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_object_agg(clave,incluir),'{}') from hg_pedidos.reglas where activo;
$$;
-- La ruta completa evita que GENERAL en un departamento coincida con otro.
create or replace function hg_pedidos.visible(m jsonb,codigo text,d jsonb) returns boolean
language sql immutable set search_path='' as $$
  select coalesce((m->>('producto:'||codigo))::boolean,
    (m->>('familia:'||(d->>'depto_id')||'/'||(d->>'categoria_id')||'/'||(d->>'familia_id')))::boolean,
    (m->>('categoria:'||(d->>'depto_id')||'/'||(d->>'categoria_id')))::boolean,
    (m->>('departamento:'||(d->>'depto_id')))::boolean,true);
$$;

create or replace function public.pedidos_reglas(tipo text default 'reglas',buscar text default '',inicio int default 0)
returns jsonb language plpgsql security definer stable set search_path='' as $$
declare m jsonb; lista jsonb; resumen jsonb;
begin
  if not hg_pedidos.admin() then raise insufficient_privilege; end if;
  m:=hg_pedidos.mapa();
  if tipo='reglas' then
    select jsonb_build_object('total',count(*),'visibles',count(*) filter(where hg_pedidos.visible(m,id,dato)))
      into resumen from hg_pedidos.datos where fuente='catalogo';
    select jsonb_agg(r) into lista from (
      select clave,nombre,motivo,incluir from hg_pedidos.reglas where activo
      and strpos(lower(clave||' '||nombre),lower(buscar))>0 order by creado desc,clave limit 21 offset greatest(0,inicio)
    ) r;
  elsif tipo in ('producto','departamento','categoria','familia') then
    select jsonb_agg(r) into lista from (
      select distinct tipo||':'||codigo clave, nombre, m->(tipo||':'||codigo) incluir
      from hg_pedidos.datos d cross join lateral (select
        case tipo when 'producto' then id when 'departamento' then dato->>'depto_id'
          when 'categoria' then (dato->>'depto_id')||'/'||(dato->>'categoria_id')
          else (dato->>'depto_id')||'/'||(dato->>'categoria_id')||'/'||(dato->>'familia_id') end codigo,
        case tipo when 'producto' then dato->>'nombre' when 'departamento' then dato->>'departamento'
          when 'categoria' then concat_ws(' / ',dato->>'departamento',dato->>'categoria')
          else concat_ws(' / ',dato->>'departamento',dato->>'categoria',dato->>'familia') end nombre
      ) v where fuente='catalogo' and nullif(codigo,'') is not null and codigo !~ '(^/|/$|//)'
        and strpos(lower(codigo||' '||coalesce(nombre,'')),lower(buscar))>0
      order by nombre,clave limit 21 offset greatest(0,inicio)
    ) r;
  else raise exception 'Tipo inválido'; end if;
  return jsonb_build_object('resumen',resumen,'filas',coalesce(lista,'[]'::jsonb));
end $$;

create or replace function public.pedidos_regla(objetivo text,accion text,razon text default '',prevista text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m jsonb; nuevo jsonb; cambios int; nombre_regla text; firma text; clase text:=split_part(objetivo,':',1);
begin
  if not hg_pedidos.admin() then raise insufficient_privilege; end if;
  if accion is null or accion not in ('incluir','excluir','quitar') or objetivo is null then raise exception 'Acción inválida'; end if;
  if prevista is not null then
    lock table hg_pedidos.reglas in share row exclusive mode;
    perform 1 from hg_pedidos.estado where fuente='catalogo' for share;
  end if;
  m:=hg_pedidos.mapa();
  if accion='quitar' then
    select nombre into nombre_regla from hg_pedidos.reglas where clave=objetivo and activo;
    nuevo:=m-objetivo;
  else
    if accion='incluir' and clase<>'producto' then raise exception 'Solo excepciones por producto'; end if;
    if coalesce(length(trim(razon)),0) not between 1 and 160 then raise exception 'Indica el motivo'; end if;
    select case clase when 'producto' then dato->>'nombre' when 'departamento' then dato->>'departamento'
      when 'categoria' then concat_ws(' / ',dato->>'departamento',dato->>'categoria')
      else concat_ws(' / ',dato->>'departamento',dato->>'categoria',dato->>'familia') end into nombre_regla
    from hg_pedidos.datos where fuente='catalogo' and objetivo=case clase
      when 'producto' then 'producto:'||id
      when 'departamento' then 'departamento:'||(dato->>'depto_id')
      when 'categoria' then 'categoria:'||(dato->>'depto_id')||'/'||(dato->>'categoria_id')
      when 'familia' then 'familia:'||(dato->>'depto_id')||'/'||(dato->>'categoria_id')||'/'||(dato->>'familia_id') end limit 1;
    nuevo:=m||jsonb_build_object(objetivo,accion='incluir');
  end if;
  if nombre_regla is null or objetivo ~ '(:$|:/|/$|//)' then raise exception 'Regla no disponible'; end if;
  select count(*),md5(jsonb_build_array(m,objetivo,accion,razon,array_agg(id order by id))::text) into cambios,firma
    from hg_pedidos.datos where fuente='catalogo' and hg_pedidos.visible(m,id,dato)<>hg_pedidos.visible(nuevo,id,dato);
  if prevista is not null then
    if prevista<>firma then raise exception 'El catálogo cambió. Revisa la regla nuevamente.'; end if;
    if accion='quitar' then
      update hg_pedidos.reglas set activo=false where clave=objetivo;
    else
      insert into hg_pedidos.reglas(clave,incluir,motivo,nombre,autor)
        values(objetivo,accion='incluir',trim(razon),nombre_regla,auth.uid())
        on conflict(clave) do update set incluir=excluded.incluir,motivo=excluded.motivo,nombre=excluded.nombre,
          autor=excluded.autor,creado=now(),activo=true;
    end if;
  end if;
  return jsonb_build_object('cambios',cambios,'firma',firma,'nombre',nombre_regla);
end $$;
revoke all on function public.pedidos_regla,public.pedidos_reglas from public,anon;
grant execute on function public.pedidos_regla,public.pedidos_reglas to authenticated;

create or replace function public.pedidos_pagina(buscar text default '', proveedor text default null,
  filtro text default 'todos', inicio int default 0, limite int default 25, etiqueta text default null,
  departamento text default null, familia text default null, marca text default null,
  categoria text default null, articulos text[] default null, dias int default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare pagina jsonb; firma text; tam int:=least(50,greatest(1,limite));
  stock_fecha timestamptz; catalogo_fecha timestamptz; reglas jsonb;
begin
  perform hg_pedidos.usuario();
  reglas:=hg_pedidos.mapa();
  select corte into stock_fecha from hg_pedidos.estado where fuente='stock';
  select corte into catalogo_fecha from hg_pedidos.estado where fuente='catalogo';
  select coalesce(jsonb_agg(q.fila),'[]') into pagina from (
    select jsonb_build_object('id',c.id,'nombre',c.dato->'nombre','factor',c.dato->'factor',
      'unidad',c.dato->'unidad','ventas',c.dato->'ventas','stock',s.dato) fila
    from hg_pedidos.datos c left join hg_pedidos.datos s on s.fuente='stock' and s.id=c.id
    where c.fuente='catalogo' and (buscar='' or c.id=buscar or (c.dato->'barras') ? buscar
      or strpos(lower(c.dato->>'nombre'),lower(buscar))>0)
    and (proveedor is null or exists(select from public.articulo_proveedor a
      where a.item_id=c.id and a.supply_id=proveedor))
    and (articulos is null or c.id=any(articulos))
    and hg_pedidos.visible(reglas,c.id,c.dato)
    and (departamento is null or strpos(lower(c.dato->>'departamento'),lower(departamento))>0)
    and (categoria is null or strpos(lower(c.dato->>'categoria'),lower(categoria))>0)
    and (familia is null or strpos(lower(c.dato->>'familia'),lower(familia))>0)
    and (marca is null or strpos(lower(c.dato->>'marca'),lower(marca))>0)
    and (filtro='todos' or (filtro='agotados' and stock_fecha>now()-interval '5 minutes'
      and (s.dato->>'total')::numeric<=0) or (filtro='reposicion' and stock_fecha>now()-interval '5 minutes'
      and catalogo_fecha>now()-interval '2 hours' and (s.dato->>'total')::numeric>=0
      and (s.dato->>'total')::numeric*30 < (c.dato->>'ventas')::numeric*dias))
    order by c.dato->>'nombre',c.id limit tam+1 offset greatest(0,inicio)
  ) q;
  firma:=md5(pagina::text);
  return jsonb_build_object('admin',hg_pedidos.admin(),'catalogo',catalogo_fecha,'stock',stock_fecha,'etiqueta',firma,
    'mas',jsonb_array_length(pagina)>tam,'filas',case when firma is distinct from etiqueta then pagina-tam end);
end $$;

create or replace function public.pedidos_guardar(p_id uuid, previa int, nuevo text, contenido jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare uid uuid:=hg_pedidos.usuario(); rev int;
begin
  if jsonb_typeof(contenido->'lineas') is distinct from 'array' or octet_length(contenido::text)>2000000 then
    raise exception 'Documento inválido';
  end if;
  if nuevo='finalizado' and (nullif(trim(contenido->>'proveedor'),'') is null or jsonb_array_length(contenido->'lineas')=0
    or exists(select from jsonb_array_elements(contenido->'lineas') l where nullif(l->>'id','') is null
      or jsonb_typeof(l->'cantidad') is distinct from 'number' or (l->>'cantidad')::numeric<=0)) then
    raise exception 'Pedido incompleto';
  end if;
  if nuevo='finalizado' and exists(
    select from jsonb_array_elements(contenido->'lineas') l left join hg_pedidos.datos c
      on c.fuente='catalogo' and c.id=l->>'id'
    where c.id is null or not hg_pedidos.visible(hg_pedidos.mapa(),c.id,c.dato)
  ) then raise exception 'Retira los artículos fuera del catálogo antes de finalizar.'; end if;
  if previa=0 and nuevo='borrador' then
    insert into hg_pedidos.pedidos(id,autor,estado,documento) values(p_id,uid,nuevo,contenido) returning revision into rev;
  else
    update hg_pedidos.pedidos set revision=revision+1,estado=nuevo,actualizado=now(),
      documento=case when nuevo='anulado' then documento else contenido end
      where id=p_id and autor=uid and revision=previa and (estado='borrador' or (estado='finalizado' and nuevo='anulado'))
      returning revision into rev;
    if not found then raise exception 'Revisa la versión del pedido'; end if;
  end if;
  return rev;
end $$;

create or replace function public.pedidos_historial(p_id uuid default null, inicio int default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=hg_pedidos.usuario();
begin
  return (select coalesce(jsonb_agg(q),'[]') from (
    select id,revision,estado,actualizado,documento->>'proveedor' proveedor,jsonb_array_length(documento->'lineas') productos,
      case when p_id is not null then documento end detalle from hg_pedidos.pedidos
    where autor=uid and (p_id is null or id=p_id) order by actualizado desc,id limit 20 offset greatest(0,inicio)
  ) q);
end $$;

revoke all on all tables in schema hg_pedidos from public,anon,authenticated;
revoke all on function public.pedidos_lote,public.pedidos_publicar from public,anon,authenticated;
grant execute on function public.pedidos_lote,public.pedidos_publicar to service_role;
revoke all on function public.pedidos_pagina,public.pedidos_guardar,public.pedidos_historial from public,anon;
grant execute on function public.pedidos_pagina,public.pedidos_guardar,public.pedidos_historial to authenticated;
commit;
