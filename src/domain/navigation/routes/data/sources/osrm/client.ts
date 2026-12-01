import "server-only";

import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

import type { RouteInput, RouteMode } from "../../../schema";

type OsrmResponse = {
    code: string;
    routes?: Array<{
        distance: number;
        duration: number;
        geometry: { type: string; coordinates: [number, number][] };
    }>;
};

/**
 * Cada modo usa un servidor OSRM con su propio perfil. El demo de `router.project-osrm.org`
 * solo tiene perfil coche, por eso `walk`/`bike` apuntan a las instancias de FOSSGIS
 * (`routed-foot` / `routed-bike`): así las tres geometrías y duraciones son realmente distintas.
 *
 * Para un despliegue propio basta con definir `OSRM_BASE_URL` (o una por modo).
 */
const GENERIC_BASE = process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";

const MODE_BASE: Record<RouteMode, string> = {
    car: process.env.OSRM_CAR_URL ?? GENERIC_BASE,
    walk: process.env.OSRM_WALK_URL ?? "https://routing.openstreetmap.de/routed-foot",
    bike: process.env.OSRM_BIKE_URL ?? "https://routing.openstreetmap.de/routed-bike",
};

/** `fetch` de Next sale por IPv6 y OSRM no responde ahí; forzamos IPv4. */
function requestJson(url: URL): Promise<OsrmResponse> {
    const requester = url.protocol === "https:" ? httpsRequest : httpRequest;

    return new Promise((resolve, reject) => {
        const req = requester(
            url,
            {
                method: "GET",
                family: 4,
                timeout: 8000,
                headers: { "User-Agent": "FoodMap-dev/0.1" },
            },
            (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    reject(new Error(`OSRM respondió ${res.statusCode}`));
                    return;
                }

                let body = "";
                res.setEncoding("utf8");
                res.on("data", (chunk: string) => {
                    body += chunk;
                });
                res.on("end", () => {
                    try {
                        resolve(JSON.parse(body) as OsrmResponse);
                    } catch (error) {
                        reject(error);
                    }
                });
            },
        );

        req.on("timeout", () => req.destroy(new Error("OSRM tardó demasiado en responder")));
        req.on("error", reject);
        req.end();
    });
}

type OsrmRoute = NonNullable<OsrmResponse["routes"]>[number];

/**
 * Las rutas cambian poco: el mismo origen (redondeado) y destino se piden muchas veces
 * mientras el usuario se mueve. Cacheamos en memoria para no depender de OSRM en cada
 * refetch y para que las respuestas repetidas sean instantáneas.
 */
const ROUTE_TTL_MS = 10 * 60_000;
const ROUTE_CACHE_MAX = 200;
const routeCache = new Map<string, { route: OsrmRoute; expires: number }>();

const round = (value: number) => Math.round(value * 10_000) / 10_000;

function cacheKey({ from, to, mode }: RouteInput): string {
    return `${mode}:${round(from.lat)},${round(from.lng)}:${round(to.lat)},${round(to.lng)}`;
}

async function fetchRoute(base: string, coords: string): Promise<OsrmRoute[]> {
    const url = new URL(
        // `simplified` basta para dibujar la línea y reduce mucho el payload.
        `${base}/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=false`,
    );
    const payload = await requestJson(url);
    if (payload.code !== "Ok" || !payload.routes?.length) {
        throw new Error(`OSRM no encontró ruta (${payload.code})`);
    }
    return payload.routes;
}

export async function requestRoute(input: RouteInput) {
    const key = cacheKey(input);
    const cached = routeCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.route;

    const { from, to, mode } = input;
    const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
    const base = MODE_BASE[mode];

    let route: OsrmRoute;
    try {
        route = (await fetchRoute(base, coords))[0];
    } catch (error) {
        // Si el servidor especializado falla, degradamos al genérico para no romper la ruta.
        if (base === GENERIC_BASE) throw error;
        route = (await fetchRoute(GENERIC_BASE, coords))[0];
    }

    if (routeCache.size >= ROUTE_CACHE_MAX) {
        const oldest = routeCache.keys().next().value;
        if (oldest) routeCache.delete(oldest);
    }
    routeCache.set(key, { route, expires: Date.now() + ROUTE_TTL_MS });
    return route;
}
