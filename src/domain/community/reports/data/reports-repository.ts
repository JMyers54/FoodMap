import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export async function createReport(
    restaurantId: string,
    userId: string,
    motivo: string,
): Promise<void> {
    await getPool().query(
        `insert into public.reporte (restaurante_id, motivo, autor_id, estado)
         values ($1::uuid, $2, $3::uuid, 'pendiente')`,
        [restaurantId, motivo, userId],
    );
}
