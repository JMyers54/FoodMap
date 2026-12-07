import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export type PendingRestaurantRow = {
    id: string;
    nombre: string;
    tipo: string;
    direccion: string | null;
    telefono: string | null;
    web: string | null;
    lat: number;
    lng: number;
    fuente: string;
    creado_en: string;
    creado_por: string | null;
};

/** El servidor decide quién es administrador; el cliente solo envía su JWT. */
export async function isAdmin(userId: string): Promise<boolean> {
    const { rowCount } = await getPool().query(
        "select 1 from public.administrador where usuario_id = $1::uuid",
        [userId],
    );
    return (rowCount ?? 0) > 0;
}

export async function listPendingRestaurants(): Promise<PendingRestaurantRow[]> {
    const { rows } = await getPool().query<PendingRestaurantRow>(
        `select r.id::text as id,
                r.nombre,
                r.tipo,
                r.direccion,
                r.telefono,
                r.web,
                st_y(r.ubicacion::geometry) as lat,
                st_x(r.ubicacion::geometry) as lng,
                r.fuente,
                r.creado_en::text as creado_en,
                r.creado_por::text as creado_por
         from public.restaurante r
         where r.estado = 'pendiente'
         order by r.creado_en asc, r.nombre asc
         limit 100`,
    );
    return rows;
}

/** Solo pasa si sigue pendiente: evita revisar dos veces el mismo alta. */
export async function approvePendingRestaurant(
    restauranteId: string,
    adminId: string,
): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `update public.restaurante
            set estado = 'aprobado',
                verificado = true,
                revisado_por = $2::uuid,
                revisado_en = now(),
                motivo_rechazo = null
          where id = $1::uuid and estado = 'pendiente'`,
        [restauranteId, adminId],
    );
    return (rowCount ?? 0) > 0;
}

export async function rejectPendingRestaurant(
    restauranteId: string,
    adminId: string,
    motivo: string,
): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `update public.restaurante
            set estado = 'rechazado',
                verificado = false,
                revisado_por = $2::uuid,
                revisado_en = now(),
                motivo_rechazo = $3
          where id = $1::uuid and estado = 'pendiente'`,
        [restauranteId, adminId, motivo],
    );
    return (rowCount ?? 0) > 0;
}

export type RestaurantSearchRow = {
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
    fuente: string;
    verificado: boolean;
    ubicacion_corregida_en: string | null;
};

/** Escapa caracteres comodín de LIKE para búsqueda literal. */
function escapeLike(s: string): string {
    return s.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/** Búsqueda por nombre en la BD propia (trigram + LIKE), sin APIs externas. */
export async function searchRestaurants(term: string): Promise<RestaurantSearchRow[]> {
    const escaped = escapeLike(term);
    const { rows } = await getPool().query<RestaurantSearchRow>(
        `select r.id::text as id,
                r.nombre,
                r.tipo,
                r.direccion,
                r.telefono,
                r.web,
                r.horarios,
                st_y(r.ubicacion::geometry) as lat,
                st_x(r.ubicacion::geometry) as lng,
                r.estado,
                r.fuente,
                r.verificado,
                r.ubicacion_corregida_en::text as ubicacion_corregida_en
         from public.restaurante r
         where r.nombre ilike '%' || $1 || '%' escape '\\'
            or extensions.similarity(r.nombre, $2) > 0.25
         order by extensions.similarity(r.nombre, $2) desc, r.nombre asc
         limit 100`,
        [escaped, term],
    );
    return rows;
}

export async function updateRestaurantLocation(
    restauranteId: string,
    lat: number,
    lng: number,
    adminId: string,
    motivo: string | null,
): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `update public.restaurante
            set ubicacion = ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
                actualizado = now(),
                ubicacion_corregida_por = $4::uuid,
                ubicacion_corregida_en = now(),
                motivo_correccion = $5
          where id = $1::uuid`,
        [restauranteId, lng, lat, adminId, motivo],
    );
    return (rowCount ?? 0) > 0;
}

export type AdminCreateRestaurantInput = {
    nombre: string;
    tipo: string;
    lat: number;
    lng: number;
    direccion?: string;
    telefono?: string;
    web?: string;
    horarios?: Record<string, string> | null;
};

/**
 * Alta directa del admin (F3-17): entra aprobada y verificada, con fuente `admin`.
 * Reutiliza la regla de duplicados (<50 m y similitud >0.55) del alta de usuario.
 */
