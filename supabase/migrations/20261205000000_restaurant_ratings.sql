-- FoodMap · Fase 3: calificaciones de restaurantes (solo puntuación 1–5, sin texto)
--
-- Una calificación por usuario y restaurante (se actualiza si vuelve a calificar).
-- RLS activo sin políticas: el servidor (DATABASE_URL) es el único que accede (ADR-010).

create table if not exists public.calificacion_restaurante (
    usuario_id     uuid not null references auth.users (id) on delete cascade,
    restaurante_id uuid not null references public.restaurante (id) on delete cascade,
    valor          smallint not null check (valor >= 1 and valor <= 5),
    actualizado_en timestamptz not null default now(),

    primary key (usuario_id, restaurante_id)
);

create index if not exists calificacion_restaurante_restaurante_idx
    on public.calificacion_restaurante (restaurante_id);

create index if not exists calificacion_restaurante_valor_idx
    on public.calificacion_restaurante (restaurante_id, valor);

alter table public.calificacion_restaurante enable row level security;

comment on table public.calificacion_restaurante is 'Puntuación 1–5 por usuario y restaurante; una fila por (usuario, restaurante), actualizable.';
