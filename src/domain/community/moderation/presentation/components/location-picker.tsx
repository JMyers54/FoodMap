"use client";

import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { useGeolocation } from "@domain/location/gps/provider/geolocation-context";
import { MAP_CONFIG } from "@domain/location/map/config/map";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

import "maplibre-gl/dist/maplibre-gl.css";

const TILE_ORIGIN = "https://tiles.openfreemap.org";
const TILE_PROXY_PATH = "/api/tiles";

type LocationPickerProps = {
    lat: number;
    lng: number;
    onPick: (lat: number, lng: number) => void;
};

/** Mapa pequeño del panel: tocar el mapa o usar el GPS rellena las coordenadas. */
export function LocationPicker({ lat, lng, onPick }: LocationPickerProps) {
    const { m } = useI18n();
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const markerRef = useRef<MapLibreMarker | null>(null);
    const initialRef = useRef({ lat, lng });
    const onPickRef = useRef(onPick);
    const [failed, setFailed] = useState(false);
    const [locating, setLocating] = useState(false);
    const { position } = useGeolocation();

    onPickRef.current = onPick;

    useEffect(() => {
        let cancelled = false;
        let map: MapLibreMap | null = null;
        let marker: MapLibreMarker | null = null;

        void (async () => {
            try {
                const maplibregl = await import("maplibre-gl");
                if (cancelled || !containerRef.current) return;

                maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
                map = new maplibregl.Map({
                    container: containerRef.current,
                    style: MAP_CONFIG.styleUrl,
                    center: [initialRef.current.lng, initialRef.current.lat],
                    zoom: 16,
                    attributionControl: { compact: true },
                    transformRequest: (url) => ({
                        url: url.startsWith(`${TILE_ORIGIN}/`)
                            ? `${TILE_PROXY_PATH}${url.slice(TILE_ORIGIN.length)}`
                            : url,
                    }),
                });
                map.addControl(new maplibregl.NavigationControl(), "top-right");
                marker = new maplibregl.Marker({ color: "#b45309" })
                    .setLngLat([initialRef.current.lng, initialRef.current.lat])
                    .addTo(map);
                map.on("click", (event) => {
                    marker?.setLngLat(event.lngLat);
                    onPickRef.current(event.lngLat.lat, event.lngLat.lng);
                });

                mapRef.current = map;
                markerRef.current = marker;
            } catch {
                if (!cancelled) setFailed(true);
            }
        })();

        return () => {
            cancelled = true;
            marker?.remove();
            map?.remove();
            mapRef.current = null;
            markerRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        markerRef.current?.setLngLat([lng, lat]);
        mapRef.current?.easeTo({ center: [lng, lat], duration: 400 });
    }, [lat, lng]);

    const applyPosition = (nextLat: number, nextLng: number) => {
        markerRef.current?.setLngLat([nextLng, nextLat]);
        mapRef.current?.flyTo({ center: [nextLng, nextLat], zoom: 17, duration: 800 });
        onPickRef.current(nextLat, nextLng);
    };

    const useMyLocation = () => {
        // El provider ya mantiene el GPS activo en la app: se usa esa lectura primero.
        if (position) {
            applyPosition(position.lat, position.lng);
            return;
        }
        if (!navigator.geolocation) return;
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                applyPosition(coords.latitude, coords.longitude);
                setLocating(false);
            },
            () => setLocating(false),
            { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
        );
    };

    return (
        <div className="relative">
            <div
                ref={containerRef}
                className="h-64 w-full rounded-xl border border-[#b45309]/25 bg-[#f2dfbe]"
                role="application"
                aria-label={m.admin.locationEditor.mapHint}
            />
            <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="absolute left-3 top-3 z-10 rounded-full bg-white/95 px-3 py-2 text-xs font-semibold text-[#8a4409] shadow disabled:opacity-60"
            >
                {locating ? m.admin.picker.gettingLocation : m.admin.picker.useMyLocation}
            </button>
            {failed && (
                <p className="mt-2 text-xs text-[#b91c1c]">
                    {m.admin.picker.mapFallback}
                </p>
            )}
        </div>
    );
}
