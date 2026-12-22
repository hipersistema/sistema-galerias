begin;
create or replace function public.hg_avisos_transferencias()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from hg_transfer.accesos where id=auth.uid() and administrador) then
    raise exception 'acceso';
  end if;
  return (
    select jsonb_build_object('abiertas',count(*),'pendientes',
      coalesce(jsonb_agg(id order by id) filter(where estado='pendiente'),'[]'::jsonb))
    from hg_transfer.pedidos where terminado is null
  );
end $$;
revoke all on function public.hg_avisos_transferencias() from public,anon;
grant execute on function public.hg_avisos_transferencias() to authenticated;
commit;
