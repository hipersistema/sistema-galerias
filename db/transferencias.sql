begin;
create schema if not exists hg_transfer;
revoke all on schema hg_transfer from public, anon, authenticated;

create table if not exists hg_transfer.permisos (
  usuario uuid primary key references auth.users(id) on delete cascade,
  solicitar boolean not null, preparar boolean not null, supervisar boolean not null
);
alter table hg_transfer.permisos add column if not exists perfil text;
create or replace view hg_transfer.accesos as
select p.id, coalesce(nullif(trim(p.nombre_visible),''),'#'||left(p.id::text,8)) nombre,
  p.rol='admin' administrador,
  p.rol='admin' or coalesce(a.solicitar,p.rol='supervisor') solicitar,
  p.rol<>'admin' and coalesce(a.preparar,false) preparar,
  p.rol='admin' or coalesce(a.supervisar,false) supervisar,
  case when p.rol='admin' then case when a.perfil='sistemas' then 'sistemas' else 'admin' end
    when a.perfil not in ('admin','sistemas') then a.perfil
    when a.preparar then 'almacen' when p.rol='supervisor' then 'supervisor'
    when a.solicitar then 'pasillero' else p.rol end perfil,
  p.rol='admin' and coalesce(a.perfil='sistemas',false) sistemas
from public.perfiles p left join hg_transfer.permisos a on a.usuario=p.id
where p.rol in ('admin','empleado','supervisor','recepcion','compras');

create table if not exists hg_transfer.pedidos (
  id bigint generated always as identity primary key,
  clave uuid not null, solicitante uuid not null, nombre text not null,
  estado text not null default 'pendiente' check(estado in ('pendiente','preparando','entregado','agotado','cancelado')),
  productos jsonb not null, cantidades jsonb, preparador uuid, encargado text,
  creado timestamptz not null default now(), iniciado timestamptz, terminado timestamptz,
  cerrado_por uuid, revision int not null default 0, unique(solicitante,clave)
);
create index if not exists transfer_cola on hg_transfer.pedidos(terminado, creado);
alter table hg_transfer.pedidos add column if not exists nota text;
alter table hg_transfer.pedidos add column if not exists nota_entrega text;
alter table hg_transfer.pedidos add column if not exists directo boolean not null default false;
alter table hg_transfer.pedidos add column if not exists ajustes jsonb;
alter table hg_transfer.pedidos add column if not exists por_unidades boolean not null default false;
create table if not exists hg_transfer.responsables (
  unico boolean primary key default true check(unico), almacen text not null, piso text not null
);
insert into hg_transfer.responsables(almacen,piso) values('Oscar Rojas','Jonathan Mago') on conflict do nothing;
create table if not exists hg_transfer.tandas (
  id bigint generated always as identity primary key, inversa boolean not null,
  operador uuid not null, responsable text not null, envia text not null, recibe text not null,
  estado text not null default 'preparacion' check(estado in ('preparacion','proceso','liquidada','anulada')),
  posline text unique, creado timestamptz not null default now(), cerrado timestamptz,
  revision int not null default 0, paso int not null default 0, detalle jsonb not null
);
alter table hg_transfer.tandas add column if not exists marcados int[] not null default '{}';
create table if not exists hg_transfer.movimientos (
  id bigint generated always as identity primary key, pedido bigint not null references hg_transfer.pedidos,
  linea int not null, codigo text not null, nombre text not null, factor int,
  unidades int not null check(unidades>0), de_piso int not null default 0 check(de_piso between 0 and unidades),
  neto int not null check(neto between 0 and unidades), devuelto int not null default 0 check(devuelto between 0 and unidades),
  origen bigint references hg_transfer.movimientos, saldo int not null default 0 check(saldo between 0 and unidades),
  decision text check(decision in ('piso','inversa','ajuste')), resuelto_por uuid, resuelto timestamptz,
  tanda bigint references hg_transfer.tandas, actor uuid not null, responsable text not null, creado timestamptz not null default now(),
  clave uuid unique
);
create index if not exists transfer_mov_pedido on hg_transfer.movimientos(pedido);
create index if not exists transfer_mov_tanda on hg_transfer.movimientos(tanda);
create index if not exists transfer_mov_codigo on hg_transfer.movimientos(codigo,creado);
create table if not exists hg_transfer.consumos (
  salida bigint references hg_transfer.movimientos, reempaque bigint references hg_transfer.movimientos,
  cantidad int not null check(cantidad>0), primary key(salida,reempaque)
);
create table if not exists hg_transfer.bitacora (
  tanda bigint references hg_transfer.tandas, accion text, actor uuid, nombre text, momento timestamptz default now(), motivo text
);
create table if not exists hg_transfer.eventos (
  pedido bigint references hg_transfer.pedidos, momento timestamptz default now(),
  actor uuid not null, accion text not null, asignado uuid
);
revoke all on all tables in schema hg_transfer from public,anon,authenticated;

