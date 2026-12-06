"use client";

import type {
    GeoJSONSource,
    Map as MapLibreMap,
    Marker as MapLibreMarker,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useGeolocation, type GeoPosition } from "@domain/location/gps/provider/geolocation-context";
import { distanceMeters } from "@domain/location/gps/service/watch-user-position";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

import "maplibre-gl/dist/maplibre-gl.css";

import { MAP_CONFIG } from "../config/map";

export type MapRestaurant = {
    id: string;
    name: string;
    type: string;
    lat: number;
    lng: number;
    distanceM: number;
};

/** Pares [lat, lng], tal como vienen de `routes.route`. */
export type MapRoute = {
    geometry: [number, number][];
};

/** Línea guía que se dibuja al instante mientras OSRM calcula la ruta real. */
export type RoutePreview = {
    from: { lat: number; lng: number };
    to: { lat: number; lng: number };
};

/** Zona circular elegida para guardar sin conexión (F4-01). */
export type SelectionZone = {
    lat: number;
    lng: number;
    radiusM: number;
};

type MapLibreModule = typeof import("maplibre-gl");

const ROUTE_SOURCE_ID = "foodmap-route";
const ROUTE_LAYER_ID = "foodmap-route-line";
const PREVIEW_SOURCE_ID = "foodmap-route-preview";
const PREVIEW_LAYER_ID = "foodmap-route-preview-line";
const SELECTION_SOURCE_ID = "foodmap-selection";
const SELECTION_FILL_LAYER_ID = "foodmap-selection-fill";
const SELECTION_LINE_LAYER_ID = "foodmap-selection-line";
const TILE_ORIGIN = "https://tiles.openfreemap.org";
const TILE_PROXY_PATH = "/api/tiles";

const MARKER_COLORS: Record<string, string> = {
    restaurant: "#f59e0b",
    gourmet: "#34d399",
    fast_food: "#fb7185",
    mexican: "#f97316",
    pizza: "#ef4444",
    burger: "#d97706",
    barbecue: "#b45309",
    empanada: "#eab308",
    // Legado: cafés y bares comparten color con restaurantes.
    cafe: "#f59e0b",
    bar: "#f59e0b",
};

/** Al tocar un punto del mapa se abre el detalle del restaurante (lo asigna el componente). */
let openRestaurantHandler: (id: string) => void = () => {};

function popupText(restaurant: MapRestaurant) {
    return `${restaurant.name} · ${restaurant.distanceM} m`;
}

function markerElement(restaurant: MapRestaurant) {
    const element = document.createElement("button");
    element.type = "button";
    element.className =
        "h-4 w-4 rounded-full border-2 border-white shadow-md focus:outline-none focus:ring-2 focus:ring-white";
    element.style.backgroundColor = MARKER_COLORS[restaurant.type] ?? "#38bdf8";
    element.setAttribute("aria-label", popupText(restaurant));
    element.addEventListener("click", () => openRestaurantHandler(restaurant.id));
    return element;
}

/** Marcador del destino elegido: más grande y con anillo para diferenciarlo del resto. */
function destinationElement(label: string) {
    const element = document.createElement("button");
    element.type = "button";
    element.dataset.foodmapDestination = "true";
    element.className =
        "relative flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-white bg-[#b45309] shadow-[0_2px_10px_rgba(43,26,16,0.6)] ring-2 ring-[#b45309]/40 focus:outline-none focus:ring-4 focus:ring-white";
    const dot = document.createElement("span");
    dot.className = "h-2 w-2 rounded-full bg-[#fff7e8]";
    element.appendChild(dot);
    element.setAttribute("aria-label", label);
    return element;
}

