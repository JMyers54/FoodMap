import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

import type { PlaceResult } from "../../../schema";

type SearchRow = {
    id: string;
    name: string;
    kind: string;
    description: string;
    lat: number;
    lng: number;
};

/**
 * Busca en nuestra propia BD (106 locales, todos de Caicedonia). Nominatim no indexa
 * algunos de ellos —p. ej. "Shoppers"—, así que esta fuente va primero.
 * El índice GIN `restaurante_nombre_trgm_idx` acelera tanto `ILIKE` como `similarity`.
 */
export async function searchRestaurantsByName(q: string, limit: number): Promise<PlaceResult[]> {
    const sql = `
        select r.id::text as id,
               r.nombre as name,
               r.tipo as kind,
               left(coalesce(nullif(trim(r.direccion), ''), 'Caicedonia, Colombia'), 80) as description,
               st_y(r.ubicacion::geometry) as lat,
               st_x(r.ubicacion::geometry) as lng
        from public.restaurante r
        where r.estado = 'aprobado'
          and r.nombre not like 'Local sin nombre (%'
          and (r.nombre ilike '%' || $1 || '%' or extensions.similarity(r.nombre, $1) > 0.25)
        order by extensions.similarity(r.nombre, $1) desc, r.nombre asc
        limit $2
    `;
    const { rows } = await getPool().query<SearchRow>(sql, [q, limit]);
    return rows;
}
