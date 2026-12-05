import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export type RestaurantRatingSummary = {
    promedio: number | null;
    cantidad: number;
};

export type MyRatingRow = { valor: number };

export async function upsertRating(
    userId: string,
    restauranteId: string,
    valor: number,
): Promise<void> {
    await getPool().query(
        `insert into public.calificacion_restaurante (usuario_id, restaurante_id, valor, actualizado_en)
         values ($1::uuid, $2::uuid, $3, now())
         on conflict (usuario_id, restaurante_id)
         do update set valor = excluded.valor, actualizado_en = now()`,
        [userId, restauranteId, valor],
    );
}

export async function deleteRating(userId: string, restauranteId: string): Promise<void> {
    await getPool().query(
        `delete from public.calificacion_restaurante
         where usuario_id = $1::uuid and restaurante_id = $2::uuid`,
        [userId, restauranteId],
    );
}

export async function getRestaurantRatingSummary(
    restauranteId: string,
): Promise<RestaurantRatingSummary> {
    const { rows } = await getPool().query<{
        promedio: string | null;
        cantidad: string;
    }>(
        `select avg(valor)::float8 as promedio, count(*)::text as cantidad
         from public.calificacion_restaurante
         where restaurante_id = $1::uuid`,
        [restauranteId],
    );
    const row = rows[0];
    return {
        promedio: row?.promedio == null ? null : Number(row.promedio),
        cantidad: row?.cantidad == null ? 0 : Number(row.cantidad),
    };
}

export async function getMyRating(
    userId: string,
    restauranteId: string,
): Promise<MyRatingRow | null> {
    const { rows } = await getPool().query<MyRatingRow>(
        `select valor from public.calificacion_restaurante
         where usuario_id = $1::uuid and restaurante_id = $2::uuid`,
        [userId, restauranteId],
    );
    return rows[0] ?? null;
}
