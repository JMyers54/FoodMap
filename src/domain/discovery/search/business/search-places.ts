import { requestPlaces } from "../data/sources/nominatim/client";
import { searchRestaurantsByName } from "../data/sources/postgres/search-by-name";
import type { PlaceResult, SearchInput } from "../schema";

function normalize(name: string): string {
    return name
        .toLocaleLowerCase("es")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

/** F2-06 · Búsqueda por nombre: primero nuestros locales, luego Nominatim (solo Caicedonia). */
export async function searchPlaces({ q, locale, limit }: SearchInput): Promise<PlaceResult[]> {
    const seen = new Set<string>();
    const merged: PlaceResult[] = [];

    for (const place of await searchRestaurantsByName(q, limit)) {
        const key = normalize(place.name);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(place);
    }

    // Si nuestros locales ya llenan el cupo, evitamos la llamada a Nominatim (1 req/s).
    if (merged.length >= limit) return merged;

    for (const place of await requestPlaces({ q, locale, limit })) {
        const key = normalize(place.name);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(place);
        if (merged.length >= limit) break;
    }

    return merged;
}
