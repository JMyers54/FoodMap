import { listRestaurantsByOwner, type OwnedRestaurantRow } from "../data/sources/postgis/restaurant-repository";

export type MyRestaurant = {
    id: string;
    name: string;
    type: string;
    address: string | null;
    phone: string | null;
    website: string | null;
    horarios: unknown;
    lat: number;
    lng: number;
    estado: string;
};

export async function getMyRestaurants(userId: string): Promise<MyRestaurant[]> {
    const rows: OwnedRestaurantRow[] = await listRestaurantsByOwner(userId);
    return rows.map((r) => ({
        id: r.id,
        name: r.nombre,
        type: r.tipo,
        address: r.direccion,
        phone: r.telefono,
        website: r.web,
        horarios: r.horarios,
        lat: r.lat,
        lng: r.lng,
        estado: r.estado,
    }));
}