function syncRestaurantMarkers(
    map: MapLibreMap,
    maplibregl: MapLibreModule,
    restaurants: MapRestaurant[],
    markers: Map<string, MapLibreMarker>,
) {
    const ids = new Set(restaurants.map((restaurant) => restaurant.id));

    for (const [id, marker] of markers) {
        if (!ids.has(id)) {
            marker.remove();
            markers.delete(id);
        }
    }

    for (const restaurant of restaurants) {
        const popup = new maplibregl.Popup({ offset: 12, closeButton: false }).setText(
            popupText(restaurant),
        );
        const existing = markers.get(restaurant.id);

        if (existing) {
            existing.setLngLat([restaurant.lng, restaurant.lat]).setPopup(popup);
            continue;
        }

        const marker = new maplibregl.Marker({ element: markerElement(restaurant) })
            .setLngLat([restaurant.lng, restaurant.lat])
            .setPopup(popup)
            .addTo(map);
        markers.set(restaurant.id, marker);
    }
}

/** Aplica el cambio ya si el mapa esta listo; si no, espera a que termine de cargar. */
function runWhenReady(map: MapLibreMap, fn: () => void) {
    if (map.isStyleLoaded()) {
        fn();
        return;
    }
    map.once("idle", fn);
}

function syncRoute(map: MapLibreMap, route: MapRoute | null) {
    const data = {
        type: "FeatureCollection" as const,
        features: route
            ? [
                  {
                      type: "Feature" as const,
                      properties: {},
                      geometry: {
                          type: "LineString" as const,
                          // OSRM devuelve [lng, lat]; en la app guardamos [lat, lng].
                          coordinates: route.geometry.map(
                              ([lat, lng]): [number, number] => [lng, lat],
                          ),
                      },
                  },
              ]
            : [],
    };

    const source = map.getSource(ROUTE_SOURCE_ID);
    if (!source) {
        map.addSource(ROUTE_SOURCE_ID, { type: "geojson", data });
        map.addLayer({
            id: ROUTE_LAYER_ID,
            type: "line",
            source: ROUTE_SOURCE_ID,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#b45309", "line-width": 4, "line-opacity": 0.9 },
        });
    } else {
        (source as GeoJSONSource).setData(data);
    }

    if (!route || route.geometry.length === 0) return;

    const lngs = route.geometry.map(([, lng]) => lng);
    const lats = route.geometry.map(([lat]) => lat);
    // La hoja de resultados tapa ~30 % del alto: dejamos ese margen abajo para que el
    // destino y el inicio de la ruta no queden escondidos tras ella.
    const bottomPadding = Math.round(Math.min(window.innerHeight * 0.38, 320));
    map.fitBounds(
        [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
        ],
        {
            padding: { top: 90, bottom: bottomPadding, left: 40, right: 40 },
            duration: 900,
            maxZoom: 16,
        },
    );
}

