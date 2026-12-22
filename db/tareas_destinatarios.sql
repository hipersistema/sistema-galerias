begin;
create or replace function public.tareas_destinatarios()
returns table(id uuid, nombre_visible text, rol text)
language sql stable security definer set search_path='' as $$
  select p.id, p.nombre_visible, coalesce(a.perfil,p.rol)
  from public.perfiles p
  left join hg_transfer.accesos a on a.id=p.id
  where p.id<>auth.uid()
    and nullif(btrim(p.nombre_visible),'') is not null
    and (
      (public.tiene_rol(array['admin']::text[]) and p.rol in ('supervisor','empleado'))
      or (public.tiene_rol(array['supervisor']::text[]) and p.rol='empleado')
    )
  order by array_position(array[
    'supervisor','pasillero','jefe_almacen','almacen','supervisora_caja',
    'asist_farmacia','seguridad','cajera','promotora','vendedora','empleado'
  ],coalesce(a.perfil,p.rol)), lower(btrim(p.nombre_visible)), p.id;
$$;
revoke all on function public.tareas_destinatarios() from public,anon;
grant execute on function public.tareas_destinatarios() to authenticated;
commit;
