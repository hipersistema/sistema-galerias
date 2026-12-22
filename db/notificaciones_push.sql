-- Ejecutar en el proyecto de Supabase después de configurar Vault (PUBLICACION.md).
begin;
create extension if not exists pg_net;
create schema if not exists hg_push;
revoke all on schema hg_push from public, anon, authenticated;

create table if not exists hg_push.dispositivos (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null references auth.users(id) on delete cascade,
  sesion uuid not null references auth.sessions(id) on delete cascade,
  endpoint text unique not null check (length(endpoint) between 20 and 2000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  tareas boolean not null, impresion boolean not null,
  ultima_prueba timestamptz
);
create index if not exists dispositivos_sesion on hg_push.dispositivos(sesion);
alter table hg_push.dispositivos enable row level security;
alter table hg_push.dispositivos add column if not exists transferencias boolean not null default false;
alter table hg_push.dispositivos add column if not exists prueba_id uuid;
alter table hg_push.dispositivos add column if not exists solicitud_id bigint;
alter table hg_push.dispositivos add column if not exists preferencias_v2 boolean not null default false;
update hg_push.dispositivos d set tareas=true, preferencias_v2=true
  where not d.preferencias_v2 and exists(select from hg_transfer.accesos a where a.id=d.usuario and a.preparar);

create or replace function hg_push.encolar(tipo text, evento text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare destino text; secreto text;
begin
  select decrypted_secret into destino from vault.decrypted_secrets where name='hg_push_url';
  select decrypted_secret into secreto from vault.decrypted_secrets where name='hg_push_token';
  if destino is null or coalesce(length(secreto),0)<32 then raise exception 'Push sin configurar'; end if;
  return net.http_post(url:=destino, headers:=jsonb_build_object('Content-Type','application/json','x-hg-token',secreto),
    body:=jsonb_build_object('tipo',tipo,'evento',evento), timeout_milliseconds:=15000);
end $$;

revoke all on function hg_push.encolar(text,text) from public,anon,authenticated;

create or replace function hg_push.enviar(tipo text, evento text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform hg_push.encolar(tipo,evento);
end $$;

-- Las operaciones de la tienda deben poder completarse aunque falle la cola.
create or replace function hg_push.alta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from hg_push.dispositivos) then
    perform hg_push.enviar(tg_argv[0],new.id::text);
  end if;
  return new;
exception when others then
  raise warning 'No se pudo encolar aviso Push: %', sqlstate;
  return new;
end $$;
drop trigger if exists hg_push_impresion on public.impresion_solicitudes;
create trigger hg_push_impresion after insert on public.impresion_solicitudes
  for each row when (new.estado='pendiente') execute function hg_push.alta('impresion');
drop trigger if exists hg_push_tareas on public.tareas_notificaciones;
create trigger hg_push_tareas after insert on public.tareas_notificaciones
  for each row when (new.leida is not true) execute function hg_push.alta('tareas');

drop function if exists public.hg_push_dispositivo(text,jsonb,boolean,boolean);
create or replace function public.hg_push_dispositivo(accion text, suscripcion jsonb,
  tareas boolean default false, impresion boolean default false, transferencias boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); sid uuid := (auth.jwt()->>'session_id')::uuid;
  url text := suscripcion->>'endpoint'; rol_actual text; clave text; dispositivo uuid;
  registro hg_push.dispositivos; prueba uuid; resultado text;
begin
  if not exists(select from auth.sessions s where s.id=sid and s.user_id=uid
      and (s.not_after is null or s.not_after>now())) then raise exception 'Sesión inválida'; end if;
  select p.rol into rol_actual from public.perfiles p where p.id=uid;
  if accion='borrar' then
    delete from hg_push.dispositivos d where d.endpoint=url and d.usuario=uid;
    return '{}'::jsonb;
  end if;
  if accion='guardar' then
    if url !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
        or rol_actual is null or (impresion and rol_actual<>'admin')
        or (tareas and rol_actual not in ('empleado','supervisor','admin')) then
      raise exception 'Suscripción no permitida';
    end if;
    insert into hg_push.dispositivos(usuario,sesion,endpoint,p256dh,auth_key,tareas,impresion,transferencias,preferencias_v2)
      values(uid,sid,url,suscripcion#>>'{keys,p256dh}',suscripcion#>>'{keys,auth}',tareas,impresion,transferencias,true)
    on conflict(endpoint) do update set usuario=excluded.usuario,sesion=excluded.sesion,
      tareas=excluded.tareas,impresion=excluded.impresion,transferencias=excluded.transferencias,preferencias_v2=true,
      prueba_id=null,solicitud_id=null
      where dispositivos.auth_key=excluded.auth_key and dispositivos.p256dh=excluded.p256dh;
    if not found then raise exception 'Claves inválidas'; end if;
  elsif accion='prueba' then
    prueba:=gen_random_uuid();
    update hg_push.dispositivos d set ultima_prueba=now(),prueba_id=prueba where d.endpoint=url and d.usuario=uid and d.sesion=sid
      and (d.ultima_prueba is null or d.ultima_prueba<now()-interval '15 seconds') returning d.id into dispositivo;
    if not found then raise exception 'Espera 15 segundos o vuelve a activar las notificaciones'; end if;
    update hg_push.dispositivos set solicitud_id=hg_push.encolar('prueba',prueba::text) where id=dispositivo;
  elsif accion not in ('estado','resultado') then raise exception 'Acción inválida'; end if;
  select * into registro from hg_push.dispositivos d where d.endpoint=url and d.usuario=uid and d.sesion=sid;
  if accion='resultado' then
    if registro.id is null then return jsonb_build_object('resultado','inactivo'); end if;
    if registro.prueba_id is null or registro.prueba_id::text is distinct from suscripcion->>'prueba' then
      return jsonb_build_object('resultado','otra');
    end if;
    select case when r.timed_out or r.error_msg is not null then 'red'
      when r.status_code in (401,403) then 'acceso'
      when r.status_code=502 then 'proveedor'
      when r.status_code<>200 then 'servicio'
      when r.content::jsonb->>'total'='0' then 'sin_destino'
      when r.content::jsonb->>'total'='1' and r.content::jsonb->>'fallos'='0' then 'aceptado'
      else 'servicio' end into resultado
      from net._http_response r where r.id=registro.solicitud_id;
    return jsonb_build_object('resultado',coalesce(resultado,'pendiente'));
  end if;
  select decrypted_secret into clave from vault.decrypted_secrets where name='hg_push_public';
  return jsonb_build_object('clave',clave,'activo',registro.id is not null,'prueba',prueba,
    'tareas',registro.tareas,'impresion',registro.impresion,'transferencias',registro.transferencias);
end $$;

-- La función de envío vuelve a validar la sesión, el evento y el perfil actual.
create or replace function public.hg_push_destinos(tipo text, evento text)
returns table(id uuid, suscripcion jsonb)
language sql security definer set search_path = '' as $$
  select d.id, jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))
  from hg_push.dispositivos d
  join auth.sessions s on s.id=d.sesion and s.user_id=d.usuario
  join public.perfiles p on p.id=d.usuario
  where (s.not_after is null or s.not_after>now()) and (
    (tipo='prueba' and d.prueba_id::text=evento) or
    (tipo='impresion' and d.impresion and p.rol='admin' and exists(
      select from public.impresion_solicitudes i where i.id::text=evento and i.estado='pendiente')) or
    (tipo='tareas' and d.tareas and p.rol in ('empleado','supervisor','admin') and exists(
      select from public.tareas_notificaciones n where n.id::text=evento and n.usuario_id=d.usuario and n.leida is not true))
  );
$$;
create or replace function public.hg_push_caducado(dispositivo uuid) returns void
language sql security definer set search_path = '' as $$
  delete from hg_push.dispositivos where id=dispositivo;
$$;
revoke all on function public.hg_push_dispositivo(text,jsonb,boolean,boolean,boolean),
  public.hg_push_destinos(text,text), public.hg_push_caducado(uuid) from public,anon,authenticated;
grant execute on function public.hg_push_dispositivo(text,jsonb,boolean,boolean,boolean) to authenticated;
grant execute on function public.hg_push_destinos(text,text),public.hg_push_caducado(uuid) to service_role;
commit;
