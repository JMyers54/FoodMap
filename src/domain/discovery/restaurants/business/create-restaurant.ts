import "server-only";

import { z } from "zod";

import { FOOD_CATEGORIES } from "@/shared/food-categories";

import { getPool } from "../data/sources/postgis/client";

/** Categorías de comida permitidas al dar de alta un restaurante. */
export const RESTAURANT_TYPES = FOOD_CATEGORIES;

export const createRestaurantSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    tipo: z.enum(RESTAURANT_TYPES),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    direccion: z.string().trim().max(200).optional(),
    telefono: z.string().trim().max(40).optional(),
    web: z.string().trim().max(200).optional(),
    horarios: z.record(z.string(), z.string().trim().max(60)).optional(),
});

export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export class DuplicateRestaurantError extends Error {
    constructor() {
        super("Ya hay un restaurante muy parecido a menos de 50 m");
    }
}

const CAICEDONIA_BOUNDS = { minLat: 4.29, maxLat: 4.381, minLng: -75.872, maxLng: -75.781 };

function isInsideCaicedonia(lat: number, lng: number): boolean {
    return lat >= CAICEDONIA_BOUNDS.minLat && lat <= CAICEDONIA_BOUNDS.maxLat &&
        lng >= CAICEDONIA_BOUNDS.minLng && lng <= CAICEDONIA_BOUNDS.maxLng;
}

/**
 * Alta de usuario (F3-03/F3-10): entra como `pendiente`, sin verificar, y queda
 * sujeta a moderación manual del administrador, quien confirma la información.
 */
export async function createRestaurant(
    input: CreateRestaurantInput,
    userId: string,
): Promise<{ id: string }> {
    const pool = getPool();
    const point = "ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography";

    if (!isInsideCaicedonia(input.lat, input.lng)) {
        throw new Error("La ubicación está fuera del área de Caicedonia.");
    }

    const duplicate = await pool.query(
        `select id from public.restaurante
         where estado <> 'rechazado'
           and st_dwithin(ubicacion, ${point}, 50)
           and extensions.similarity(nombre, $3) > 0.55
         limit 1`,
        [input.lng, input.lat, input.nombre],
    );
    if (duplicate.rowCount) throw new DuplicateRestaurantError();

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const { rows } = await client.query<{ id: string }>(
            `insert into public.restaurante
                (nombre, tipo, ubicacion, direccion, telefono, web, horarios, fuente, verificado, estado, creado_por)
             values ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8::jsonb, 'usuario', false, 'pendiente', $9)
             returning id::text as id`,
            [
                input.nombre,
                input.tipo,
                input.lng,
                input.lat,
                input.direccion ?? null,
                input.telefono ?? null,
                input.web ?? null,
                input.horarios && Object.keys(input.horarios).length > 0 ? JSON.stringify(input.horarios) : null,
                userId,
            ],
        );
        const id = rows[0].id;

        await client.query(
            `insert into public.restaurante_fuente
                (restaurante_id, fuente, id_externo, confianza, datos_crudos)
             values ($1, 'usuario', $2, 0.5, $3::jsonb)`,
            [
                id,
                `user-${crypto.randomUUID()}`,
                JSON.stringify({
                    nombre: input.nombre,
                    tipo: input.tipo,
                    creado_por: userId,
                }),
            ],
        );

        await client.query("COMMIT");
        return { id };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
