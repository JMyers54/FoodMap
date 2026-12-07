import "server-only";

import { getPool } from "@/domain/discovery/restaurants/data/sources/postgis/client";

export type EventRow = {
    id: string;
    nombre: string;
    descripcion: string | null;
    activo: boolean;
    creado_en: string;
    participantes: number;
};

export type EventParticipantRow = {
    restaurante_id: string;
    nombre: string;
    tipo: string;
    lat: number;
    lng: number;
};

export async function listEvents(): Promise<EventRow[]> {
    const { rows } = await getPool().query<EventRow>(
        `select e.id::text as id,
                e.nombre,
                e.descripcion,
                e.activo,
                e.creado_en::text as creado_en,
                count(er.restaurante_id)::int as participantes
         from public.evento e
         left join public.evento_restaurante er on er.evento_id = e.id
         group by e.id
         order by e.creado_en desc, e.nombre asc`,
    );
    return rows;
}

export async function listActiveEvents(): Promise<EventRow[]> {
    const { rows } = await getPool().query<EventRow>(
        `select e.id::text as id,
                e.nombre,
                e.descripcion,
                e.activo,
                e.creado_en::text as creado_en,
                count(er.restaurante_id)::int as participantes
         from public.evento e
         left join public.evento_restaurante er on er.evento_id = e.id
         where e.activo = true
         group by e.id
         order by e.nombre asc`,
    );
    return rows;
}

export async function createEvent(input: { nombre: string; descripcion?: string | null; creadoPor: string }): Promise<{ id: string }> {
    const { rows } = await getPool().query<{ id: string }>(
        `insert into public.evento (nombre, descripcion, creado_por)
         values ($1, $2, $3::uuid)
         returning id::text as id`,
        [input.nombre.trim(), input.descripcion?.trim() || null, input.creadoPor],
    );
    return { id: rows[0].id };
}

export async function setEventActive(eventoId: string, activo: boolean): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `update public.evento set activo = $2 where id = $1::uuid`,
        [eventoId, activo],
    );
    return (rowCount ?? 0) > 0;
}

export async function deleteEvent(eventoId: string): Promise<boolean> {
    const { rowCount } = await getPool().query(
        `delete from public.evento where id = $1::uuid`,
        [eventoId],
    );
    return (rowCount ?? 0) > 0;
}

export async function listEventParticipants(eventoId: string): Promise<EventParticipantRow[]> {
    const { rows } = await getPool().query<EventParticipantRow>(
        `select r.id::text as restaurante_id,
                r.nombre,
                r.tipo,
                st_y(r.ubicacion::geometry) as lat,
                st_x(r.ubicacion::geometry) as lng
         from public.evento_restaurante er
         join public.restaurante r on r.id = er.restaurante_id
         where er.evento_id = $1::uuid and r.estado = 'aprobado'
         order by r.nombre asc`,
        [eventoId],
    );
    return rows;
}

export async function joinEvent(eventoId: string, restauranteId: string, userId: string): Promise<"ok" | "not_owner" | "not_found" | "inactive"> {
    const pool = getPool();
    const ev = await pool.query<{ activo: boolean }>(`select activo from public.evento where id = $1::uuid`, [eventoId]);
    if (ev.rowCount === 0) return "not_found";
    if (!ev.rows[0].activo) return "inactive";

    const own = await pool.query(
        `select 1 from public.restaurante where id = $1::uuid and creado_por = $2::uuid and estado = 'aprobado'`,
        [restauranteId, userId],
    );
    if (own.rowCount === 0) return "not_owner";

    await pool.query(
        `insert into public.evento_restaurante (evento_id, restaurante_id, creado_por)
         values ($1::uuid, $2::uuid, $3::uuid)
         on conflict (evento_id, restaurante_id) do nothing`,
        [eventoId, restauranteId, userId],
    );
    return "ok";
}

export async function leaveEvent(eventoId: string, restauranteId: string, userId: string): Promise<"ok" | "not_owner"> {
    const pool = getPool();
    const own = await pool.query(
        `select 1 from public.restaurante where id = $1::uuid and creado_por = $2::uuid`,
        [restauranteId, userId],
    );
    if (own.rowCount === 0) return "not_owner";
    await pool.query(
        `delete from public.evento_restaurante where evento_id = $1::uuid and restaurante_id = $2::uuid`,
        [eventoId, restauranteId],
    );
    return "ok";
}

export async function listEventIdsForRestaurant(restauranteId: string): Promise<string[]> {
    const { rows } = await getPool().query<{ evento_id: string }>(
        `select evento_id::text as evento_id from public.evento_restaurante where restaurante_id = $1::uuid`,
        [restauranteId],
    );
    return rows.map((r) => r.evento_id);
}
