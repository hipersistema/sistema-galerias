-- Ejecutar UNA VEZ en Supabase (SQL Editor) ANTES de usar el modulo parchado.
alter table recepcion_fechas
  add column if not exists revisado boolean not null default false,
  add column if not exists destino text,
  add column if not exists fecha_revision date,
  add column if not exists revisado_por text;
