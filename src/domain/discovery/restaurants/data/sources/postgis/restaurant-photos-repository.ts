import "server-only";

import { getPool } from "./client";

export type RestaurantPhotoRow = { id: string; url: string; creado_en: string };

export async function listRestaurantPhotos(restauranteId: string): Promise<RestaurantPhotoRow[]> {
    const { rows } = await getPool().query<RestaurantPhotoRow>(
        `select id::text as id, url, creado_en::text as creado_en
         from public.restaurante_foto
         where restaurante_id = $1::uuid
         order by creado_en desc
         limit 30`,
        [restauranteId],
    );
    return rows;
}

export async function addRestaurantPhotoByOwner(
    restauranteId: string,
    userId: string,
    url: string,
): Promise<boolean> {
    const client = await getPool().connect();
    try {
        const own = await client.query(
            `select 1 from public.restaurante where id = $1::uuid and creado_por = $2::uuid limit 1`,
            [restauranteId, userId],
        );
        if ((own.rowCount ?? 0) === 0) return false;
        await client.query(
            `insert into public.restaurante_foto (restaurante_id, url) values ($1::uuid, $2)`,
            [restauranteId, url],
        );
        return true;
    } finally {
        client.release();
    }
}

export async function removeRestaurantPhotoByOwner(
    restauranteId: string,
    userId: string,
    photoId: string,
): Promise<boolean> {
    const client = await getPool().connect();
    try {
        const own = await client.query(
            `select 1 from public.restaurante where id = $1::uuid and creado_por = $2::uuid limit 1`,
            [restauranteId, userId],
        );
        if ((own.rowCount ?? 0) === 0) return false;
        const { rowCount } = await client.query(
            `delete from public.restaurante_foto where id = $1::uuid and restaurante_id = $2::uuid`,
            [photoId, restauranteId],
        );
        return (rowCount ?? 0) > 0;
    } finally {
        client.release();
    }
}

export async function addRestaurantPhotoByAdmin(
    restauranteId: string,
    url: string,
): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `insert into public.restaurante_foto (restaurante_id, url)
         select $1::uuid, $2
         where exists (select 1 from public.restaurante where id = $1::uuid)`,
        [restauranteId, url],
    );
    return (rowCount ?? 0) > 0;
}

export async function removeRestaurantPhotoByAdmin(
    restauranteId: string,
    photoId: string,
): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `delete from public.restaurante_foto where id = $1::uuid and restaurante_id = $2::uuid`,
        [photoId, restauranteId],
    );
    return (rowCount ?? 0) > 0;
}
