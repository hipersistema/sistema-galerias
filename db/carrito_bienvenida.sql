create table if not exists hg_transfer.bienvenida_carrito (
  usuario uuid primary key references auth.users(id) on delete cascade,
  vista_en timestamptz not null default now()
);
alter table hg_transfer.bienvenida_carrito enable row level security;
revoke all on hg_transfer.bienvenida_carrito from public, anon, authenticated;

create or replace function public.hg_bienvenida_carrito()
returns boolean language plpgsql security definer set search_path='' as $$
begin
  insert into hg_transfer.bienvenida_carrito(usuario)
    select id from hg_transfer.accesos
    where id=auth.uid() and solicitar and not preparar
      and public.tiene_rol(array['admin','supervisor','empleado']::text[])
    on conflict(usuario) do nothing;
  return found;
end $$;
revoke all on function public.hg_bienvenida_carrito() from public, anon;
grant execute on function public.hg_bienvenida_carrito() to authenticated;