/** Polígono que representa un círculo en el mapa (F4-01). */
function circlePolygon(lng: number, lat: number, radiusM: number, points = 64): [number, number][] {
    const coords: [number, number][] = [];
    const earthRadius = 6378137;
    for (let i = 0; i < points; i++) {
        const angle = (i / points) * 2 * Math.PI;
        const dx = radiusM * Math.cos(angle);
        const dy = radiusM * Math.sin(angle);
        const dLat = (dy / earthRadius) * (180 / Math.PI);
        const dLng = (dx / (earthRadius * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI);
        coords.push([lng + dLng, lat + dLat]);
    }
    coords.push(coords[0]);
    return coords;
}

function syncSelectionZone(map: MapLibreMap, zone: SelectionZone | null) {
    const data = {
        type: "FeatureCollection" as const,
        features: zone
            ? [
                  {
                      type: "Feature" as const,
                      properties: {},
                      geometry: {
                          type: "Polygon" as const,
                          coordinates: [circlePolygon(zone.lng, zone.lat, zone.radiusM)],
                      },
                  },
              ]
            : [],
    };

    const source = map.getSource(SELECTION_SOURCE_ID);
    if (!source) {
        map.addSource(SELECTION_SOURCE_ID, { type: "geojson", data });
        map.addLayer({
            id: SELECTION_FILL_LAYER_ID,
            type: "fill",
            source: SELECTION_SOURCE_ID,
            paint: { "fill-color": "#2563eb", "fill-opacity": 0.12 },
        });
        map.addLayer({
            id: SELECTION_LINE_LAYER_ID,
            type: "line",
            source: SELECTION_SOURCE_ID,
            paint: { "line-color": "#1d4ed8", "line-width": 2, "line-dasharray": [2, 2] },
        });
    } else {
        (source as GeoJSONSource).setData(data);
    }
}

/** Una línea recta y discontinua: feedback inmediato, sin fingir la geometría de OSRM. */
function syncRoutePreview(map: MapLibreMap, preview: RoutePreview | null) {
    const data = {
        type: "FeatureCollection" as const,
        features: preview
            ? [
                  {
                      type: "Feature" as const,
                      properties: {},
                      geometry: {
                          type: "LineString" as const,
                          coordinates: [
                              [preview.from.lng, preview.from.lat],
                              [preview.to.lng, preview.to.lat],
                          ] as [number, number][],
                      },
                  },
              ]
            : [],
    };

    const source = map.getSource(PREVIEW_SOURCE_ID);
    if (!source) {
        map.addSource(PREVIEW_SOURCE_ID, { type: "geojson", data });
        map.addLayer({
            id: PREVIEW_LAYER_ID,
            type: "line",
            source: PREVIEW_SOURCE_ID,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": "#b45309",
                "line-width": 3,
                "line-opacity": 0.7,
                "line-dasharray": [1.5, 1.5],
            },
        });
    } else {
        (source as GeoJSONSource).setData(data);
    }
}

