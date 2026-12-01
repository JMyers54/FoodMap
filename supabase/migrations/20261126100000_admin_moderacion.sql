-- FoodMap · panel de moderación (F3-07)
--
-- La pertenencia al grupo de administradores se comprueba SIEMPRE en el servidor:
-- el navegador envía el JWT y el backend consulta esta tabla con DATABASE_URL.
-- RLS activo sin políticas (ADR-010): anon/authenticated no pueden leerla ni escribirla.

create table if not exists public.administrador (
    usuario_id uuid primary key references auth.users (id) on delete cascade,
    creado_en  timestamptz not null default now()
);

alter table public.administrador enable row level security;

-- El alta necesita fecha de creación para ordenar la cola. La tabla solo tenía
-- `actualizado`; se añade con el valor actual para las filas ya existentes.
alter table public.restaurante add column if not exists creado_en timestamptz;
update public.restaurante set creado_en = actualizado where creado_en is null;
alter table public.restaurante alter column creado_en set default now();
alter table public.restaurante alter column creado_en set not null;
