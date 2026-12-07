import "server-only";

import { getPool } from "./client";

export type RestaurantDetailRow = {
    id: string;
    nombre: string;
    tipo: string;
    cocinas: string[];
    verificado: boolean;
    direccion: string | null;
    telefono: string | null;
    web: string | null;
    horarios: unknown;
    lat: number;
    lng: number;
};

export type OwnedRestaurantRow = {
    id: string;
    nombre: string;
    tipo: string;
    direccion: string | null;
    telefono: string | null;
    web: string | null;
    horarios: unknown;
    lat: number;
    lng: number;
    estado: string;
};

export async function findRestaurantById(
    id: string,
): Promise<RestaurantDetailRow | null> {
    const sql = `
        select id::text as id,
               nombre,
               tipo,
               cocinas,
               verificado,
               direccion,
               telefono,
               web,
               horarios,
               st_y(ubicacion::geometry) as lat,
               st_x(ubicacion::geometry) as lng
        from public.restaurante
        where id = $1::uuid
          and estado = 'aprobado'
          and nombre not like 'Local sin nombre (%'
        limit 1
    `;
    const { rows } = await getPool().query<RestaurantDetailRow>(sql, [id]);
    return rows[0] ?? null;
}

export async function listRestaurantsByOwner(userId: string): Promise<OwnedRestaurantRow[]> {
    const { rows } = await getPool().query<OwnedRestaurantRow>(
        `select id::text as id,
                nombre,
                tipo,
                direccion,
                telefono,
                web,
                horarios,
                st_y(ubicacion::geometry) as lat,
                st_x(ubicacion::geometry) as lng,
                estado
         from public.restaurante
         where creado_por = $1::uuid
         order by creado_en desc
         limit 50`,
        [userId],
    );
    return rows;
}
