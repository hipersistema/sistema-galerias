-- Ejecutar en Supabase antes de publicar Consulta. El bloqueo dura hasta COMMIT.
begin;
lock table public.tareas in access exclusive mode;

do $$
declare
    activos text[];
    nombre text;
    siguiente bigint;
begin
    if exists (select from pg_attribute where attrelid = 'public.tareas'::regclass
               and attname = 'numero_tarea' and not attisdropped) then
        return;
    end if;

    alter table public.tareas add column numero_tarea bigint;
    -- El histórico conserva sus fechas y no genera avisos de modificación.
    select array_agg(tgname) into activos from pg_trigger
      where tgrelid = 'public.tareas'::regclass and not tgisinternal
        and tgenabled = 'O' and (tgtype & 16) <> 0;
    foreach nombre in array coalesce(activos, array[]::text[]) loop
        execute format('alter table public.tareas disable trigger %I', nombre);
    end loop;
    with orden as (
        select id, row_number() over (order by creado_en nulls last, id) as numero
        from public.tareas
    )
    update public.tareas t set numero_tarea = orden.numero from orden where t.id = orden.id;
    foreach nombre in array coalesce(activos, array[]::text[]) loop
        execute format('alter table public.tareas enable trigger %I', nombre);
    end loop;

    select coalesce(max(numero_tarea), 0) + 1 into siguiente from public.tareas;
    alter table public.tareas alter column numero_tarea set not null;
    execute format('alter table public.tareas alter column numero_tarea add generated always as identity (start with %s)', siguiente);
    alter table public.tareas add constraint tareas_numero_unico unique (numero_tarea);
end $$;

create or replace function public.hg_tarea_referencia() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
    if tg_op = 'UPDATE' then
        if new.numero_tarea is distinct from old.numero_tarea then
            raise exception 'El número de tarea es permanente';
        end if;
        if new.estado is not distinct from old.estado then
            new.completado_en := old.completado_en;
            return new;
        end if;
    end if;
    if new.estado in ('completada', 'cancelada') then
        new.completado_en := statement_timestamp();
    else
        new.completado_en := null;
    end if;
    return new;
end $$;

drop trigger if exists hg_tarea_referencia on public.tareas;
create trigger hg_tarea_referencia before insert or update on public.tareas
    for each row execute function public.hg_tarea_referencia();
notify pgrst, 'reload schema';
commit;
