import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export type ReviewRow = {
    id: string;
    texto: string;
    creado_en: string;
    usuario_id: string;
};

export async function listReviews(restauranteId: string, limit = 30): Promise<ReviewRow[]> {
    const { rows } = await getPool().query<ReviewRow>(
        `select id::text as id, texto, creado_en::text as creado_en, usuario_id::text as usuario_id
         from public.resena_restaurante
         where restaurante_id = $1::uuid
         order by creado_en desc
         limit $2`,
        [restauranteId, limit],
    );
    return rows;
}

export async function upsertReview(
    userId: string,
    restauranteId: string,
    texto: string,
): Promise<void> {
    await getPool().query(
        `insert into public.resena_restaurante (usuario_id, restaurante_id, texto)
         values ($1::uuid, $2::uuid, $3)
         on conflict (usuario_id, restaurante_id)
         do update set texto = excluded.texto, creado_en = now()`,
        [userId, restauranteId, texto],
    );
}
