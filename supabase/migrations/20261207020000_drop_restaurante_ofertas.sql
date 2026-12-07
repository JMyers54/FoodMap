-- FoodMap · eliminar columna ofertas (ya no se usa en la app)
alter table public.restaurante
  drop column if exists ofertas;
