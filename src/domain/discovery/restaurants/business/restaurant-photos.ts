import {
    addRestaurantPhotoByAdmin,
    addRestaurantPhotoByOwner,
    listRestaurantPhotos,
    removeRestaurantPhotoByAdmin,
    removeRestaurantPhotoByOwner,
    type RestaurantPhotoRow,
} from "../data/sources/postgis/restaurant-photos-repository";

export async function getRestaurantPhotos(restauranteId: string): Promise<RestaurantPhotoRow[]> {
    return listRestaurantPhotos(restauranteId);
}

export async function addPhotoAsOwner(
    restauranteId: string,
    userId: string,
    url: string,
): Promise<void> {
    const u = url.trim();
    if (!u.startsWith("http://") && !u.startsWith("https://")) {
        throw new Error("URL inválida");
    }
    if (u.length > 2000) throw new Error("URL demasiado larga");
    const ok = await addRestaurantPhotoByOwner(restauranteId, userId, u);
    if (!ok) throw new Error("No autorizado o restaurante no encontrado");
}

export async function removePhotoAsOwner(
    restauranteId: string,
    userId: string,
    photoId: string,
): Promise<void> {
    const ok = await removeRestaurantPhotoByOwner(restauranteId, userId, photoId);
    if (!ok) throw new Error("No se pudo eliminar la foto");
}
export async function addPhotoAsAdmin(restauranteId: string, url: string): Promise<void> {
    const u = url.trim();
    if (!u.startsWith("http://") && !u.startsWith("https://")) throw new Error("URL inválida");
    if (u.length > 2000) throw new Error("URL demasiado larga");
    const ok = await addRestaurantPhotoByAdmin(restauranteId, u);
    if (!ok) throw new Error("Restaurante no encontrado");
}

export async function removePhotoAsAdmin(restauranteId: string, photoId: string): Promise<void> {
    const ok = await removeRestaurantPhotoByAdmin(restauranteId, photoId);
    if (!ok) throw new Error("No se pudo eliminar la foto");
}
