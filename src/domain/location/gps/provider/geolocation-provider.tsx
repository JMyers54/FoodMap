"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { distanceMeters, watchUserPosition } from "../service/watch-user-position";
import {
    GeolocationContext,
    type GeoMessageKey,
    type GeoPosition,
    type GeoStatus,
} from "./geolocation-context";

export function GeolocationProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<GeoStatus>("idle");
    const [position, setPosition] = useState<GeoPosition | null>(null);
    const [queryPosition, setQueryPosition] = useState<GeoPosition | null>(null);
    const [messageKey, setMessageKey] = useState<GeoMessageKey | null>(null);
    const stopWatchingRef = useRef<(() => void) | null>(null);
    const queryPositionRef = useRef<GeoPosition | null>(null);

    const requestLocation = useCallback(() => {
        if (stopWatchingRef.current) return;

        if (!("geolocation" in navigator)) {
            setStatus("unavailable");
            setMessageKey("unsupported");
            return;
        }

        setStatus("prompt");
        setMessageKey(null);

        stopWatchingRef.current = watchUserPosition({
            // El marcador del mapa no necesita 1 actualización de React por segundo;
            // 10 m / 1 s mantiene el seguimiento fluido sin re-renderizar todo.
            minDistanceM: 10,
            minIntervalMs: 1_000,
            onPosition: (next) => {
                setPosition(next);
                setStatus("granted");
                setMessageKey(null);

                const last = queryPositionRef.current;
                if (!last || distanceMeters(last, next) >= 50) {
                    queryPositionRef.current = next;
                    setQueryPosition(next);
                }
            },
            onError: (code) => {
                const denied = code === 1;
                setStatus(denied ? "denied" : "unavailable");
                setMessageKey(denied ? "denied" : "unavailable");
                if (denied) {
                    stopWatchingRef.current?.();
                    stopWatchingRef.current = null;
                }
            },
        });
    }, []);

    // El permiso se pide al abrir la app: no hay botón de ubicación en la interfaz.
    // En desarrollo StrictMode desmonta y vuelve a montar el provider; si el watch
    // quedó cancelado pero el estado sigue en "prompt", hay que volver a pedirlo.
    useEffect(() => {
        if ((status === "idle" || status === "prompt") && !stopWatchingRef.current) {
            requestLocation();
        }
    }, [status, requestLocation]);

    useEffect(
        () => () => {
            stopWatchingRef.current?.();
            stopWatchingRef.current = null;
        },
        [],
    );

    const value = useMemo(
        () => ({ status, position, queryPosition, messageKey, requestLocation }),
        [status, position, queryPosition, messageKey, requestLocation],
    );

    return <GeolocationContext.Provider value={value}>{children}</GeolocationContext.Provider>;
}
