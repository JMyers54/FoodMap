import {
    createEvent as createEventRepo,
    deleteEvent as deleteEventRepo,
    joinEvent as joinEventRepo,
    leaveEvent as leaveEventRepo,
    listActiveEvents,
    listEventIdsForRestaurant,
    listEventParticipants,
    listEvents,
    setEventActive,
    type EventParticipantRow,
    type EventRow,
} from "../data/events-repository";

export type Event = {
    id: string;
    name: string;
    description: string | null;
    active: boolean;
    createdAt: string;
    participants: number;
};

export type EventParticipant = {
    restaurantId: string;
    name: string;
    type: string;
    lat: number;
    lng: number;
};

function toEvent(row: EventRow): Event {
    return {
        id: row.id,
        name: row.nombre,
        description: row.descripcion,
        active: row.activo,
        createdAt: row.creado_en,
        participants: row.participantes,
    };
}

export async function getEvents(): Promise<Event[]> {
    return (await listEvents()).map(toEvent);
}

export async function getActiveEvents(): Promise<Event[]> {
    return (await listActiveEvents()).map(toEvent);
}

export async function adminCreateEvent(input: { nombre: string; descripcion?: string | null }, userId: string): Promise<{ id: string }> {
    return createEventRepo({ nombre: input.nombre, descripcion: input.descripcion, creadoPor: userId });
}

export async function adminSetEventActive(eventoId: string, activo: boolean): Promise<void> {
    const ok = await setEventActive(eventoId, activo);
    if (!ok) throw new Error("Evento no encontrado");
}

export async function adminDeleteEvent(eventoId: string): Promise<void> {
    const ok = await deleteEventRepo(eventoId);
    if (!ok) throw new Error("Evento no encontrado");
}

export async function getEventParticipants(eventoId: string): Promise<EventParticipant[]> {
    const rows: EventParticipantRow[] = await listEventParticipants(eventoId);
    return rows.map((r) => ({ restaurantId: r.restaurante_id, name: r.nombre, type: r.tipo, lat: r.lat, lng: r.lng }));
}

export class EventJoinError extends Error {
    code: "not_owner" | "not_found" | "inactive";
    constructor(code: "not_owner" | "not_found" | "inactive") {
        super(code);
        this.code = code;
    }
}

export async function ownerJoinEvent(eventoId: string, restauranteId: string, userId: string): Promise<void> {
    const res = await joinEventRepo(eventoId, restauranteId, userId);
    if (res !== "ok") throw new EventJoinError(res);
}

export async function ownerLeaveEvent(eventoId: string, restauranteId: string, userId: string): Promise<void> {
    const res = await leaveEventRepo(eventoId, restauranteId, userId);
    if (res !== "ok") throw new EventJoinError("not_owner");
}

export async function getRestaurantEventIds(restauranteId: string): Promise<string[]> {
    return listEventIdsForRestaurant(restauranteId);
}
