begin;
create or replace function public.hg_transfer_destinos(tipo text, evento text)
returns table(id uuid, suscripcion jsonb)
language sql security definer set search_path='' as $$
  select d.id,jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))
  from hg_push.dispositivos d join auth.sessions s on s.id=d.sesion and s.user_id=d.usuario
  join hg_transfer.accesos a on a.id=d.usuario and a.preparar
  join hg_transfer.pedidos p on p.id=split_part(evento,':',1)::bigint and evento=p.id||':'||p.revision
  where d.transferencias and (s.not_after is null or s.not_after>now()) and
    ((tipo='transferencia' and p.estado='pendiente' and p.solicitante<>d.usuario) or
     (tipo='asignacion' and p.estado='preparando' and p.preparador=d.usuario));
$$;
revoke all on function public.hg_transfer_destinos(text,text) from public,anon,authenticated;
grant execute on function public.hg_transfer_destinos(text,text) to service_role;
commit;
