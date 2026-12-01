import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export type FavoriteRow = {
    id: string;
    nombre: string;
    tipo: string;
    lat: number;
    lng: number;
};

export async function listFavorites(userId: string): Promise<FavoriteRow[]> {
    const { rows } = await getPool().query<FavoriteRow>(
        `select r.id::text as id, r.nombre, r.tipo,
                st_y(r.ubicacion::geometry) as lat,
                st_x(r.ubicacion::geometry) as lng
         from public.favorito f
         join public.restaurante r on r.id = f.restaurante_id
         where f.usuario_id = $1 and r.estado = 'aprobado'
         order by f.creado_en desc`,
        [userId],
    );
    return rows;
}

export async function addFavorite(userId: string, restauranteId: string): Promise<void> {
    await getPool().query(
        `insert into public.favorito (usuario_id, restaurante_id) values ($1, $2)
         on conflict (usuario_id, restaurante_id) do nothing`,
        [userId, restauranteId],
    );
}

export async function removeFavorite(userId: string, restauranteId: string): Promise<void> {
    await getPool().query(
        "delete from public.favorito where usuario_id = $1 and restaurante_id = $2",
        [userId, restauranteId],
    );
}
