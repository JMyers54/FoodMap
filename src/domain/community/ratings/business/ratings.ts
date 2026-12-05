import {
    deleteRating,
    getMyRating,
    getRestaurantRatingSummary,
    upsertRating,
    type RestaurantRatingSummary,
} from "../data/ratings-repository";

export async function setRating(
    userId: string,
    restauranteId: string,
    valor: number,
): Promise<void> {
    if (!Number.isInteger(valor) || valor < 1 || valor > 5) {
        throw new Error("La calificación debe ser un número entre 1 y 5");
    }
    await upsertRating(userId, restauranteId, valor);
}

export async function removeRating(userId: string, restauranteId: string): Promise<void> {
    await deleteRating(userId, restauranteId);
}

export async function getSummary(restauranteId: string): Promise<RestaurantRatingSummary> {
    return getRestaurantRatingSummary(restauranteId);
}

export async function getMy(userId: string, restauranteId: string): Promise<{ valor: number } | null> {
    return getMyRating(userId, restauranteId);
}
