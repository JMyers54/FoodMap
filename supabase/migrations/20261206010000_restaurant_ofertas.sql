-- FoodMap · ofertas simples por restaurante (MVP)
alter table public.restaurante
  add column if not exists ofertas jsonb not null default '[]'::jsonb;

comment on column public.restaurante.ofertas is 'Array JSON de ofertas MVP, ej. [{"titulo":"...", "detalle":"..."}]';
