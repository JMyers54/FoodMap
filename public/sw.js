/* FoodMap · service worker
 *
 * Guarda el app shell y las respuestas GET de nuestra API (tRPC y proxy de tiles)
 * para que la app abra sin red. Nunca guarda peticiones de Supabase Auth ni POST:
 * las credenciales viven solo en el cliente de Supabase.
 */
const CACHE = "foodmap-offline-v3";
const SHELL = ["/", "/manifest.webmanifest", "/sw.js"];
// Suficiente para el app shell, chunks y las teselas de una zona (F4-05).
const MAX_ENTRIES = 600;

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((cache) => cache.addAll(SHELL))
            .catch(() => undefined)
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key.startsWith("foodmap-offline-") && key !== CACHE)
                        .map((key) => caches.delete(key)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

async function put(request, response) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    if (keys.length > MAX_ENTRIES) {
        const evictable = keys.filter((key) => !SHELL.includes(new URL(key.url).pathname));
        await cache.delete(evictable[0] ?? keys[0]);
    }
}

async function networkFirst(request, asset = false) {
    try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") await put(request, response);
        return response;
    } catch {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (asset) return new Response("", { status: 503 });
        return (await caches.match("/")) || new Response("Sin conexión", { status: 503 });
    }
}

// Los archivos con hash de contenido son inmutables: sirven desde caché al instante.
// En desarrollo no llevan hash, por eso siguen yendo a la red para ver los cambios.
const HASHED_ASSET = /\/_next\/static\/.*[.-][a-zA-Z0-9_-]{8,}\.(js|css|woff2?|png|svg)$/;

async function cacheFirst(request, maxAgeMs = Infinity) {
    const cached = await caches.match(request);
    if (cached) {
        const servedAt = new Date(cached.headers.get("date") ?? "").getTime();
        if (!maxAgeMs || !Number.isFinite(servedAt) || Date.now() - servedAt < maxAgeMs) {
            return cached;
        }
    }
    try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") await put(request, response);
        return response;
    } catch {
        if (cached) return cached;
        return new Response("", { status: 503 });
    }
}

async function staleWhileRevalidate(request) {
    const cached = await caches.match(request);
    const network = fetch(request)
        .then(async (response) => {
            if (response.ok && response.type === "basic") await put(request, response);
            return response;
        })
        .catch(() => cached || new Response("Sin conexión", { status: 503 }));
    return cached || network;
}

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === "navigate") {
        event.respondWith(networkFirst(request));
        return;
    }

    if (HASHED_ASSET.test(url.pathname)) {
        event.respondWith(cacheFirst(request));
        return;
    }

    // Chunks de desarrollo (sin hash): cache-first con caducidad corta. Network-first
    // costaba ~12 s por recarga detrás del túnel y el revalidate en segundo plano
    // saturaba las conexiones y retrasaba la API. Tras un cambio de código puede
    // servirse la versión anterior durante 30 s; recarga pasados ese tiempo.
    if (url.pathname.startsWith("/_next/static/")) {
        event.respondWith(cacheFirst(request, 30_000));
        return;
    }

    // El resto del código de Next (HMR, sw.js) sigue viniendo de la red.
    if (url.pathname.startsWith("/_next/") || url.pathname === "/sw.js") {
        event.respondWith(networkFirst(request, true));
        return;
    }

    // El estilo se corrige en el proxy (ref_length con coalesce). Si se sirve desde
    // caché, MapLibre vuelve a avisar por cada feature sin esa propiedad.
    if (url.pathname.startsWith("/api/tiles/styles/")) {
        event.respondWith(networkFirst(request, true));
        return;
    }

    // Una respuesta con sesión no se puede cachear por URL: la clave no incluye
    // el token y otra cuenta podría recibir los datos (o un "admin: true" viejo).
    if (url.pathname.startsWith("/api/trpc") && request.headers.has("authorization")) {
        event.respondWith(fetch(request));
        return;
    }

    event.respondWith(staleWhileRevalidate(request));
});
