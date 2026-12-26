begin;
alter table public.impresion_carrito
  add column if not exists cantidad integer not null default 1 check(cantidad between 1 and 99999),
  add column if not exists unidad text check(unidad in ('unidad','empaque')),
  add column if not exists factor_empaque integer check(factor_empaque>0);

create table if not exists hg_transfer.envios_carrito (
  usuario uuid not null references auth.users(id) on delete cascade,
  clave uuid not null,
  tipo text not null check(tipo in ('impresion','transferencia')),
  referencia text not null,
  seleccion jsonb not null,
  productos jsonb not null,
  primary key(usuario,clave), unique(tipo,referencia)
);
revoke all on hg_transfer.envios_carrito from public,anon,authenticated;
alter table hg_transfer.envios_carrito add column if not exists impresion_conjunta uuid;

create or replace function public.hg_carrito(accion text, datos jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); acceso hg_transfer.accesos;
  tipo text:=datos->>'tipo'; ref text:=datos->>'referencia'; clave_envio uuid:=(datos->>'clave')::uuid;
  nota text:=nullif(trim(datos->>'nota'),''); seleccion jsonb:=datos->'seleccion';
  linea jsonb; c public.impresion_carrito; anterior hg_transfer.envios_carrito;
  f int; n int; u text; cop int; resultado jsonb; productos jsonb:='[]'; lista jsonb:='[]';
  ids uuid[]:='{}'; solicitud uuid; num bigint; total_copias bigint:=0;
  almacen uuid[]:='{}'; imprimir uuid[]:='{}'; mixto boolean:=tipo='mixto';
  nota_impresion text:=nullif(trim(datos->>'nota_impresion'),'');
