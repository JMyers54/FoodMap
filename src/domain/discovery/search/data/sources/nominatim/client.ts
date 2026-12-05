import "server-only";

import { request as httpRequest } from "node:https";

import type { PlaceResult, SearchInput } from "../../../schema";

type NominatimItem = {
    place_id: number;
    osm_type: string;
    osm_id: number;
    lat: string;
    lon: string;
    name?: string;
    display_name: string;
    category?: string;
    type?: string;
    address?: Record<string, string>;
};

const USER_AGENT = "FoodMap-dev/0.1";

/**
 * Caicedonia (Valle del Cauca): caja de ~5 km alrededor del centro sembrado
 * (4.3354479, -75.826652). `bounded=1` hace que Nominatim NO devuelva nada fuera de ella.
 * Orden Nominatim: oeste, norte, este, sur.
 */
export const CAICEDONIA_VIEWBOX = "-75.872,4.381,-75.781,4.290";

const MIN_INTERVAL_MS = 1100; // Nominatim: máximo 1 petición/segundo.
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 100;

const cache = new Map<string, { at: number; data: PlaceResult[] }>();
let lastRequestAt = 0;

/** Serializa las peticiones y respeta el límite de 1 req/s de Nominatim. */
async function waitForSlot(): Promise<void> {
    const next = Math.max(Date.now(), lastRequestAt + MIN_INTERVAL_MS);
    lastRequestAt = next;
    const delay = next - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
}

function requestJson(url: URL): Promise<NominatimItem[]> {
    return new Promise((resolve, reject) => {
        const req = httpRequest(
            url,
            {
                method: "GET",
                family: 4,
                timeout: 8000,
                headers: {
                    "User-Agent": USER_AGENT,
                    Accept: "application/json",
                },
            },
            (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    reject(new Error(`Nominatim respondió ${res.statusCode}`));
                    return;
                }

                let body = "";
                res.setEncoding("utf8");
                res.on("data", (chunk: string) => {
                    body += chunk;
                });
                res.on("end", () => {
                    try {
                        resolve(JSON.parse(body) as NominatimItem[]);
                    } catch (error) {
                        reject(error);
                    }
                });
            },
        );

        req.on("timeout", () => req.destroy(new Error("Nominatim tardó demasiado en responder")));
        req.on("error", reject);
        req.end();
    });
}

const FOOD_TYPES: Record<string, string> = {
    restaurant: "restaurant",
    // Solo categorías de comida: cafés y bares se tratan como restaurantes.
    cafe: "restaurant",
    coffee_shop: "restaurant",
    fast_food: "fast_food",
    fast_food_restaurant: "fast_food",
    bar: "restaurant",
    pub: "restaurant",
};

function descriptionOf(item: NominatimItem): string {
    const address = item.address ?? {};
    const locality = address.city ?? address.town ?? address.county ?? address.state ?? "";
    const country = address.country ?? "";
    return [locality, country].filter(Boolean).join(", ") || item.display_name.split(",").slice(1, 3).join(",").trim();
}

function toPlace(item: NominatimItem): PlaceResult | null {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const name = item.name?.trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    return {
        id: `${item.osm_type ?? "place"}-${item.osm_id ?? item.place_id}`,
        name,
        description: descriptionOf(item),
        lat,
        lng,
        kind: FOOD_TYPES[item.type ?? ""] ?? "place",
    };
}

/** Busca lugares por nombre en Nominatim. Solo se llama desde el servidor (ADR-008). */
export async function requestPlaces({
    q,
    locale,
    limit,
}: SearchInput): Promise<PlaceResult[]> {
    const params = new URLSearchParams({
        q,
        format: "jsonv2",
        addressdetails: "1",
        dedupe: "1",
        limit: String(limit),
        "accept-language": locale ?? "es",
        viewbox: CAICEDONIA_VIEWBOX,
        bounded: "1",
        countrycodes: "co",
    });

    const key = params.toString();
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

    await waitForSlot();
    const url = new URL(`https://nominatim.openstreetmap.org/search?${key}`);
    const items = await requestJson(url);
    const places = items
        .map(toPlace)
        .filter((place): place is PlaceResult => place !== null)
        .sort((a, b) => Number(b.kind !== "place") - Number(a.kind !== "place"));

    if (cache.size >= CACHE_MAX) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
    }
    cache.set(key, { at: Date.now(), data: places });
    return places;
}
