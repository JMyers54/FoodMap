-- FoodMap · fotos de restaurante (MVP)
create table if not exists public.restaurante_foto (
    id uuid primary key default gen_random_uuid(),
    restaurante_id uuid not null references public.restaurante (id) on delete cascade,
    url text not null,
    creado_en timestamptz not null default now()
);

create index if not exists restaurante_foto_restaurante_idx
    on public.restaurante_foto (restaurante_id, creado_en desc);

alter table public.restaurante_foto enable row level security;