create or replace function hg_transfer.factor(codigo text) returns int language sql stable set search_path='' as $$
  select case when dato->>'factor' ~ '^[1-9][0-9]{0,3}$' then (dato->>'factor')::int end
    from hg_pedidos.datos where fuente='catalogo' and id=codigo;
$$;

-- Los pedidos anteriores conservan su presentación; no se recalculan entregas históricas.
update hg_transfer.pedidos p set productos=(select jsonb_agg(x||jsonb_build_object('factor',hg_transfer.factor(x->>'codigo')) order by i)
  from jsonb_array_elements(p.productos) with ordinality a(x,i)), por_unidades=true
where terminado is null and not por_unidades;

create or replace function hg_transfer.despachar(p hg_transfer.pedidos,cant jsonb,ajustes jsonb) returns void
language plpgsql set search_path='' as $$
declare x jsonb; a jsonb; i int; solicitado int; cantidad int; f int; saldo_piso int; usado int;
  salida bigint; r hg_transfer.movimientos;
begin
  if jsonb_typeof(cant) is distinct from 'array' or jsonb_array_length(cant)<>jsonb_array_length(p.productos)
    or jsonb_typeof(ajustes) is distinct from 'array' or jsonb_array_length(ajustes)<>jsonb_array_length(cant)
    then raise exception 'cantidades'; end if;
  for i in 0..jsonb_array_length(cant)-1 loop
    x:=p.productos->i; a:=ajustes->i; f:=(x->>'factor')::int;
    solicitado:=(x->>'cantidad')::int * case when x->>'unidad'='unidad' then 1 else f end;
    if solicitado is null then raise exception 'factor'; end if;
    if jsonb_typeof(cant->i)<>'number' or (cant->>i) !~ '^(0|[1-9][0-9]{0,8})$' or jsonb_typeof(a)<>'object'
      or coalesce(a->>'piso','0') !~ '^[0-9]{1,9}$' or octet_length(a::text)>3000 then raise exception 'cantidades'; end if;
    cantidad:=(cant->>i)::int; saldo_piso:=coalesce((a->>'piso')::int,0);
    if cantidad>solicitado or saldo_piso>cantidad then raise exception 'cantidades'; end if;
    if cantidad<solicitado and (coalesce(a->>'motivo','') not in ('insuficiente','agotado','no_localizado','averiado','otro')
      or (a->>'motivo'='otro' and coalesce(trim(a->>'nota'),'')='')) then raise exception 'motivo'; end if;
    if cantidad=0 then continue; end if;
    insert into hg_transfer.movimientos(pedido,linea,codigo,nombre,factor,unidades,de_piso,neto,actor,responsable)
      values(p.id,i,x->>'codigo',x->>'nombre',f,cantidad,saldo_piso,cantidad-saldo_piso,p.preparador,p.encargado) returning id into salida;
    if saldo_piso>0 then
      for r in select * from hg_transfer.movimientos where codigo=x->>'codigo' and saldo>0 order by id for update loop
        usado:=least(saldo_piso,r.saldo);
        update hg_transfer.movimientos set saldo=saldo-usado where id=r.id;
        insert into hg_transfer.consumos values(salida,r.id,usado);
        saldo_piso:=saldo_piso-usado;
        exit when saldo_piso=0;
      end loop;
      if saldo_piso<>0 then raise exception 'saldo'; end if;
    end if;
  end loop;
