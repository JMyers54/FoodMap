-- FoodMap · esquema completo consolidado (F0/F1, estado a 2026-11-25)
--
-- Reproduce en un entorno NUEVO todo lo que hay desplegado hoy:
--   · PostGIS + pg_trgm en el esquema `extensions`
--   · tabla public.restaurante (F0/F1) + columnas de moderación (F1-12)
--   · tabla public.restaurante_fuente (F1-12)
--   · RLS activo y sin políticas en ambas (el servidor entra como `postgres`)
--
-- Es IDEMPOTENTE: se puede ejecutar sobre una BD ya migrada sin duplicar nada.
-- No incluye las tablas de Fase 3 (restaurante_usuario, cambio_sugerido, reporte):
-- todavía no existen y están pendientes como F3-06.
--
-- Uso:
--   psql "$DATABASE_URL" -f supabase/migrations/20261125000000_schema_completo.sql
-- O pegarlo en el SQL Editor de Supabase.

-- ---------------------------------------------------------------------------
-- 1. Extensiones (Supabase las instala en `extensions`, no en `public`)
-- ---------------------------------------------------------------------------
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- 2. Tabla principal: restaurante
-- ---------------------------------------------------------------------------
create table if not exists public.restaurante (
    id           uuid primary key default gen_random_uuid(),
    osm_id       bigint unique,

    nombre       text not null,
    tipo         text not null default 'restaurant',
    cocinas      text[] not null default '{}',

    ubicacion    geography(Point, 4326) not null,
    direccion    text,
    telefono     text,
    web          text,
    horarios     jsonb,

    fuente       text not null default 'osm',
    verificado   boolean not null default false,
    actualizado  timestamptz not null default now()
);

-- Columnas añadidas por la migración de fuentes y moderación (F1-12)
alter table public.restaurante
    add column if not exists estado text not null default 'aprobado',
    add column if not exists creado_por uuid,
    add column if not exists revisado_por uuid,
    add column if not exists revisado_en timestamptz,
    add column if not exists motivo_rechazo text;

do $$
begin
    if not exists (select 1 from pg_constraint where conname = 'restaurante_estado_check') then
        alter table public.restaurante
            add constraint restaurante_estado_check
            check (estado in ('pendiente', 'aprobado', 'rechazado'));
    end if;
end $$;

-- Índices: GiST espacial, btree de tipo/estado, GIN de array y trigram de nombre
create index if not exists restaurante_ubicacion_idx
    on public.restaurante using gist (ubicacion);

create index if not exists restaurante_tipo_idx
    on public.restaurante (tipo);

create index if not exists restaurante_cocinas_idx
    on public.restaurante using gin (cocinas);

create index if not exists restaurante_estado_idx
    on public.restaurante (estado);

create index if not exists restaurante_nombre_trgm_idx
    on public.restaurante using gin (nombre extensions.gin_trgm_ops);

alter table public.restaurante enable row level security;
-- Sin políticas: anon/authenticated no pueden leer ni escribir; el backend
-- entra con DATABASE_URL como postgres y salta RLS (ADR-010).

-- ---------------------------------------------------------------------------
-- 3. Tabla de procedencia: restaurante_fuente
-- ---------------------------------------------------------------------------
create table if not exists public.restaurante_fuente (
    id uuid primary key default gen_random_uuid(),
    restaurante_id uuid not null references public.restaurante (id) on delete cascade,
    fuente text not null,
    id_externo text not null,
    confianza numeric(3,2) not null default 1.00,
    datos_crudos jsonb not null default '{}'::jsonb,
    actualizado timestamptz not null default now(),

    constraint restaurante_fuente_fuente_check
        check (fuente in ('osm', 'overture', 'foursquare', 'usuario')),
    constraint restaurante_fuente_confianza_check
        check (confianza >= 0 and confianza <= 1),
    constraint restaurante_fuente_unica unique (fuente, id_externo)
);

create index if not exists restaurante_fuente_restaurante_idx
    on public.restaurante_fuente (restaurante_id);

create index if not exists restaurante_fuente_crudos_idx
    on public.restaurante_fuente using gin (datos_crudos);

alter table public.restaurante_fuente enable row level security;

-- ---------------------------------------------------------------------------
-- 4. Backfill de origen para los restaurantes ya sembrados desde OSM
-- ---------------------------------------------------------------------------
insert into public.restaurante_fuente
    (restaurante_id, fuente, id_externo, confianza, datos_crudos)
select id, fuente, osm_id::text, 1.00,
       jsonb_build_object('nombre', nombre, 'tipo', tipo)
from public.restaurante
where osm_id is not null
on conflict (fuente, id_externo) do nothing;
