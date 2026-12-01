-- FoodMap · alta y borrado de restaurantes por el administrador (F3-17)
--
-- El alta directa del admin se registra con fuente 'admin', estado 'aprobado' y
-- verificado=true. La tabla de fuentes solo permitía orígenes externos/usuario.

do $$
begin
    if exists (
        select 1 from pg_constraint where conname = 'restaurante_fuente_fuente_check'
    ) then
        alter table public.restaurante_fuente
            drop constraint restaurante_fuente_fuente_check;
    end if;

    if not exists (
        select 1 from pg_constraint where conname = 'restaurante_fuente_fuente_check'
    ) then
        alter table public.restaurante_fuente
            add constraint restaurante_fuente_fuente_check
            check (fuente in ('osm', 'overture', 'foursquare', 'usuario', 'admin'));
    end if;
end $$;
