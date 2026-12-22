begin;

create or replace function public.hg_roles_usuarios()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from hg_transfer.accesos where id=auth.uid() and administrador) then
    raise exception 'acceso';
  end if;
  return (select coalesce(jsonb_object_agg(id,perfil),'{}'::jsonb) from hg_transfer.accesos);
end;
$$;
revoke all on function public.hg_roles_usuarios() from public,anon;
grant execute on function public.hg_roles_usuarios() to authenticated;

create or replace function hg_transfer.limpiar_perfil_anterior()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from hg_transfer.permisos where usuario=new.id;
  return new;
end;
$$;
revoke all on function hg_transfer.limpiar_perfil_anterior() from public,anon,authenticated;
drop trigger if exists hg_cambio_rol on public.perfiles;
create trigger hg_cambio_rol after update of rol on public.perfiles
  for each row when (old.rol is distinct from new.rol)
  execute function hg_transfer.limpiar_perfil_anterior();

commit;
