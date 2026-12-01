-- FoodMap · corrección de ubicación por el administrador (F3-16)
--
-- Guarda quién y cuándo corrigió la coordenada, además del motivo opcional.
-- La tabla sigue con RLS activo y sin políticas: escribe solo el backend.

alter table public.restaurante
    add column if not exists ubicacion_corregida_por uuid,
    add column if not exists ubicacion_corregida_en timestamptz,
    add column if not exists motivo_correccion text;
