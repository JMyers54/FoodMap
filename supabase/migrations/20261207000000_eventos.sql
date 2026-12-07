-- FoodMap: eventos gastronómicos y participación de restaurantes
--
-- El admin crea eventos; los dueños de restaurantes los unen. Acceso por
-- backend (DATABASE_URL, postgres). RLS activo sin políticas.

create table if not exists public.evento (
    id          uuid primary key default gen_random_uuid(),
    nombre      text not null,
    descripcion text,
    activo      boolean not null default true,
    creado_por  uuid references auth.users (id) on delete set null,
    creado_en   timestamptz not null default now()
);

create unique index if not exists evento_nombre_uidx on public.evento (lower(nombre));

alter table public.evento enable row level security;

create table if not exists public.evento_restaurante (
    evento_id      uuid not null references public.evento (id) on delete cascade,
    restaurante_id uuid not null references public.restaurante (id) on delete cascade,
    creado_por     uuid references auth.users (id) on delete set null,
    creado_en      timestamptz not null default now(),
    primary key (evento_id, restaurante_id)
);

create index if not exists evento_restaurante_restaurante_idx
    on public.evento_restaurante (restaurante_id);

alter table public.evento_restaurante enable row level security;

-- Semilla: conserva los eventos existentes de la app.
insert into public.evento (nombre)
values ('BurgerMaster'), ('SalchiMaster')
on conflict do nothing;