end $$;

create or replace function hg_transfer.control(yo hg_transfer.accesos,accion text,d jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  m hg_transfer.movimientos; original hg_transfer.movimientos; lote hg_transfer.tandas;
  filas jsonb; detalle jsonb; n int; sentido boolean;
  deposito text:=trim(d->>'almacen'); piso text:=trim(d->>'piso');
  opcion text:=d->>'decision'; seccion text:=d->>'seccion'; numero text:=trim(d->>'posline');
  dia date:=(d->>'dia')::date; seleccion jsonb:=d->'seleccion';
begin
  if not yo.administrador and not (yo.preparar and
    (accion='devolver' or (accion='panel' and coalesce(seccion,'') in ('devolver','reempaques')))) then
    raise exception 'acceso';
  end if;
  if accion='panel' then
    if seccion='solicitudes' then
      select jsonb_agg(jsonb_build_object('pedido',p.id,'solicitante',p.nombre,'estado',p.estado,
        'creado',p.creado,'encargado',p.encargado,'directo',p.directo,'productos',p.productos) order by p.creado,p.id)
      into filas from hg_transfer.pedidos p where p.terminado is null;
    elsif seccion in ('tandas','historial') then
      select jsonb_agg(to_jsonb(t)-'detalle' order by id desc) into filas from hg_transfer.tandas t
        where (cerrado is null and seccion='tandas') or (cerrado at time zone 'America/Caracas')::date=coalesce(dia,(now() at time zone 'America/Caracas')::date);
    else
      select jsonb_agg(to_jsonb(v) order by v.id desc) into filas from (
        select mov.*,p.nombre solicitante,p.solicitante pasillero_id,p.preparador almacen_id,p.directo,
          p.encargado,p.nota,p.nota_entrega,p.ajustes->mov.linea ajuste,p.productos->mov.linea solicitado,
          o.tanda tanda_original,o.neto disponible,lt.estado estado_original,lt.posline referencia,
          doc.posline,doc.responsable operador,doc.estado estado_documento,
          (select jsonb_agg(c.reempaque) from hg_transfer.consumos c where c.salida=mov.id) resguardos
        from hg_transfer.movimientos mov join hg_transfer.pedidos p on p.id=mov.pedido
        left join hg_transfer.movimientos o on o.id=mov.origen
        left join hg_transfer.tandas lt on lt.id=o.tanda
        left join hg_transfer.tandas doc on doc.id=mov.tanda
        where case seccion
          when 'pendientes' then mov.neto>0 and mov.tanda is null
          when 'reempaques' then mov.origen is not null and (mov.decision is null or mov.saldo>0 or (mov.creado at time zone 'America/Caracas')::date=dia)
          when 'devolver' then yo.preparar and mov.origen is null and mov.devuelto<mov.unidades and (mov.creado at time zone 'America/Caracas')::date=dia
          when 'movimientos' then (mov.creado at time zone 'America/Caracas')::date=dia
          else false end
      ) v;
    end if;
    return jsonb_build_object('filas',coalesce(filas,'[]'),
      'jornada',case when seccion='movimientos' then (
        select coalesce(jsonb_agg(to_jsonb(j) order by j.creado desc,j.pedido desc),'[]') from (
          select p.id pedido,p.nombre solicitante,p.solicitante pasillero_id,p.preparador almacen_id,p.encargado,
            p.creado,p.estado,p.directo,p.productos,p.cantidades,p.ajustes,p.por_unidades,p.nota,p.nota_entrega,
            coalesce(p.terminado,p.iniciado) actividad,
            (p.creado at time zone 'America/Caracas')::date=dia enviado_hoy,
            (coalesce(p.terminado,p.iniciado) at time zone 'America/Caracas')::date=dia almacen_hoy
          from hg_transfer.pedidos p where (p.creado at time zone 'America/Caracas')::date=dia
            or (coalesce(p.terminado,p.iniciado) at time zone 'America/Caracas')::date=dia
        ) j) end,
      'activas',case when seccion='pendientes' then (
        select jsonb_agg(to_jsonb(t)-'detalle' order by id desc) from hg_transfer.tandas t where cerrado is null) end,
      'devoluciones',case when seccion='movimientos' and yo.sistemas then (
        select count(*) from hg_transfer.movimientos where origen is not null and decision is null) end,
      'config',case when yo.sistemas then (select to_jsonb(r) from hg_transfer.responsables r) end);
  end if;
  if accion='ver_tanda' then
    return (select to_jsonb(t)||jsonb_build_object('eventos',(select jsonb_agg(to_jsonb(b) order by momento) from hg_transfer.bitacora b where b.tanda=t.id),
      'origenes',(select jsonb_object_agg(mov.id,jsonb_build_object('solicitante',p.nombre,'encargado',p.encargado,
        'pasillero_id',p.solicitante,'almacen_id',p.preparador,'directo',p.directo,
        'creado',mov.creado,'nota',p.nota,'nota_entrega',p.nota_entrega,'ajuste',p.ajustes->mov.linea,'solicitado',p.productos->mov.linea,'de_piso',mov.de_piso,
        'resguardos',(select jsonb_agg(c.reempaque) from hg_transfer.consumos c where c.salida=mov.id)))
        from jsonb_array_elements(t.detalle) g cross join lateral jsonb_array_elements(g->'movimientos') x
        join hg_transfer.movimientos mov on mov.id=(x->>'id')::bigint join hg_transfer.pedidos p on p.id=mov.pedido))
      from hg_transfer.tandas t where id=(d->>'id')::bigint);
  end if;
  if accion='devolver' and yo.preparar then
    select * into m from hg_transfer.movimientos where id=(d->>'id')::bigint and origen is null for update;
    n:=(d->>'unidades')::int;
    if m.id is null or n is null or n<1 or n>m.unidades-m.devuelto or (d->>'clave') is null
      or (d->>'devuelto')::int is distinct from m.devuelto then raise exception 'actualizado'; end if;
    insert into hg_transfer.movimientos(pedido,linea,codigo,nombre,factor,unidades,neto,origen,actor,responsable,clave)
      values(m.pedido,m.linea,m.codigo,m.nombre,m.factor,n,0,m.id,yo.id,yo.nombre,(d->>'clave')::uuid);
    update hg_transfer.movimientos set devuelto=devuelto+n where id=m.id;
    return '{}';
  end if;
  if not yo.sistemas then raise exception 'acceso'; end if;
  if accion='resolver' then
    select * into m from hg_transfer.movimientos where id=(d->>'id')::bigint and origen is not null and decision is null for update;
    if not found then raise exception 'actualizado'; end if;
    select * into original from hg_transfer.movimientos where id=m.origen for update;
    if opcion='ajuste' and original.tanda is null and original.neto>=m.unidades then
      update hg_transfer.movimientos set neto=neto-m.unidades where id=original.id;
    elsif opcion='inversa' then
      if original.neto>0 and not exists(select from hg_transfer.tandas where id=original.tanda and estado='liquidada') then raise exception 'liquidacion'; end if;
    elsif opcion is distinct from 'piso' then raise exception 'actualizado'; end if;
    update hg_transfer.movimientos set decision=opcion,resuelto=now(),resuelto_por=yo.id,
      saldo=case when opcion='piso' then unidades else 0 end, neto=case when opcion='inversa' then unidades else 0 end where id=m.id;
    return '{}';
  end if;
  if accion='responsables' then
    if coalesce(length(trim(d->>'almacen')),0) not between 1 and 120 or coalesce(length(trim(d->>'piso')),0) not between 1 and 120 then raise exception 'responsables';end if;
    update hg_transfer.responsables set almacen=trim(d->>'almacen'),piso=trim(d->>'piso');return '{}';
  end if;
  if accion='crear_tanda' then
    sentido:=(d->>'inversa')::boolean;
    if jsonb_typeof(seleccion) is distinct from 'object' or seleccion='{}' or sentido is null then raise exception 'seleccion';end if;
    perform 1 from hg_transfer.movimientos where seleccion ? id::text order by id for update;
    select jsonb_object_agg(id::text,neto) into filas from hg_transfer.movimientos
      where seleccion ? id::text and neto>0 and tanda is null and (origen is not null)=sentido;
    if filas is distinct from seleccion then raise exception 'actualizado';end if;
    select jsonb_agg(to_jsonb(g) order by codigo) into detalle from (
      select codigo,min(nombre) nombre,case when count(factor)=count(*) and min(factor)=max(factor) then min(factor) end factor,
        sum(neto) total, jsonb_agg(jsonb_build_object('id',id,'pedido',pedido,'unidades',neto) order by id) movimientos
      from hg_transfer.movimientos where seleccion ? id::text group by codigo
    ) g;
    if exists(select from jsonb_array_elements(detalle) e where e->>'factor' is null) then raise exception 'factor';end if;
    if not (d ? 'almacen' or d ? 'piso') then
      select r.almacen,r.piso into deposito,piso from hg_transfer.responsables r;
    end if;
    if coalesce(length(deposito),0) not between 1 and 120 or coalesce(length(piso),0) not between 1 and 120 then raise exception 'responsables';end if;
    insert into hg_transfer.tandas(inversa,operador,responsable,envia,recibe,detalle) values(sentido,yo.id,yo.nombre,
      case when sentido then piso else deposito end,case when sentido then deposito else piso end,detalle) returning * into lote;
    update hg_transfer.movimientos set tanda=lote.id where seleccion ? id::text;
  else
    select * into lote from hg_transfer.tandas where id=(d->>'id')::bigint and cerrado is null for update;
    if not found or lote.revision is distinct from (d->>'revision')::int then raise exception 'actualizado';end if;
    if accion='asumir' then
      lote.operador:=yo.id;lote.responsable:=yo.nombre;
    elsif lote.operador<>yo.id then raise exception 'acceso';
    elsif accion='proceso' and lote.estado='preparacion' and numero ~ '^[1-9][0-9]{0,17}$' then
      lote.estado:='proceso';lote.posline:=numero;
    elsif accion='liquidar' and lote.estado='proceso' and numero=lote.posline then
      lote.estado:='liquidada';lote.cerrado:=now();
    elsif accion='paso' and (d->>'paso')::int between 0 and jsonb_array_length(lote.detalle)-1 then
      lote.paso:=(d->>'paso')::int;
      if d->>'marcado' is not null then
        lote.marcados:=array_remove(lote.marcados,lote.paso);
        if (d->>'marcado')::boolean then lote.marcados:=array_append(lote.marcados,lote.paso);end if;
      end if;
    elsif accion='anular' and length(trim(d->>'motivo')) between 1 and 500 then
      lote.estado:='anulada';lote.cerrado:=now();
      update hg_transfer.movimientos set tanda=null where tanda=lote.id;
    else raise exception 'estado'; end if;
    update hg_transfer.tandas set estado=lote.estado,posline=lote.posline,operador=lote.operador,responsable=lote.responsable,
      cerrado=lote.cerrado,paso=lote.paso,marcados=lote.marcados,revision=revision+1 where id=lote.id returning * into lote;
  end if;
  if accion<>'paso' then insert into hg_transfer.bitacora values(lote.id,accion,yo.id,yo.nombre,now(),left(d->>'motivo',500)); end if;
  return to_jsonb(lote);
end $$;

create or replace function hg_transfer.productos_con_barras(productos jsonb) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_agg(x || jsonb_build_object('codigo_barras',coalesce(
    nullif(nullif(trim(x->>'codigo_barras'),''),x->>'codigo'),
    (select trim(barra) from hg_pedidos.datos cat
     cross join lateral jsonb_array_elements_text(case when jsonb_typeof(cat.dato->'barras')='array'
       then cat.dato->'barras' else '[]'::jsonb end) with ordinality b(barra,pos)
     where cat.fuente='catalogo' and cat.id=x->>'codigo' and trim(barra) not in ('',x->>'codigo')
     order by pos limit 1)
  )) order by i)
  from jsonb_array_elements(productos) with ordinality a(x,i);
$$;
revoke all on function hg_transfer.productos_con_barras(jsonb) from public,anon,authenticated;

create or replace function public.hg_transferencias(accion text, datos jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  yo hg_transfer.accesos; destino hg_transfer.accesos; pedido hg_transfer.pedidos;
  items jsonb := datos->'productos'; cant jsonb := datos->'cantidades';
  almacen boolean; aviso text; resultado jsonb; perfil_nuevo text:=datos->>'perfil';
  directo boolean:=accion='directo'; item jsonb; f int; productos_normalizados jsonb:='[]';
begin
  select * into yo from hg_transfer.accesos where id=auth.uid();
  if not found then raise exception 'acceso'; end if;
  almacen := yo.preparar or yo.supervisar;
  if accion='permisos' then
    if datos ? 'usuario' then
      if not yo.administrador then raise exception 'acceso'; end if;
      select * into destino from hg_transfer.accesos where id=(datos->>'usuario')::uuid;
      if not found then raise exception 'usuario'; end if;
      if perfil_nuevo is not null then
        if destino.administrador then
          if not yo.sistemas or perfil_nuevo not in ('sistemas','admin') then raise exception 'acceso'; end if;
        elsif perfil_nuevo not in ('empleado','almacen','pasillero','asist_farmacia','supervisora_caja','seguridad','supervisor','jefe_almacen','cajera','promotora','vendedora','compras','recepcion') then raise exception 'perfil'; end if;
        insert into hg_transfer.permisos(usuario,perfil,solicitar,preparar,supervisar)
          values(destino.id,perfil_nuevo,perfil_nuevo in ('pasillero','asist_farmacia','supervisora_caja','seguridad','supervisor'),perfil_nuevo in ('almacen','jefe_almacen'),perfil_nuevo='jefe_almacen')
        on conflict(usuario) do update set perfil=excluded.perfil,solicitar=excluded.solicitar,preparar=excluded.preparar,supervisar=excluded.supervisar;
      elsif datos ? 'solicitar' and not destino.administrador and not exists(select from hg_transfer.permisos where usuario=destino.id and perfil is not null) then
        insert into hg_transfer.permisos(usuario,solicitar,preparar,supervisar) values(destino.id,(datos->>'solicitar')::boolean,
          (datos->>'preparar')::boolean,(datos->>'supervisar')::boolean)
        on conflict(usuario) do update set solicitar=excluded.solicitar,preparar=excluded.preparar,supervisar=excluded.supervisar;
      end if;
      select * into yo from hg_transfer.accesos where id=destino.id;
    end if;
    return to_jsonb(yo);
  end if;
  if not (almacen or yo.solicitar) then raise exception 'acceso'; end if;
  if accion='factor' then return jsonb_build_object('factor',hg_transfer.factor(datos->>'codigo')); end if;
  if accion='saldos' and yo.preparar then
    return (select coalesce(jsonb_object_agg(codigo,total),'{}') from (select codigo,sum(saldo) total from hg_transfer.movimientos where saldo>0 group by codigo) q);
  end if;
  if accion in ('panel','devolver','resolver','crear_tanda','asumir','proceso','liquidar','anular','paso','responsables','auditoria','ver_tanda') then
    return hg_transfer.control(yo,accion,datos);
  end if;
  if accion='personal' and yo.supervisar then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by nombre),'[]') from hg_transfer.accesos where preparar);
  end if;
  if accion in ('cola','historial') then
    select coalesce(jsonb_agg(to_jsonb(q)),'[]') into resultado from (
      select id,nombre,estado,preparador,encargado,creado,terminado,revision,jsonb_array_length(productos) total
      from hg_transfer.pedidos where (almacen or solicitante=yo.id)
        and (terminado is null)=(accion='cola')
        and (accion='cola' or terminado<coalesce((datos->>'antes')::timestamptz,'infinity'))
      order by terminado desc, (preparador=yo.id) desc nulls last, creado,id limit case when accion='historial' then 40 end
    ) q;
    return resultado;
  end if;
  if (accion='enviar' and yo.solicitar) or (directo and yo.preparar) then
    if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 200
      or exists(select from jsonb_array_elements(items) x where
        coalesce(length(trim(x->>'nombre')),0) not between 1 and 500 or coalesce(length(trim(x->>'codigo')),0) not between 1 and 100
        or coalesce(x->>'unidad','') not in ('caja','bulto','display','paquete','unidad','empaque')
        or coalesce(x->>'cantidad','') !~ '^[1-9][0-9]{0,4}$' or jsonb_typeof(x->'cantidad')<>'number'
        or octet_length(x::text)>5000)
      or exists(select from jsonb_array_elements(items) x group by x->>'codigo',x->>'unidad' having count(*)>1)
    then raise exception 'productos'; end if;
    if directo and coalesce(trim(datos->>'solicitado'),'')='' then raise exception 'solicitado'; end if;
    for item in select value from jsonb_array_elements(items) loop
      f:=hg_transfer.factor(item->>'codigo');
      if item->>'unidad'<>'unidad' and (f is null or (item ? 'factor' and f is distinct from (item->>'factor')::int)) then raise exception 'factor'; end if;
      productos_normalizados:=productos_normalizados||jsonb_build_array(item||jsonb_build_object('factor',f));
    end loop;
    items:=productos_normalizados;
    insert into hg_transfer.pedidos(clave,solicitante,nombre,productos,nota,directo,por_unidades)
      values((datos->>'clave')::uuid,yo.id,case when directo then left(trim(datos->>'solicitado'),120) else yo.nombre end,items,
        nullif(left(trim(datos->>'nota'),500),''),directo,true)
      on conflict do nothing returning * into pedido;
    if not found then
      select * into pedido from hg_transfer.pedidos where solicitante=yo.id and clave=(datos->>'clave')::uuid;
      if pedido.productos<>items then raise exception 'duplicado'; end if;
      return to_jsonb(pedido);
    end if;
    if directo then
      update hg_transfer.pedidos set preparador=yo.id, encargado=yo.nombre,estado='preparando',iniciado=now() where id=pedido.id returning * into pedido;
    else aviso:='transferencia'; end if;
  else
    select * into pedido from hg_transfer.pedidos where id=(datos->>'id')::bigint and (almacen or solicitante=yo.id) for update;
    if not found then raise exception 'acceso'; end if;
    if accion='detalle' then
      pedido.productos:=hg_transfer.productos_con_barras(pedido.productos);
      return to_jsonb(pedido);
    end if;
    if pedido.terminado is not null or pedido.revision is distinct from (datos->>'revision')::int then raise exception 'actualizado'; end if;
    if accion='tomar' and yo.preparar and pedido.estado='pendiente' then
      destino:=yo;
    elsif accion='asignar' and yo.supervisar then
      select * into destino from hg_transfer.accesos where id=(datos->>'usuario')::uuid and preparar;
      if not found then raise exception 'usuario'; end if;
      if destino.id<>yo.id then aviso:='asignacion'; end if;
    elsif accion='cancelar' and (yo.supervisar or (pedido.solicitante=yo.id and pedido.estado='pendiente')
        or (yo.preparar and pedido.preparador=yo.id and pedido.estado='preparando')) then
      if pedido.estado='preparando' then
        pedido.nota_entrega:=regexp_replace(datos->>'motivo','^[[:space:]]+|[[:space:]]+$','','g');
        if jsonb_typeof(datos->'motivo') is distinct from 'string'
            or length(pedido.nota_entrega) not between 1 and 500 then
          raise exception 'motivo_cancelacion';
        end if;
      end if;
      pedido.estado:='cancelado';
    elsif accion='entregar' and yo.preparar and pedido.preparador=yo.id and pedido.estado='preparando' then
      pedido.nota_entrega:=nullif(btrim(datos->>'nota_entrega',E' \t\n\r'),'');
      if length(pedido.nota_entrega)>500 then raise exception 'nota_entrega';end if;
      pedido.ajustes:=datos->'ajustes';
      if coalesce(jsonb_typeof(pedido.ajustes),'null')='null' then
        if jsonb_array_length(cant)<>jsonb_array_length(pedido.productos) then raise exception 'cantidades'; end if;
        select jsonb_agg((v::text::numeric)*case when x->>'unidad'='unidad' then 1 else (x->>'factor')::int end order by i),
          jsonb_agg(case when v::text::numeric<(x->>'cantidad')::numeric then '{"motivo":"otro","nota":"Versión anterior: sin motivo especificado"}'::jsonb else '{}'::jsonb end order by i)
          into cant,pedido.ajustes from jsonb_array_elements(cant) with ordinality c(v,i)
          cross join lateral (select pedido.productos->(i::int-1) x) z;
      end if;
      perform hg_transfer.despachar(pedido,cant,pedido.ajustes);
      pedido.cantidades:=cant;
      pedido.estado:=case when exists(select from jsonb_array_elements_text(cant) n where n::int>0) then 'entregado' else 'agotado' end;
    else raise exception 'acceso'; end if;
    if destino.id is not null then
      pedido.estado:='preparando'; pedido.preparador:=destino.id; pedido.encargado:=destino.nombre;
      pedido.iniciado:=coalesce(pedido.iniciado,now());
    else
      pedido.terminado:=now(); pedido.cerrado_por:=yo.id;
    end if;
    update hg_transfer.pedidos set estado=pedido.estado,preparador=pedido.preparador,encargado=pedido.encargado,nota_entrega=pedido.nota_entrega,
      iniciado=pedido.iniciado,terminado=pedido.terminado,cerrado_por=pedido.cerrado_por,cantidades=pedido.cantidades,ajustes=pedido.ajustes,
      revision=revision+1 where id=pedido.id returning * into pedido;
  end if;
  insert into hg_transfer.eventos(pedido,actor,accion,asignado) values(pedido.id,yo.id,accion,destino.id);
  if aviso is not null then
    begin
      perform hg_push.enviar(aviso,pedido.id||':'||pedido.revision);
    exception when others then raise warning 'Aviso de transferencia: %',sqlstate; end;
  end if;
  if accion in ('tomar','directo') then
    pedido.productos:=hg_transfer.productos_con_barras(pedido.productos);
  end if;
  return to_jsonb(pedido);
end $$;
revoke all on function public.hg_transferencias(text,jsonb) from public,anon;
grant execute on function public.hg_transferencias(text,jsonb) to authenticated;
commit;
