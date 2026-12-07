import {
    DuplicateRestaurantError,
    type CreateRestaurantInput,
} from "@/domain/discovery/restaurants/business/create-restaurant";

import {
    approvePendingRestaurant,
    createRestaurantByAdmin,
    deleteRestaurantById,
    isAdmin,
    listPendingRestaurants,
    rejectPendingRestaurant,
    searchRestaurants,
    updateRestaurantDetailsByAdmin,
    updateRestaurantLocation,
    type PendingRestaurantRow,
    type RestaurantSearchRow,
} from "../data/moderation-repository";

export type { PendingRestaurantRow, RestaurantSearchRow };

/** Se lanza cuando otro administrador revisó el alta mientras se mostraba la cola. */
export class ReviewConflictError extends Error {
    constructor() {
        super("El restaurante ya fue revisado");
        this.name = "ReviewConflictError";
    }
}

type Verdict = { allowed: boolean; at: number };

/** TTL corto: revocar a un administrador tarda como máximo este tiempo en surtir efecto. */
const VERDICT_TTL_MS = 60_000;
const verdicts = new Map<string, Verdict>();
const inFlight = new Map<string, Promise<boolean>>();

export async function canAdminister(userId: string): Promise<boolean> {
    const hit = verdicts.get(userId);
    if (hit && Date.now() - hit.at < VERDICT_TTL_MS) return hit.allowed;

    const running = inFlight.get(userId);
    if (running) return running;

    const task = isAdmin(userId)
        .then((allowed) => {
            verdicts.set(userId, { allowed, at: Date.now() });
            return allowed;
        })
        .finally(() => inFlight.delete(userId));

    inFlight.set(userId, task);
    return task;
}

export function getPendingRestaurants(): Promise<PendingRestaurantRow[]> {
    return listPendingRestaurants();
}

export async function approveRestaurant(
    restauranteId: string,
    adminId: string,
): Promise<void> {
    if (!(await approvePendingRestaurant(restauranteId, adminId))) {
        throw new ReviewConflictError();
    }
}

export async function rejectRestaurant(
    restauranteId: string,
    adminId: string,
    motivo: string,
): Promise<void> {
    if (!(await rejectPendingRestaurant(restauranteId, adminId, motivo))) {
        throw new ReviewConflictError();
    }
}

export class RestaurantNotFoundError extends Error {
    constructor() {
        super("Restaurante no encontrado");
        this.name = "RestaurantNotFoundError";
    }
}

export function findRestaurants(term: string): Promise<RestaurantSearchRow[]> {
    return searchRestaurants(term);
}

export async function correctRestaurantLocation(
    restauranteId: string,
    lat: number,
    lng: number,
    adminId: string,
    motivo: string | null,
): Promise<void> {
    if (!(await updateRestaurantLocation(restauranteId, lat, lng, adminId, motivo))) {
        throw new RestaurantNotFoundError();
    }
}

/** F3-17: alta directa aprobada y verificada; duplicados se tratan igual que en el alta de usuario. */
export async function createRestaurantAsAdmin(
    input: CreateRestaurantInput,
    adminId: string,
): Promise<{ id: string }> {
    const created = await createRestaurantByAdmin(input, adminId);
    if (!created) throw new DuplicateRestaurantError();
    return created;
}

export async function updateRestaurantDetailsAsAdmin(
    restauranteId: string,
    input: {
        nombre?: string;
        tipo?: string;
        direccion?: string | null;
        telefono?: string | null;
        web?: string | null;
        horarios?: Record<string, string> | null;
    },
): Promise<void> {
    if (!(await updateRestaurantDetailsByAdmin(restauranteId, input))) {
        throw new RestaurantNotFoundError();
    }
}

export async function updateRestaurantDetailsAsOwner(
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
): Promise<void> {
    const { updateRestaurantDetailsByOwner } = await import("../data/moderation-repository");
    if (!(await updateRestaurantDetailsByOwner(restauranteId, userId, input))) {
        throw new RestaurantNotFoundError();
    }
}

/** F3-17: DELETE definitivo; las FK en cascada limpian favoritos y filas de origen. */
export async function deleteRestaurantAsAdmin(
    restauranteId: string,
    confirmacion: string,
): Promise<void> {
    if (!(await deleteRestaurantById(restauranteId, confirmacion))) {
        throw new RestaurantNotFoundError();
    }
}
