import {
    addFavorite,
    listFavorites,
    removeFavorite,
    type FavoriteRow,
} from "../data/favorites-repository";

export async function getFavorites(userId: string): Promise<FavoriteRow[]> {
    return listFavorites(userId);
}

export async function saveFavorite(userId: string, restauranteId: string): Promise<void> {
    await addFavorite(userId, restauranteId);
}

export async function deleteFavorite(userId: string, restauranteId: string): Promise<void> {
    await removeFavorite(userId, restauranteId);
}
