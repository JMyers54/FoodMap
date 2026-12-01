-- FoodMap · Fase 3 (comunidad): favoritos por usuario
--
-- El acceso se gestiona con Supabase Auth (correo + contraseña). El navegador
-- envía el JWT en `Authorization: Bearer …` y el servidor valida al usuario
-- antes de tocar estas tablas. RLS activo sin políticas: el backend entra como
-- `postgres` mediante DATABASE_URL (ADR-010) y es el único que escribe.

create table if not exists public.favorito (
    usuario_id     uuid not null references auth.users (id) on delete cascade,
    restaurante_id uuid not null references public.restaurante (id) on delete cascade,
    creado_en      timestamptz not null default now(),

    primary key (usuario_id, restaurante_id)
);

create index if not exists favorito_restaurante_idx
    on public.favorito (restaurante_id);

alter table public.favorito enable row level security;