export async function createRestaurantByAdmin(
    input: AdminCreateRestaurantInput,
    adminId: string,
): Promise<{ id: string } | null> {
    const pool = getPool();
    const point = "ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography";

    // Nota F3-21: posible carrera entre este check y el insert (dos requests simultáneos).
    // Mitigación parcial: constraint/lock real requeriría cambios de esquema.
    const duplicate = await pool.query(
        `select id from public.restaurante
          where estado <> 'rechazado'
            and st_dwithin(ubicacion, ${point}, 50)
            and extensions.similarity(nombre, $3) > 0.55
          limit 1`,
        [input.lng, input.lat, input.nombre],
    );
    if (duplicate.rowCount) return null;

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const { rows } = await client.query<{ id: string }>(
            `insert into public.restaurante
                (nombre, tipo, ubicacion, direccion, telefono, web, horarios, fuente, verificado, estado, creado_por, revisado_por, revisado_en)
             values ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8::jsonb,
                     'admin', true, 'aprobado', $9, $9, now())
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
                adminId,
            ],
        );
        const id = rows[0].id;

        await client.query(
            `insert into public.restaurante_fuente
                (restaurante_id, fuente, id_externo, confianza, datos_crudos)
             values ($1, 'admin', $2, 1.00, $3::jsonb)`,
            [
                id,
                `admin-${crypto.randomUUID()}`,
                JSON.stringify({
                    nombre: input.nombre,
                    tipo: input.tipo,
                    creado_por: adminId,
                    verificado: true,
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

export async function updateRestaurantDetailsByAdmin(
    restauranteId: string,
    input: {
        nombre?: string;
        tipo?: string;
        direccion?: string | null;
        telefono?: string | null;
        web?: string | null;
        horarios?: Record<string, string> | null;
    },
): Promise<boolean> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    if (input.nombre !== undefined) {
        fields.push(`nombre = $${i++}`);
        values.push(input.nombre);
    }
    if (input.tipo !== undefined) {
        fields.push(`tipo = $${i++}`);
        values.push(input.tipo);
    }
    if (input.direccion !== undefined) {
        fields.push(`direccion = $${i++}`);
        values.push(input.direccion);
    }
    if (input.telefono !== undefined) {
        fields.push(`telefono = $${i++}`);
        values.push(input.telefono);
    }
    if (input.web !== undefined) {
        fields.push(`web = $${i++}`);
        values.push(input.web);
    }
    if (input.horarios !== undefined) {
        fields.push(`horarios = $${i++}::jsonb`);
        values.push(input.horarios && Object.keys(input.horarios).length > 0 ? JSON.stringify(input.horarios) : null);
    }
    if (fields.length === 0) return true;
    fields.push(`actualizado = now()`);
    values.push(restauranteId);
    const { rowCount } = await getPool().query(
        `update public.restaurante set ${fields.join(", ")} where id = $${i}::uuid`,
        values,
    );
    return (rowCount ?? 0) > 0;
}

export async function updateRestaurantDetailsByOwner(
    restauranteId: string,
    userId: string,
    input: {
        nombre?: string;
        tipo?: string;
        direccion?: string | null;
        telefono?: string | null;
        web?: string | null;
        horarios?: Record<string, string> | null;
    },
): Promise<boolean> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    if (input.nombre !== undefined) {
        fields.push(`nombre = $${i++}`);
        values.push(input.nombre);
    }
    if (input.tipo !== undefined) {
        fields.push(`tipo = $${i++}`);
        values.push(input.tipo);
    }
    if (input.direccion !== undefined) {
        fields.push(`direccion = $${i++}`);
        values.push(input.direccion);
    }
    if (input.telefono !== undefined) {
        fields.push(`telefono = $${i++}`);
        values.push(input.telefono);
    }
    if (input.web !== undefined) {
        fields.push(`web = $${i++}`);
        values.push(input.web);
    }
    if (input.horarios !== undefined) {
        fields.push(`horarios = $${i++}::jsonb`);
        values.push(input.horarios && Object.keys(input.horarios).length > 0 ? JSON.stringify(input.horarios) : null);
    }
    if (fields.length === 0) return true;
    fields.push(`actualizado = now()`);
    values.push(restauranteId);
    values.push(userId);
    const { rowCount } = await getPool().query(
        `update public.restaurante set ${fields.join(", ")} where id = $${i}::uuid and creado_por = $${i + 1}::uuid`,
        values,
    );
    return (rowCount ?? 0) > 0;
}

/**
 * Borrado definitivo (F3-17). Solo borra si el nombre escrito coincide, para que
 * un clic accidental o una llamada directa a la API no elimine la fila equivocada.
 * Las FK en cascada limpian favoritos y filas de origen.
 */
export async function deleteRestaurantById(
    restauranteId: string,
    confirmacion: string,
): Promise<boolean> {
    // Auditoría mínima (F3-21): registrar intento de borrado en logs del servidor.
    // TODO: persistir en tabla de auditoría si se requiere trazabilidad formal.
    const { rows } = await getPool().query<{ nombre: string }>(
        `select nombre from public.restaurante where id = $1::uuid limit 1`,
        [restauranteId],
    );
    const { rowCount } = await getPool().query(
        `delete from public.restaurante
          where id = $1::uuid
            and lower(btrim(nombre)) = lower(btrim($2))`,
        [restauranteId, confirmacion],
    );
    if ((rowCount ?? 0) > 0 && rows[0]) {
        console.info("[admin-audit] restaurant.deleted", {
            restauranteId,
            nombre: rows[0].nombre,
            at: new Date().toISOString(),
        });
    }
    return (rowCount ?? 0) > 0;
}
