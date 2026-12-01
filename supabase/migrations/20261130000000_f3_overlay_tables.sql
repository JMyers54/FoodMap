-- FoodMap · Fase 3 (F3-06): tablas overlay de comunidad
--
-- restaurante_usuario: altas propuestas por usuarios (overlay; el alta real hoy va a `restaurante` con estado pendiente).
-- cambio_sugerido: correcciones sugeridas sobre registros (se muestran por encima del dato de OSM).
-- reporte: reportes de datos incorrectos.
-- RLS activo sin políticas: el servidor (DATABASE_URL) es el único que accede (ADR-010).

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- 1) restaurante_usuario
-- ---------------------------------------------------------------------------
create table if not exists public.restaurante_usuario (
    id            uuid primary key default gen_random_uuid(),
    nombre        text not null,
    tipo          text not null default 'restaurant',
    cocina        text,
    ubicacion     geography(Point, 4326) not null,
    direccion     text,
    telefono      text,
    web           text,
    estado        text not null default 'pendiente', -- pendiente | aprobado | rechazado
    autor_id      uuid references auth.users (id) on delete set null,
    creado        timestamptz not null default now(),
    constraint restaurante_usuario_estado_check
        check (estado in ('pendiente', 'aprobado', 'rechazado'))
);

create index if not exists restaurante_usuario_ubicacion_idx
    on public.restaurante_usuario using gist (ubicacion);

create index if not exists restaurante_usuario_estado_idx
    on public.restaurante_usuario (estado);

alter table public.restaurante_usuario enable row level security;

-- ---------------------------------------------------------------------------
-- 2) cambio_sugerido
-- ---------------------------------------------------------------------------
create table if not exists public.cambio_sugerido (
    id              uuid primary key default gen_random_uuid(),
    restaurante_id  uuid not null references public.restaurante (id) on delete cascade,
    campo           text not null,
    valor_anterior  text,
    valor_nuevo     text not null,
    autor_id        uuid references auth.users (id) on delete set null,
    estado          text not null default 'pendiente', -- pendiente | aprobado | rechazado
    creado          timestamptz not null default now(),
    constraint cambio_sugerido_estado_check
        check (estado in ('pendiente', 'aprobado', 'rechazado'))
);

create index if not exists cambio_sugerido_restaurante_idx
    on public.cambio_sugerido (restaurante_id);

create index if not exists cambio_sugerido_estado_idx
    on public.cambio_sugerido (estado);

alter table public.cambio_sugerido enable row level security;

-- ---------------------------------------------------------------------------
-- 3) reporte
-- ---------------------------------------------------------------------------
create table if not exists public.reporte (
    id              uuid primary key default gen_random_uuid(),
    restaurante_id  uuid not null references public.restaurante (id) on delete cascade,
    motivo          text not null,
    autor_id        uuid references auth.users (id) on delete set null,
    estado          text not null default 'pendiente', -- pendiente | revisado | descartado (flexible)
    creado          timestamptz not null default now()
);

create index if not exists reporte_restaurante_idx
    on public.reporte (restaurante_id);

create index if not exists reporte_estado_idx
    on public.reporte (estado);

alter table public.reporte enable row level security;
