export type TrackedPosition = { lat: number; lng: number; accuracyM?: number };

type WatchUserPositionOptions = {
    minDistanceM: number;
    minIntervalMs: number;
    onPosition: (position: TrackedPosition) => void;
    onError: (code: number) => void;
};

export function distanceMeters(a: TrackedPosition, b: TrackedPosition): number {
    const toRad = (value: number) => (value * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * Adquisición en dos fases: una posición aproximada inmediata (red/Wi-Fi, con caché)
 * para que el mapa aparezca enseguida, y el watch de alta precisión para refinarla.
 * El watch sigue activo para el seguimiento continuo.
 */
export function watchUserPosition({
    minDistanceM,
    minIntervalMs,
    onPosition,
    onError,
}: WatchUserPositionOptions): () => void {
    let lastAccepted: TrackedPosition | null = null;
    let lastAcceptedAt = 0;
    let hasPosition = false;
    let hasPrecise = false;
    let settled = false;
    let stopped = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const schedule = (callback: () => void, delayMs: number) => {
        const id = setTimeout(() => {
            timers.delete(id);
            if (!stopped) callback();
        }, delayMs);
        timers.add(id);
    };

    const clearTimers = () => {
        for (const id of timers) clearTimeout(id);
        timers.clear();
    };

    const accept = (coords: GeolocationCoordinates, precise = false) => {
        if (stopped) return;
        // Una lectura vieja por red nunca debe sobrescribir una posición ya precisa.
        if (hasPrecise && !precise) return;
        const next = { lat: coords.latitude, lng: coords.longitude, accuracyM: coords.accuracy };

        if (lastAccepted && !(precise && !hasPrecise)) {
            if (Date.now() - lastAcceptedAt < minIntervalMs) return;
            if (distanceMeters(lastAccepted, next) < minDistanceM) return;
        }
        if (precise && hasPrecise && lastAccepted && distanceMeters(lastAccepted, next) < 1) return;

        const firstPrecise = precise && !hasPrecise;
        if (precise) hasPrecise = true;
        lastAccepted = next;
        lastAcceptedAt = Date.now();
        hasPosition = true;
        settled = false;
        // Solo cancelamos el corte duro: el watch de precisión debe seguir activo.
        if (!firstPrecise) clearTimers();
        onPosition(next);
    };

    const fail = (code: number) => {
        if (stopped || settled || hasPosition) return;
        settled = true;
        clearTimers();
        onError(code);
    };

    // Fase rápida: reutiliza la última lectura conocida y no espera al GPS satelital.
    navigator.geolocation.getCurrentPosition(
        (position) => accept(position.coords),
        () => {
            // Si falla, seguimos con el watch y con el reintento de abajo.
        },
        { enableHighAccuracy: false, maximumAge: 300_000, timeout: 4_000 },
    );

    const watchId = navigator.geolocation.watchPosition(
        (position) => accept(position.coords, true),
        (error) => fail(error.code),
        { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
    );

    // Segunda oportunidad por red si la primera lectura rápida tampoco llegó.
    schedule(() => {
        if (hasPosition) return;
        navigator.geolocation.getCurrentPosition(
            (position) => accept(position.coords),
            () => undefined,
            { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
        );
    }, 5_000);

    // Nunca dejar el aviso en "Buscando ubicación…" para siempre.
    schedule(() => fail(2), 25_000);

    return () => {
        stopped = true;
        clearTimers();
        navigator.geolocation.clearWatch(watchId);
    };
}
