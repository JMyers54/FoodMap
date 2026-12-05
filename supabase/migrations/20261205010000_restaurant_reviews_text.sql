-- FoodMap · Fase 3: reseñas de texto en ficha (no afectan el ranking)
--
-- El ranking usa solo calificacion_restaurante (1–5). Aquí se guardan opiniones escritas.
-- RLS activo sin políticas: el servidor (DATABASE_URL) es el único que accede (ADR-010).

create table if not exists public.resena_restaurante (
    id              uuid primary key default gen_random_uuid(),
    usuario_id      uuid not null references auth.users (id) on delete cascade,
    restaurante_id  uuid not null references public.restaurante (id) on delete cascade,
    texto           text not null check (char_length(trim(texto)) >= 10 and char_length(texto) <= 1000),
    creado_en       timestamptz not null default now()
);

create index if not exists resena_restaurante_restaurante_idx
    on public.resena_restaurante (restaurante_id, creado_en desc);

create index if not exists resena_restaurante_usuario_idx
    on public.resena_restaurante (usuario_id);

alter table public.resena_restaurante enable row level security;

comment on table public.resena_restaurante is 'Opiniones en texto por usuario/restaurante; no influyen en el ranking (solo calificaciones).';
