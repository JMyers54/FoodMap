/**
 * F4-05: obtener (no generar) los tiles vectoriales de la zona y dejar que el
 * service worker los guarde en caché. OpenFreeMap se sirve siempre por nuestro
 * proxy `/api/tiles`, así que el navegador no ve el dominio externo.
 */
const TILE_ORIGIN = "https://tiles.openfreemap.org";
const TILE_PROXY_PATH = "/api/tiles";
const STYLE_URL = `${TILE_ORIGIN}/styles/liberty`;
const MIN_ZOOM = 13;
const MAX_ZOOM = 17;
const MAX_TILES = 400;
const CONCURRENCY = 6;

type StyleJson = {
    sprite?: string;
    glyphs?: string;
    sources: Record<string, { type?: string; url?: string; tiles?: string[] }>;
};

type TileJson = { tiles?: string[] };

function proxied(url: string): string {
    return url.startsWith(`${TILE_ORIGIN}/`)
        ? `${TILE_PROXY_PATH}${url.slice(TILE_ORIGIN.length)}`
        : url;
}

function lngToTile(lng: number, zoom: number): number {
    return Math.floor(((lng + 180) / 360) * 2 ** zoom);
}

function latToTile(lat: number, zoom: number): number {
    const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
    const radians = (clamped * Math.PI) / 180;
    return Math.floor(
        ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * 2 ** zoom,
    );
}

/** Rango de teselas XYZ que cubre el círculo de la zona, para los zooms permitidos. */
export function zoneTileUrls(zone: { lat: number; lng: number; radiusM: number }, template: string) {
    const latDelta = zone.radiusM / 111_320;
    const lngDelta = zone.radiusM / (111_320 * Math.cos((zone.lat * Math.PI) / 180));
    const minLat = zone.lat - latDelta;
    const maxLat = zone.lat + latDelta;
    const minLng = zone.lng - lngDelta;
    const maxLng = zone.lng + lngDelta;
    const urls: string[] = [];

    for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom++) {
        const x0 = lngToTile(minLng, zoom);
        const x1 = lngToTile(maxLng, zoom);
        const y0 = latToTile(maxLat, zoom);
        const y1 = latToTile(minLat, zoom);
        for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
                urls.push(
                    proxied(
                        template
                            .replace("{z}", String(zoom))
                            .replace("{x}", String(x))
                            .replace("{y}", String(y)),
                    ),
                );
                if (urls.length >= MAX_TILES) return urls;
            }
        }
    }
    return urls;
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`No se pudo obtener ${url}`);
    return (await response.json()) as T;
}

/** Descarga las teselas con concurrencia limitada y avisa del progreso. */
export async function prefetchZoneTiles(
    zone: { lat: number; lng: number; radiusM: number },
    onProgress?: (done: number, total: number) => void,
): Promise<number> {
    const style = await fetchJson<StyleJson>(proxied(STYLE_URL));
    const vectorSource = Object.values(style.sources).find((source) => source.type === "vector");
    if (!vectorSource?.url) throw new Error("El estilo no tiene una fuente vectorial");

    const tileJson = await fetchJson<TileJson>(proxied(vectorSource.url));
    const template = tileJson.tiles?.[0];
    if (!template) throw new Error("La fuente no define plantilla de teselas");

    const extras: string[] = [proxied(STYLE_URL), proxied(vectorSource.url)];
    if (style.sprite) {
        extras.push(proxied(`${style.sprite}.json`), proxied(`${style.sprite}.png`));
    }
    if (style.glyphs) {
        extras.push(
            proxied(
                style.glyphs
                    .replace("{fontstack}", "Noto Sans Regular")
                    .replace("{range}", "0-255"),
            ),
        );
    }

    const urls = [...new Set([...extras, ...zoneTileUrls(zone, template)])];
    let next = 0;
    let done = 0;
    onProgress?.(0, urls.length);

    const worker = async () => {
        while (next < urls.length) {
            const url = urls[next++];
            try {
                const response = await fetch(url);
                if (response.ok) await response.arrayBuffer();
            } catch {
                // Un tile que falle se pedirá de nuevo al navegar; no aborta la descarga.
            }
            done += 1;
            onProgress?.(done, urls.length);
        }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    return urls.length;
}
