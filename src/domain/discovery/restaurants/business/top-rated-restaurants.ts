import "server-only";

import { getPool } from "../data/sources/postgis/client";

export type TopRatedRow = {
    id: string;
    name: string;
    type: string;
    lat: number;
    lng: number;
    avg: number;
    count: number;
};

export async function listTopRatedRestaurants(input: {
    limit: number;
    type?: string;
}): Promise<TopRatedRow[]> {
    const { rows } = await getPool().query<{
        id: string;
        nombre: string;
        tipo: string;
        lat: number;
        lng: number;
        avg: string;
        count: string;
    }>(
        `select r.id::text as id,
                r.nombre,
                r.tipo,
                st_y(r.ubicacion::geometry) as lat,
                st_x(r.ubicacion::geometry) as lng,
                avg(c.valor)::float8 as avg,
                count(c.valor)::int as count
         from public.restaurante r
         inner join public.calificacion_restaurante c on c.restaurante_id = r.id
         where r.estado = 'aprobado'
           and r.nombre not like 'Local sin nombre (%'
           and ($2::text is null or r.tipo = $2)
         group by r.id
         having count(c.valor) >= 1
         order by avg desc, count desc, r.nombre asc
         limit $1`,
        [input.limit, input.type ?? null],
    );
    return rows.map((r) => ({
        id: r.id,
        name: r.nombre,
        type: r.tipo,
        lat: Number(r.lat),
        lng: Number(r.lng),
        avg: Number(r.avg),
        count: Number(r.count),
    }));
}
