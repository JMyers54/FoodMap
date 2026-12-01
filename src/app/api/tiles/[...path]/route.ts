import { NextRequest } from "next/server";

/**
 * Proxy del estilo, sprites, glyphs y tiles de OpenFreeMap.
 * El navegador solo ve nuestro dominio, así un bloqueador o un firewall
 * del dispositivo no puede cortar las peticiones a tiles.openfreemap.org.
 */
const UPSTREAM_ORIGIN = "https://tiles.openfreemap.org";
const TIMEOUT_MS = 10_000;
const FORWARDED_HEADERS = ["accept", "accept-language"];

/**
 * El estilo liberty compara `ref_length` con números, pero algunos features no
 * traen esa propiedad. MapLibre avisa en cada feature (`null` no es número) y
 * descarta el escudo. `coalesce(..., 0)` mantiene el diseño y calla el aviso.
 */
const NUMBER_OPERATORS = new Set(["<", "<=", ">", ">="]);

function patchRefLength(value: unknown): void {
    if (!Array.isArray(value)) return;

    if (
        value.length === 3 &&
        NUMBER_OPERATORS.has(value[0]) &&
        Array.isArray(value[1]) &&
        value[1][0] === "get" &&
        value[1][1] === "ref_length" &&
        typeof value[2] === "number"
    ) {
        value[1] = ["coalesce", ["get", "ref_length"], 0];
        return;
    }

    for (const child of value) patchRefLength(child);
}

function patchStyle(body: string): string {
    try {
        const style: unknown = JSON.parse(body);
        const layers = (style as { layers?: unknown })?.layers;
        if (Array.isArray(layers)) {
            for (const layer of layers) {
                patchRefLength((layer as { filter?: unknown })?.filter);
            }
        }
        return JSON.stringify(style);
    } catch {
        return body;
    }
}

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ path: string[] }> },
) {
    const { path } = await context.params;

    if (path.length === 0) {
        return new Response("Missing tile path", { status: 400 });
    }

    const segments = path.map((segment) => encodeURIComponent(segment)).join("/");
    const target = `${UPSTREAM_ORIGIN}/${segments}${request.nextUrl.search}`;

    const headers = new Headers();
    for (const name of FORWARDED_HEADERS) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
    }

    let upstream: Response;
    try {
        upstream = await fetch(target, {
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch {
        return new Response("Tile upstream unavailable", { status: 502 });
    }

    const responseHeaders = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) responseHeaders.set("content-type", contentType);

    const cacheControl = upstream.headers.get("cache-control");
    responseHeaders.set("cache-control", cacheControl ?? "public, max-age=3600");

    for (const name of ["etag", "last-modified"]) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
    }

    if (path[0] === "styles") {
        const patched = patchStyle(await upstream.text());
        responseHeaders.set("content-type", "application/json; charset=utf-8");
        return new Response(patched, {
            status: upstream.status,
            statusText: upstream.statusText,
            headers: responseHeaders,
        });
    }

    return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
    });
}
