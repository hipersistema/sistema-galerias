begin;
create or replace function public.pedidos_alertas(desde text default null, version_esperada text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  catalogo hg_pedidos.estado;
  stock hg_pedidos.estado;
  reglas jsonb;
  firma text;
  firma_catalogo text;
  filas jsonb;
begin
  perform hg_pedidos.usuario();
  select * into strict catalogo from hg_pedidos.estado where fuente='catalogo';
  select * into strict stock from hg_pedidos.estado where fuente='stock';
  reglas := hg_pedidos.mapa();
  firma := md5(jsonb_build_array(catalogo.version,stock.version,reglas)::text);
  firma_catalogo := 'cat:' || md5(jsonb_build_array(catalogo.version,reglas)::text);
  if version_esperada is not null and version_esperada not in (firma,firma_catalogo) then
    return jsonb_build_object('cambio',true);
  end if;
  select coalesce(jsonb_agg(q order by q.id),'[]'::jsonb) into filas from (
    select c.id,c.dato->>'nombre' nombre,c.dato->'barras' barras,c.dato->>'unidad' unidad,
      c.dato->>'depto_id' depto_id,c.dato->>'departamento' departamento,
      c.dato->'factor' factor,c.dato->'ventas' ventas,c.dato->'minimo' minimo,
      c.dato->'maximo' maximo,s.dato->'total' total
    from hg_pedidos.datos c left join hg_pedidos.datos s on s.fuente='stock' and s.id=c.id
    where c.fuente='catalogo' and (desde is null or c.id>desde)
      and hg_pedidos.visible(reglas,c.id,c.dato)
    order by c.id limit 3001
  ) q;
  return jsonb_build_object('version',firma,'catalogKey',firma_catalogo,'scope',md5(reglas::text),
    'catalogo',catalogo.corte,'stock',stock.corte,
    'mas',jsonb_array_length(filas)>3000,'filas',filas-3000);
end $$;
revoke all on function public.pedidos_alertas(text,text) from public,anon;
grant execute on function public.pedidos_alertas(text,text) to authenticated;

create or replace function public.pedidos_alertas_estado(catalogo_local text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  catalogo hg_pedidos.estado;
  stock hg_pedidos.estado;
  reglas jsonb;
  clave text;
  respuesta jsonb;
begin
  perform hg_pedidos.usuario();
  select * into strict catalogo from hg_pedidos.estado where fuente='catalogo';
  select * into strict stock from hg_pedidos.estado where fuente='stock';
  reglas := hg_pedidos.mapa();
  clave := 'cat:' || md5(jsonb_build_array(catalogo.version,reglas)::text);
  respuesta := jsonb_build_object('version',md5(jsonb_build_array(catalogo.version,stock.version,reglas)::text),
    'catalogKey',clave,'scope',md5(reglas::text),'catalogo',catalogo.corte,'stock',stock.corte);
  if catalogo_local = clave then
    select respuesta || jsonb_build_object('totales',coalesce(jsonb_object_agg(c.id,s.dato->'total'),'{}'::jsonb))
      into respuesta
      from hg_pedidos.datos c join hg_pedidos.datos s on s.fuente='stock' and s.id=c.id
      where c.fuente='catalogo' and hg_pedidos.visible(reglas,c.id,c.dato);
  end if;
  return respuesta;
end $$;
revoke all on function public.pedidos_alertas_estado(text) from public,anon;
grant execute on function public.pedidos_alertas_estado(text) to authenticated;
commit;
