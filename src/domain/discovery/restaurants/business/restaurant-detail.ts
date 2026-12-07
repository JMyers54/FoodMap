import { findRestaurantById } from "../data/sources/postgis/restaurant-repository";

export type RestaurantDetail = {
    id: string;
    name: string;
    type: string;
    cuisines: string[];
    verified: boolean;
    address: string | null;
    phone: string | null;
    website: string | null;
    hasHours: boolean;
    hoursText: Record<string, string> | null;
    lat: number;
    lng: number;
};

export async function getRestaurantDetail(
    id: string,
): Promise<RestaurantDetail | null> {
    const row = await findRestaurantById(id);
    if (!row) return null;

    const hoursObj =
        row.horarios != null && typeof row.horarios === "object" && !Array.isArray(row.horarios)
            ? (row.horarios as Record<string, string>)
            : null;
    const hasHours = hoursObj != null && Object.keys(hoursObj).length > 0;
    return {
        id: row.id,
        name: row.nombre,
        type: row.tipo,
        cuisines: row.cocinas,
        verified: row.verificado,
        address: row.direccion,
        phone: row.telefono,
        website: row.web,
        hasHours,
        hoursText: hasHours ? hoursObj : null,
        lat: row.lat,
        lng: row.lng,
    };
}