export function MapView({
    restaurants,
    route = null,
    routePreview = null,
    focus = null,
    destination = null,
    selectionZone = null,
    selecting = false,
    onSelectPoint,
}: {
    restaurants: MapRestaurant[];
    route?: MapRoute | null;
    /** Línea guía mientras se calcula la ruta; se sustituye por la geometría real. */
    routePreview?: RoutePreview | null;
    /** Lugar elegido en la búsqueda por nombre; mientras esté activo, el mapa no sigue al GPS. */
    focus?: { lat: number; lng: number } | null;
    /** Destino de la ruta: marcador propio, distinto de los puntos de los restaurantes. */
    destination?: { lat: number; lng: number; name: string } | null;
    /** Círculo dibujado sobre el mapa al elegir la zona offline. */
    selectionZone?: SelectionZone | null;
    /** Mientras se elige zona, un toque al mapa coloca el centro. */
    selecting?: boolean;
    onSelectPoint?: (lat: number, lng: number) => void;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const maplibreRef = useRef<MapLibreModule | null>(null);
    const positionRef = useRef<GeoPosition | null>(null);
    const markerRef = useRef<MapLibreMarker | null>(null);
    const destinationMarkerRef = useRef<MapLibreMarker | null>(null);
    const restaurantMarkersRef = useRef<Map<string, MapLibreMarker>>(new Map());
    const restaurantsRef = useRef<MapRestaurant[]>(restaurants);
    const routeRef = useRef<MapRoute | null>(route);
    const previewRef = useRef<RoutePreview | null>(routePreview);
    const lastPanCenterRef = useRef<GeoPosition | null>(null);
    const focusRef = useRef(focus);
    focusRef.current = focus;
    const selectionRef = useRef(selectionZone);
    selectionRef.current = selectionZone;
    const selectingRef = useRef(selecting);
    selectingRef.current = selecting;
    const onSelectPointRef = useRef(onSelectPoint);
    onSelectPointRef.current = onSelectPoint;
    const [mapError, setMapError] = useState(false);
    const [retryKey, setRetryKey] = useState(0);
    const { position } = useGeolocation();
    const { m } = useI18n();
    const router = useRouter();

    useEffect(() => {
        openRestaurantHandler = (id: string) => {
            // Mientras se elige la zona offline, tocar el mapa no debe abrir restaurantes.
            if (!selectingRef.current) router.push("/restaurant/" + id);
        };
        return () => {
            openRestaurantHandler = () => {};
        };
    }, [router]);

    useEffect(() => {
        let cancelled = false;
        const restaurantMarkers = restaurantMarkersRef.current;
        setMapError(false);

        void (async () => {
            const maplibregl = await import("maplibre-gl");

            if (cancelled || !containerRef.current) return;

            maplibreRef.current = maplibregl;
            maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

            const instance = new maplibregl.Map({
                container: containerRef.current,
                style: MAP_CONFIG.styleUrl,
                center: MAP_CONFIG.center,
                zoom: MAP_CONFIG.zoom,
                minZoom: MAP_CONFIG.minZoom,
                maxZoom: MAP_CONFIG.maxZoom,
                attributionControl: { compact: true },
                // Todo el tráfico de mapa pasa por nuestro dominio: ni estilo, ni tiles,
                // ni sprites ni glyphs exponen tiles.openfreemap.org al navegador.
                transformRequest: (url) => ({
                    url: url.startsWith(`${TILE_ORIGIN}/`)
                        ? `${TILE_PROXY_PATH}${url.slice(TILE_ORIGIN.length)}`
                        : url,
                }),
            });

            instance.addControl(new maplibregl.NavigationControl(), "top-right");
            instance.on("error", (event) => {
                const message = event.error?.message ?? "";
                // Un fallo de red al traer el estilo o los tiles deja el mapa en blanco.
                if (/Failed to fetch|AJAXError|NetworkError/i.test(message)) {
                    setMapError(true);
                }
            });
            instance.once("load", () => {
                // El estilo de OpenFreeMap dibuja sus propios POI (tiendas, colegios, etc.).
                // Los ocultamos para que el mapa solo muestre nuestros marcadores de restaurantes.
                for (const layer of instance.getStyle().layers ?? []) {
                    if ("source-layer" in layer && layer["source-layer"] === "poi") {
                        instance.setLayoutProperty(layer.id, "visibility", "none");
                    }
                }

                syncRestaurantMarkers(
                    instance,
                    maplibregl,
                    restaurantsRef.current,
                    restaurantMarkers,
                );
                syncRoute(instance, routeRef.current);
                syncRoutePreview(instance, previewRef.current);
                syncSelectionZone(instance, selectionRef.current);
            });

            instance.on("click", (event) => {
                if (!selectingRef.current) return;
                onSelectPointRef.current?.(event.lngLat.lat, event.lngLat.lng);
            });

            mapRef.current = instance;

            const initial = focusRef.current ?? positionRef.current;
            if (initial) {
                instance.easeTo({
                    center: [initial.lng, initial.lat],
                    zoom: 15,
                    duration: 0,
                });
                markerRef.current = new maplibregl.Marker()
                    .setLngLat([initial.lng, initial.lat])
                    .addTo(instance);
            }
        })();

        return () => {
            cancelled = true;
            markerRef.current?.remove();
            markerRef.current = null;
            for (const marker of restaurantMarkers.values()) {
                marker.remove();
            }
            restaurantMarkers.clear();
            destinationMarkerRef.current = null;
            mapRef.current?.remove();
            mapRef.current = null;
            maplibreRef.current = null;
        };
    }, [retryKey]);

    useEffect(() => {
        restaurantsRef.current = restaurants;
        const map = mapRef.current;
        const maplibregl = maplibreRef.current;
        // Los marcadores son elementos DOM: no hace falta esperar a que el estilo termine de cargar.
        if (!map || !maplibregl) return;

        syncRestaurantMarkers(map, maplibregl, restaurants, restaurantMarkersRef.current);
    }, [restaurants]);

    useEffect(() => {
        routeRef.current = route;
        const map = mapRef.current;
        if (!map) return;

        runWhenReady(map, () => syncRoute(map, routeRef.current));
    }, [route]);

    useEffect(() => {
        previewRef.current = routePreview;
        const map = mapRef.current;
        if (!map) return;

        runWhenReady(map, () => syncRoutePreview(map, previewRef.current));
    }, [routePreview]);

    useEffect(() => {
        const map = mapRef.current;
        const maplibregl = maplibreRef.current;
        if (!map || !maplibregl) return;

        if (!destination) {
            destinationMarkerRef.current?.remove();
            destinationMarkerRef.current = null;
            return;
        }

        const label = `${m.map.destination}: ${destination.name}`;
        const popup = new maplibregl.Popup({ offset: 18, closeButton: false }).setText(label);
        const marker = destinationMarkerRef.current;

        if (marker) {
            marker.setLngLat([destination.lng, destination.lat]).setPopup(popup);
            marker.getElement().setAttribute("aria-label", label);
        } else {
            destinationMarkerRef.current = new maplibregl.Marker({
                element: destinationElement(label),
            })
                .setLngLat([destination.lng, destination.lat])
                .setPopup(popup)
                .addTo(map);
        }
    }, [destination, m.map.destination]);

    useEffect(() => {
        positionRef.current = position;
        const map = mapRef.current;
        if (!position || !map) return;

        if (markerRef.current) {
            markerRef.current.setLngLat([position.lng, position.lat]);
        } else {
            void (async () => {
                const maplibregl = maplibreRef.current ?? (await import("maplibre-gl"));
                if (mapRef.current !== map || markerRef.current) return;
                markerRef.current = new maplibregl.Marker()
                    .setLngLat([position.lng, position.lat])
                    .addTo(map);
            })();
        }

        // Con la ruta visible, una búsqueda activa o eligiendo zona no seguimos al usuario.
        if (routeRef.current || focusRef.current || selectingRef.current) return;
        // Recentrar con cada fix de GPS deja el mapa siempre animándose. Solo nos
        // movemos cuando el usuario se alejó de verdad del centro actual.
        const last = lastPanCenterRef.current;
        if (last && distanceMeters(last, position) < 30) return;
        lastPanCenterRef.current = position;
        map.easeTo({ center: [position.lng, position.lat], duration: 300 });
    }, [position]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map || !focus) return;
        map.flyTo({ center: [focus.lng, focus.lat], zoom: 15.5, duration: 900 });
    }, [focus]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;
        runWhenReady(map, () => syncSelectionZone(map, selectionRef.current));
    }, [selectionZone]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;
        map.getCanvas().style.cursor = selecting ? "crosshair" : "";
        return () => {
            map.getCanvas().style.cursor = "";
        };
    }, [selecting]);

    return (
        <div className="relative h-full w-full">
            <div ref={containerRef} className="h-full w-full" />
            {mapError ? (
                <div
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#fbf1df]/95 p-6 text-center"
                    role="alert"
                >
                    <p className="max-w-xs text-sm text-[#3b2a1c]/80">{m.map.loadError}</p>
                    <button
                        type="button"
                        className="rounded-full bg-[#b45309] px-5 py-2 text-sm font-semibold text-[#fff7e8] shadow-sm hover:bg-[#92400e] focus:outline-none focus:ring-2 focus:ring-[#d97706]"
                        onClick={() => setRetryKey((key) => key + 1)}
                    >
                        {m.map.retry}
                    </button>
                </div>
            ) : null}
            {/* F4-09: atribución fija, visible incluso sin red. */}
            <p className="pointer-events-none absolute bottom-2 left-2 z-10 rounded bg-[#fbf1df]/85 px-2 py-1 text-[10px] text-[#3b2a1c]/80">
                © OpenStreetMap contributors · OpenFreeMap
            </p>
        </div>
    );
}
