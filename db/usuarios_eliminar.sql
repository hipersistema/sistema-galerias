begin;
create table if not exists hg_transfer.bajas_usuarios (
  actor uuid not null,
  usuario uuid not null,
  momento timestamptz not null default now(),
  resultado text not null
);
create index if not exists bajas_por_actor on hg_transfer.bajas_usuarios(actor,momento);
revoke all on hg_transfer.bajas_usuarios from public,anon,authenticated;

create or replace function public.hg_eliminar_usuario(p_usuario uuid,p_correo text,p_clave text)
returns text language plpgsql security definer set search_path=pg_catalog,extensions,pg_temp as $$
declare
  actor_id uuid:=auth.uid();
  correo text;
  resultado_baja text;
begin
  if actor_id is null or not exists(select from public.perfiles where id=actor_id and rol='admin') then
    raise exception 'acceso';
  end if;
  if p_usuario is null or actor_id=p_usuario then return 'propia'; end if;
  perform pg_advisory_xact_lock(704123,1);
  perform 1 from public.perfiles where id=actor_id and rol='admin' for share;
  if not found then raise exception 'acceso';end if;
  if (select count(*) from hg_transfer.bajas_usuarios
      where actor=actor_id and momento>now()-interval '10 minutes' and resultado='clave')>=5 then
    return 'limite';
  end if;
  if coalesce(trim(p_clave),'')='' or length(p_clave)>256
     or public.verificar_pin_autorizacion(trim(p_clave)) is not true then
    insert into hg_transfer.bajas_usuarios(actor,usuario,resultado) values(actor_id,p_usuario,'clave');
    return 'clave';
  end if;
  select email into correo from auth.users where id=p_usuario for update;
  if not found or correo is null or lower(correo) is distinct from lower(p_correo) then return 'cambio';end if;
  if exists(select from hg_transfer.accesos where id=p_usuario and administrador)
     and not exists(select from hg_transfer.accesos where id=actor_id and sistemas) then
    return 'protegida';
  end if;
  if exists(select from hg_transfer.pedidos where terminado is null and p_usuario in (solicitante,preparador))
     or exists(select from hg_transfer.tandas where cerrado is null and operador=p_usuario) then
    return 'pendientes';
  end if;
  if exists(select from hg_transfer.envios_carrito where usuario=p_usuario) then return 'vinculado';end if;
  begin
    delete from auth.users where id=p_usuario;
    if not found then return 'cambio';end if;
    resultado_baja:='eliminado';
  exception when foreign_key_violation then
    resultado_baja:='vinculado';
  end;
  insert into hg_transfer.bajas_usuarios(actor,usuario,resultado) values(actor_id,p_usuario,resultado_baja);
  return resultado_baja;
end $$;
revoke all on function public.hg_eliminar_usuario(uuid,text,text) from public,anon;
grant execute on function public.hg_eliminar_usuario(uuid,text,text) to authenticated;
commit;