begin
  select * into acceso from hg_transfer.accesos where id=uid;
  if accion is null or not found or acceso.preparar or public.tiene_rol(array['admin','supervisor','empleado']::text[]) is not true then
    raise exception 'acceso';
  end if;
  if tipo='impresion' then nota_impresion:=nota;end if;
  if acceso.perfil in ('pasillero','asist_farmacia','supervisora_caja','seguridad') then nota_impresion:=null;end if;
  if accion='listar' then
    with lecturas as (
      select distinct on (r.datos->>'codigo') r.datos->>'codigo' codigo,
        r.datos->'stock' stock, s.creado_en
      from public.consulta_solicitudes s join public.consulta_respuestas r on r.solicitud_id=s.id
      where s.user_id=uid and s.creado_en>now()-interval '24 hours'
        and jsonb_typeof(r.datos->'stock')='array' and r.datos->'stock'<>'[]'::jsonb
      order by r.datos->>'codigo',s.creado_en desc
    )
    select coalesce(jsonb_agg(to_jsonb(q) order by q.agregado_en desc,q.id),'[]') into resultado from (
      select a.id,a.codigo_producto,coalesce(nullif(nullif(trim(a.codigo_barras),''),a.codigo_producto),
          (select barra from jsonb_array_elements_text(cat.dato->'barras') barra
           where barra<>a.codigo_producto and trim(barra)<>'' limit 1)) codigo_barras,
        case when l.creado_en is not null then l.stock else i.dato->'almacenes' end stock,
        coalesce(l.creado_en,e.corte) stock_fecha,
        a.nombre_producto,a.presentacion,a.precio_usd,a.precio_bs,
        a.copias,a.cantidad,case when a.unidad is null then 0 else a.cantidad end cantidad_pedido,
        a.agregado_en,a.actualizado_en,hg_transfer.factor(a.codigo_producto) factor,
        a.unidad='empaque' and a.factor_empaque is distinct from hg_transfer.factor(a.codigo_producto) cambio_empaque,
        coalesce(a.unidad,case when hg_transfer.factor(a.codigo_producto)>1 then 'empaque' else 'unidad' end) unidad
      from public.impresion_carrito a
      left join hg_pedidos.datos cat on cat.fuente='catalogo' and cat.id=a.codigo_producto
      left join hg_pedidos.datos i on i.fuente='stock' and i.id=a.codigo_producto
      left join hg_pedidos.estado e on e.fuente='stock' and i.id is not null
      left join lecturas l on l.codigo=a.codigo_producto and (e.corte is null or l.creado_en>=e.corte)
      where a.usuario_id=uid
    ) q;
    return resultado;
  end if;
  if accion='historial' then
    with registros as (
      select 'impresion' tipo,s.id::text referencia,s.numero,s.estado,s.creado_en,s.total_productos,s.total_copias
      from public.impresion_solicitudes s where s.solicitado_por=uid
      union all
      select 'transferencia',p.id::text,p.id,p.estado,p.creado,jsonb_array_length(p.productos),null::bigint
      from hg_transfer.pedidos p where p.solicitante=uid and not p.directo
    ), filtrados as (
      select r.* from registros r where datos->>'tipo' is null or r.tipo=datos->>'tipo'
    ), pagina as (
      select * from filtrados order by creado_en desc,referencia
        limit least(50,greatest(1,(datos->>'limite')::int)) offset greatest(0,(datos->>'desde')::int)
    )
    select jsonb_build_object('total',(select count(*) from filtrados),'filas',coalesce(jsonb_agg(to_jsonb(pagina) order by creado_en desc,referencia),'[]')) into resultado from pagina;
    return resultado;
  end if;
  if accion='detalle' then
    if tipo='impresion' then
      select jsonb_build_object('nota',s.observaciones,'productos',(
        select jsonb_agg(jsonb_build_object('nombre',d.nombre_producto,'codigo',d.codigo_producto,'copias',d.copias,
          'precio',d.precio_usd) order by d.posicion)
        from public.impresion_solicitudes_detalle d where d.solicitud_id=s.id))
      into resultado from public.impresion_solicitudes s where s.id=ref::uuid and s.solicitado_por=uid;
    else
      select jsonb_build_object('nota',p.nota,'nota_entrega',p.nota_entrega,'productos',p.productos,'cantidades',p.cantidades,'ajustes',p.ajustes,
        'encargado',p.encargado,'por_unidades',p.por_unidades,'revision',p.revision,'estado',p.estado)
      into resultado from hg_transfer.pedidos p where p.id=ref::bigint and p.solicitante=uid and not p.directo;
    end if;
    if resultado is null then raise exception 'acceso';end if;
    return resultado;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('impresion_carrito:'||uid::text,0));
  if accion='reutilizar' then
    select * into anterior from hg_transfer.envios_carrito e where e.usuario=uid and e.tipo=datos->>'tipo' and e.referencia=ref;
    if found then
      insert into public.impresion_carrito(usuario_id,codigo_producto,codigo_barras,nombre_producto,presentacion,
        precio_usd,precio_bs,tasa,copias,cantidad,unidad,factor_empaque)
      select uid,a.codigo_producto,a.codigo_barras,a.nombre_producto,a.presentacion,a.precio_usd,a.precio_bs,
        a.tasa,a.copias,a.cantidad,case when tipo='impresion' and acceso.solicitar then null else a.unidad end,a.factor_empaque
      from jsonb_populate_recordset(null::public.impresion_carrito,anterior.productos) a
      on conflict(usuario_id,codigo_producto) do nothing;
    elsif tipo='impresion' then
      insert into public.impresion_carrito(usuario_id,codigo_producto,codigo_barras,nombre_producto,presentacion,precio_usd,precio_bs,tasa,copias)
      select uid,d.codigo_producto,d.codigo_barras,d.nombre_producto,d.presentacion,d.precio_usd,d.precio_bs,d.tasa,d.copias
      from public.impresion_solicitudes s join public.impresion_solicitudes_detalle d on d.solicitud_id=s.id
      where s.id=ref::uuid and s.solicitado_por=uid on conflict(usuario_id,codigo_producto) do nothing;
    else raise exception 'consultar';end if;
    get diagnostics n=row_count;
    return to_jsonb(n);
  end if;
  if accion='importar' then
    if not acceso.solicitar or jsonb_typeof(seleccion) is distinct from 'array' or jsonb_array_length(seleccion) not between 1 and 200 then raise exception 'acceso';end if;
    for linea in select value from jsonb_array_elements(seleccion) loop
      if exists(select from public.impresion_carrito where usuario_id=uid and codigo_producto=linea->>'codigo') then raise exception 'actualizado';end if;
      f:=hg_transfer.factor(linea->>'codigo');
      if linea->>'unidad'='empaque' and (coalesce(f,0)<=1 or (linea->>'factor')::int<>f) then raise exception 'factor';end if;
      solicitud:=public.impresion_carrito_agregar((linea->>'consulta')::uuid,(linea->>'copias')::int);
      update public.impresion_carrito set cantidad=(linea->>'cantidad')::int,unidad=linea->>'unidad',
        factor_empaque=hg_transfer.factor(codigo_producto) where id=solicitud and usuario_id=uid and codigo_producto=linea->>'codigo';
      if not found then raise exception 'actualizado';end if;
    end loop;
    return '{}';
  end if;
  if accion not in ('guardar','enviar') or jsonb_typeof(seleccion) is distinct from 'array' or jsonb_array_length(seleccion)<1 then raise exception 'seleccion';end if;
  if accion='enviar' then
    if clave_envio is null or tipo is null or tipo not in ('impresion','transferencia','mixto') or length(nota)>500 then raise exception 'seleccion';end if;
    if mixto and acceso.solicitar is not true then raise exception 'acceso';end if;
    if mixto and length(nota_impresion)>500 then raise exception 'seleccion';end if;
    if tipo='transferencia' and (not acceso.solicitar or jsonb_array_length(seleccion)>200) then raise exception 'acceso';end if;
    select * into anterior from hg_transfer.envios_carrito e where e.usuario=uid and e.clave=clave_envio;
    if found then
      if (case when anterior.impresion_conjunta is not null then 'mixto' else anterior.tipo end)<>tipo or anterior.seleccion<>seleccion then raise exception 'duplicado';end if;
      if mixto then
        select numero into num from public.impresion_solicitudes where id=anterior.impresion_conjunta;
        return jsonb_build_object('tipo','transferencia','referencia',anterior.referencia,'impresion',num);
      end if;
      if tipo='impresion' then select numero into num from public.impresion_solicitudes where id=anterior.referencia::uuid;end if;
      return jsonb_build_object('tipo',tipo,'referencia',anterior.referencia,'numero',num);
    end if;
  end if;
  for linea in select value from jsonb_array_elements(seleccion) loop
    select * into c from public.impresion_carrito where usuario_id=uid and id=(linea->>'id')::uuid for update;
    if not found or c.id=any(ids) or c.actualizado_en is distinct from (linea->>'actualizado_en')::timestamptz then raise exception 'actualizado';end if;
    f:=hg_transfer.factor(c.codigo_producto);
    n:=(linea->>'cantidad')::int;u:=linea->>'unidad';cop:=(linea->>'copias')::int;
    if n is null or cop is null or u is null or u not in ('unidad','empaque') then raise exception 'seleccion';end if;
    total_copias:=total_copias+cop;
    if accion='enviar' and mixto then
      if n<0 or cop<0 or (n=0 and cop=0) then raise exception 'seleccion';end if;
      if n>0 then almacen:=array_append(almacen,c.id);end if;
      if cop>0 then imprimir:=array_append(imprimir,c.id);end if;
      if n=0 then n:=1;u:='unidad';end if;
      if cop=0 then cop:=1;end if;
    end if;
    if u='empaque' and (f is null or f<=1 or f is distinct from (linea->>'factor')::int) then raise exception 'factor';end if;
    update public.impresion_carrito set cantidad=n,unidad=u,factor_empaque=f,copias=cop,actualizado_en=clock_timestamp()
      where id=c.id returning * into c;
    ids:=array_append(ids,c.id);
    lista:=lista||jsonb_build_array(jsonb_build_object('id',c.id,'actualizado_en',c.actualizado_en));
    productos:=productos||jsonb_build_array(to_jsonb(c));
  end loop;
  if accion='guardar' then return lista;end if;
  if mixto then
    if cardinality(almacen) not between 1 and 200 or cardinality(imprimir)=0 then raise exception 'seleccion';end if;
  elsif tipo='transferencia' then almacen:=ids;
  else imprimir:=ids;end if;
  if cardinality(almacen)>0 then
    if exists(select from hg_transfer.pedidos where solicitante=uid and clave=clave_envio) then raise exception 'duplicado';end if;
    select jsonb_agg(jsonb_build_object('codigo',a.codigo_producto,'nombre',a.nombre_producto,'cantidad',a.cantidad,
      'unidad',a.unidad,'factor',a.factor_empaque,'codigo_barras',nullif(trim(a.codigo_barras),a.codigo_producto)) order by a.agregado_en,a.id) into lista
    from public.impresion_carrito a where a.usuario_id=uid and a.id=any(almacen);
    resultado:=public.hg_transferencias('enviar',jsonb_build_object('clave',clave_envio,'productos',lista,'nota',nota));
    ref:=resultado->>'id';
  end if;
  if cardinality(imprimir)>0 then
    insert into public.impresion_solicitudes(solicitado_por,estado,total_productos,total_copias,orden_impresion,observaciones)
      values(uid,'pendiente',cardinality(imprimir),total_copias,'agrupado',nota_impresion) returning id,numero into solicitud,num;
    insert into public.impresion_solicitudes_detalle(solicitud_id,codigo_producto,codigo_barras,nombre_producto,presentacion,precio_usd,precio_bs,tasa,copias,posicion)
      select solicitud,a.codigo_producto,a.codigo_barras,a.nombre_producto,a.presentacion,a.precio_usd,a.precio_bs,a.tasa,a.copias,
        row_number() over(order by a.agregado_en,a.id)::int from public.impresion_carrito a where a.usuario_id=uid and a.id=any(imprimir);
    if not mixto then ref:=solicitud::text;end if;
  end if;
  if mixto then
    insert into hg_transfer.envios_carrito(usuario,clave,tipo,referencia,seleccion,productos,impresion_conjunta)
      select uid,clave_envio,'transferencia',ref,seleccion,jsonb_agg(p),solicitud
      from jsonb_array_elements(productos) p where (p->>'id')::uuid=any(almacen);
    insert into hg_transfer.envios_carrito(usuario,clave,tipo,referencia,seleccion,productos)
      select uid,gen_random_uuid(),'impresion',solicitud::text,seleccion,jsonb_agg(p)
      from jsonb_array_elements(productos) p where (p->>'id')::uuid=any(imprimir);
    resultado:=jsonb_build_object('tipo','transferencia','referencia',ref,'impresion',num);
  else
    insert into hg_transfer.envios_carrito(usuario,clave,tipo,referencia,seleccion,productos)
      values(uid,clave_envio,tipo,ref,seleccion,productos);
    resultado:=jsonb_build_object('tipo',tipo,'referencia',ref,'numero',num);
  end if;
  delete from public.impresion_carrito where usuario_id=uid and id=any(ids);
  return resultado;
end $$;
revoke all on function public.hg_carrito(text,jsonb) from public,anon;
grant execute on function public.hg_carrito(text,jsonb) to authenticated;
commit;
