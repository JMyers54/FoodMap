"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { useAuth } from "@/shared/auth/provider";
import { OFFLINE_CACHE } from "@/shared/offline/cache";
import {
    deleteZone,
    getProgress,
    listZones,
    saveProgress,
    saveZone,
    storeRestaurants,
    zoneIdOf,
    zoneRestaurants,
    type DownloadProgress,
    type OfflineRestaurant,
    type OfflineZone,
} from "@/shared/offline/db";
import { prefetchZoneTiles } from "@/shared/offline/tiles";
import {
    downloadBlockedReason,
    loadPreferences,
    savePreferences,
    type OfflinePreferences,
} from "@/shared/offline/preferences";
import { LanguageSwitcher } from "@/shared/i18n/presentation/language-switcher";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@/shared/i18n/model/locale";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { trpc } from "@/app/trpc";

import { useGeolocation } from "@domain/location/gps/provider/geolocation-context";
import { MapView } from "@domain/location/map/render/map-view";
import { ROUTE_MODES, type RouteMode } from "@domain/navigation/routes/schema";

import { categoryOf, FOOD_CATEGORIES, type FoodCategory } from "@/shared/food-categories";

// eventos: cargados desde la API (tabla public.evento)
import { RestaurantCard } from "../components/restaurant-card";

type NearbyRestaurant = {
    id: string;
    name: string;
    type: string;
    cuisines: string[];
    lat: number;
    lng: number;
    distanceM: number;
};

type RestaurantType = FoodCategory;

type DrawerOption =
    | "account"
    | "add"
    | "my"
    | "favorites"
    | "ranking"
    | "events"
    | "settings"
    | "offline"
    | null;

const FIELD_CLASS =
    "mt-1 w-full rounded-xl border border-[#b45309]/30 bg-[#fbf1df]/80 px-3 py-2 text-sm text-[#2b1a10] outline-none focus:ring-2 focus:ring-[#b45309]/50";

/** F4-08: las zonas sin uso durante un mes se descartan automáticamente. */
const OFFLINE_ZONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** ~100 m: evita pedir una ruta nueva con cada fix del GPS (la clave de la query cambia). */
const routeGrid = (value: number) => Math.round(value * 1_000) / 1_000;

const FILTER_TYPES: { value: RestaurantType; key: RestaurantType }[] = FOOD_CATEGORIES.map(
    (value) => ({ value, key: value }),
);

function SearchIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-5 w-5 shrink-0 text-[#3b2a1c]/65"
            aria-hidden="true"
        >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.6-3.6" />
        </svg>
    );
}

function OptionsIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-5 w-5 shrink-0 text-[#3b2a1c]/80"
            aria-hidden="true"
        >
            <path strokeLinecap="round" d="M4 7h10m4 0h2M4 17h2m4 0h10" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="8" cy="17" r="2" />
        </svg>
    );
}

function CloseIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-5 w-5 shrink-0"
            aria-hidden="true"
        >
            <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
        </svg>
    );
}

function DrawerItem({
    label,
    onClick,
    soon,
}: {
    label: string;
    onClick: () => void;
    soon?: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/10 bg-[#fbf1df]/35 px-4 py-4 text-left text-sm font-medium text-black/75 shadow-sm transition-colors hover:bg-[#f6e7cc] focus:outline-none focus:ring-2 focus:ring-black/30"
        >
            <span>{label}</span>
            {soon && (
                <span className="rounded-full border border-black/20 px-2 py-0.5 text-[10px] text-black/55">
                    {soon}
                </span>
            )}
        </button>
    );
}

function chipClass(active: boolean) {
    return `shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        active
            ? "border-[#b45309] bg-[#b45309] text-[#fff7e8]"
            : "border-[#b45309]/35 bg-transparent text-[#3b2a1c]/80"
    }`;
}

function asRestaurantType(kind: string): RestaurantType {
    return categoryOf({ type: kind });
}

/** F2-06: espera a que el usuario deje de escribir antes de consultar Nominatim. */
function useDebounced<T>(value: T, delayMs: number) {
    const [debounced, setDebounced] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delayMs);
        return () => clearTimeout(timer);
    }, [value, delayMs]);

    return debounced;
}

export function HomeScreen() {
    const { status, position, queryPosition, messageKey, requestLocation } = useGeolocation();
    const { locale, setLocale, m } = useI18n();
    const { user, signOut } = useAuth();

    const eventsLabel = locale.startsWith("en") ? "Events" : "Eventos";
    const settingsLabel = locale.startsWith("en")
        ? "Settings"
        : locale.startsWith("pt")
          ? "Configurações"
          : "Ajustes";
    const myRestaurantsQuery = trpc.restaurants.myList.useQuery(undefined, { enabled: !!user });
    const hasMyRestaurant = (myRestaurantsQuery.data?.length ?? 0) > 0;

    const [types, setTypes] = useState<RestaurantType[]>([]);
    const [cuisines, setCuisines] = useState<string[]>([]);
    const [mode, setMode] = useState<RouteMode>("walk");
    const [routeTarget, setRouteTarget] = useState<NearbyRestaurant | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [optionsOpen, setOptionsOpen] = useState(false);
    const [selectedOption, setSelectedOption] = useState<DrawerOption>(null);
    const [newRestaurant, setNewRestaurant] = useState({
        name: "",
        type: "restaurant" as RestaurantType,
        address: "",
        phone: "",
        website: "",
    });
    const [addMessage, setAddMessage] = useState<string | null>(null);
    const [optimisticFavoriteIds, setOptimisticFavoriteIds] = useState<Set<string>>(new Set());
    const [favoriteError, setFavoriteError] = useState(false);
    const [online, setOnline] = useState(() =>
        typeof navigator === "undefined" ? true : navigator.onLine,
    );
    const [offlineMessage, setOfflineMessage] = useState<string | null>(null);
    const [selectionZone, setSelectionZone] = useState<{
        lat: number;
        lng: number;
        radiusM: number;
    } | null>(null);
    const [selectingZone, setSelectingZone] = useState(false);
    const [savedZone, setSavedZone] = useState<OfflineZone | null>(null);
    const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
    const [downloading, setDownloading] = useState(false);
    const [tileProgress, setTileProgress] = useState<{
        done: number;
        total: number;
    } | null>(null);
    const [preferences, setPreferences] = useState<OfflinePreferences>(() =>
        loadPreferences(),
    );
    const [zones, setZones] = useState<OfflineZone[]>([]);
    const [storageMb, setStorageMb] = useState<number | null>(null);
    const [offlineRestaurants, setOfflineRestaurants] = useState<OfflineRestaurant[]>([]);
    const [searchText, setSearchText] = useState("");
    const [rankingType, setRankingType] = useState<RestaurantType | null>(null);
    const [searchFocus, setSearchFocus] = useState<{
        id: string;
        lat: number;
        lng: number;
        name: string;
    } | null>(null);
    const topRef = useRef<HTMLDivElement>(null);
    const optionsRef = useRef<HTMLElement>(null);
    const optionsTriggerRef = useRef<HTMLButtonElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Al tocar el buscador se abren los filtros y el campo de nombre ya queda listo para escribir.
    useEffect(() => {
        if (filtersOpen) searchInputRef.current?.focus();
    }, [filtersOpen]);

    useEffect(() => {
        const goOnline = () => setOnline(true);
        const goOffline = () => setOnline(false);
        window.addEventListener("online", goOnline);
        window.addEventListener("offline", goOffline);
        return () => {
            window.removeEventListener("online", goOnline);
            window.removeEventListener("offline", goOffline);
        };
    }, []);

    // F4-08: zonas vigentes, tamaño aproximado y expiración por TTL.
    const loadOfflineState = useCallback(async (): Promise<OfflineZone[]> => {
        let fresh: OfflineZone[] = [];
        try {
            const all = await listZones();
            const expired = all.filter((zone) => Date.now() - zone.updatedAt > OFFLINE_ZONE_TTL_MS);
            await Promise.all(expired.map((zone) => deleteZone(zone.id)));
            fresh = all.filter((zone) => !expired.some((item) => item.id === zone.id));
            setZones(fresh);
        } catch {
            setZones([]);
        }
        try {
            const estimate = await navigator.storage?.estimate?.();
            setStorageMb(estimate?.usage ? Math.round(estimate.usage / 1024 / 1024) : 0);
        } catch {
            setStorageMb(null);
        }
        return fresh;
    }, []);

    // F4-03/F4-02: recuperar la última zona y su descarga al volver a abrir la app.
    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const fresh = await loadOfflineState();
                const zone = fresh[0];
                if (!active || !zone) return;
                setSavedZone(zone);
                setSelectionZone({ lat: zone.lat, lng: zone.lng, radiusM: zone.radiusM });
                setDownloadProgress(await getProgress(zone.id));
                setOfflineRestaurants(await zoneRestaurants(zone.id));
            } catch {
                // Sin IndexedDB (modo privado) la app sigue funcionando con red.
            }
        })();
        return () => {
            active = false;
        };
    }, [loadOfflineState]);

    useEffect(() => {
        if (!filtersOpen && !optionsOpen) return;

        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (
                !topRef.current?.contains(target) &&
                !optionsRef.current?.contains(target)
            ) {
                setFiltersOpen(false);
                if (optionsOpen) {
                    setOptionsOpen(false);
                    optionsTriggerRef.current?.focus();
                }
            }
        };

        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [filtersOpen, optionsOpen]);

    // El panel de opciones se comporta como un diálogo: el foco nunca sale de él.
    useEffect(() => {
        if (!optionsOpen) return;

        const panel = optionsRef.current;
        if (!panel) return;

        const focusables = () =>
            Array.from(
                panel.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
                ),
            );

        focusables()[0]?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOptionsOpen(false);
                optionsTriggerRef.current?.focus();
                return;
            }
            if (event.key !== "Tab") return;

            const items = focusables();
            if (items.length === 0) return;

            const firstItem = items[0];
            const lastItem = items[items.length - 1];
            const active = document.activeElement;

            if (event.shiftKey && active === firstItem) {
                event.preventDefault();
                lastItem.focus();
            } else if (!event.shiftKey && active === lastItem) {
                event.preventDefault();
                firstItem.focus();
            } else if (!active || !panel.contains(active)) {
                event.preventDefault();
                firstItem.focus();
            }
        };

        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [optionsOpen]);

    // Al elegir un lugar buscado, la lista y el mapa se centran ahí; si no, siguen al GPS.
    const queryPoint = searchFocus ?? queryPosition;
    // Radio fijo de 300 m (~2 cuadras), también al buscar por nombre.
    const radiusM = 300;
    const canQuery = queryPoint !== null;

    // Una sola consulta a la BD: los filtros se aplican sobre los 50 resultados,
    // así cambiar un filtro no provoca otro viaje tRPC.
    const nearby = trpc.restaurants.nearby.useQuery(
        {
            lat: queryPoint?.lat ?? 0,
            lng: queryPoint?.lng ?? 0,
            radiusM,
            limit: 30,
        },
        { enabled: canQuery, staleTime: 60_000, refetchOnWindowFocus: false },
    );

    const utils = trpc.useUtils();
    // Los favoritos se cargan con la sesión para que el corazón de cada tarjeta refleje el estado.
    const favorites = trpc.favorites.list.useQuery(undefined, { enabled: !!user, retry: 1 });
    const addFavorite = trpc.favorites.add.useMutation({
        onSuccess: () => void utils.favorites.list.invalidate(),
    });
    const removeFavorite = trpc.favorites.remove.useMutation({
        onSuccess: () => void utils.favorites.list.invalidate(),
    });
    const createRestaurant = trpc.restaurants.create.useMutation({
        onSuccess: () => {
            setAddMessage("submitted");
            setNewRestaurant({
                name: "",
                type: "restaurant",
                address: "",
                phone: "",
                website: "",
            });
            void utils.restaurants.nearby.invalidate();
        },
        onError: (error) => {
            if (error.data?.code === "CONFLICT") {
                setAddMessage("duplicate");
            } else if (error.message) {
                setAddMessage(`custom:${error.message}`);
            } else {
                setAddMessage("error");
            }
        },
    });

    const rankingQuery = trpc.restaurants.ranking.useQuery(
        {
            limit: 20,
            ...(rankingType ? { type: rankingType } : {}),
        },
        { enabled: selectedOption === "ranking", staleTime: 5 * 60_000, refetchOnWindowFocus: false },
    );

    const debouncedQuery = useDebounced(searchText.trim(), 400);
    const placeSearch = trpc.search.places.useQuery(
        {
            q: debouncedQuery,
            lat: queryPosition?.lat,
            lng: queryPosition?.lng,
            locale,
            limit: 5,
        },
        { enabled: online && filtersOpen && debouncedQuery.length >= 3, retry: 1 },
    );

    // Sin red se muestran los restaurantes guardados en IndexedDB para la zona activa.
    const sourceRestaurants = useMemo(
        () => (online ? (nearby.data ?? []) : offlineRestaurants),
        [online, nearby.data, offlineRestaurants],
    );

    const availableCuisines = useMemo(
        () =>
            Array.from(
                new Set(
                    sourceRestaurants.flatMap((restaurant) =>
                        restaurant.cuisines.filter(Boolean),
                    ),
                ),
            )
                .sort((a, b) => a.localeCompare(b))
                .slice(0, 10),
        [sourceRestaurants],
    );

    const visibleRestaurants = useMemo(() => {
        const text = searchText.trim().toLocaleLowerCase(locale);
        const filtered = sourceRestaurants.filter(
            (restaurant) =>
                (types.length === 0 || types.includes(categoryOf(restaurant))) &&
                (cuisines.length === 0 ||
                    cuisines.some((cuisine) => restaurant.cuisines.includes(cuisine))) &&
                (text.length < 2 || restaurant.name.toLocaleLowerCase(locale).includes(text)),
        );
        return filtered.slice(0, 10);
    }, [sourceRestaurants, types, cuisines, searchText, locale]);

    const positionLat = queryPosition?.lat ?? 0;
    const positionLng = queryPosition?.lng ?? 0;

    // Origen estable (~100 m): el ruido del GPS dentro de la celda no reinicia la precarga.
    const routeLat = positionLat ? routeGrid(positionLat) : 0;
    const routeLng = positionLng ? routeGrid(positionLng) : 0;
    const routeFrom = useMemo(
        () => ({ lat: routeLat, lng: routeLng }),
        [routeLat, routeLng],
    );

    const route = trpc.routes.route.useQuery(
        {
            from: routeFrom,
            to: {
                lat: routeTarget?.lat ?? 0,
                lng: routeTarget?.lng ?? 0,
            },
            mode,
        },
        {
            enabled: queryPosition !== null && routeTarget !== null,
            retry: 1,
            staleTime: 10 * 60_000,
        },
    );

    // La línea guía aparece en el mismo frame del toque; la geometría real la sustituye.
    const routePreview = useMemo(
        () =>
            routeTarget && !route.data && (positionLat !== 0 || positionLng !== 0)
                ? {
                      from: { lat: positionLat, lng: positionLng },
                      to: { lat: routeTarget.lat, lng: routeTarget.lng },
                  }
                : null,
        [routeTarget, route.data, positionLat, positionLng],
    );

    // Precargamos las primeras tarjetas en segundo plano: el primer "Cómo llegar" suele
    // encontrar la ruta ya en caché, así que no espera a OSRM ni al túnel.
    const routeTargetRef = useRef(routeTarget);
    routeTargetRef.current = routeTarget;
    const hasPositionRef = useRef(false);
    hasPositionRef.current = queryPosition !== null;
    const routeFromRef = useRef(routeFrom);
    routeFromRef.current = routeFrom;
    const prefetchedRef = useRef<string | null>(null);
    useEffect(() => {
        if (!hasPositionRef.current || routeTargetRef.current || visibleRestaurants.length === 0) return;
        const candidates = visibleRestaurants.slice(0, 3);
        const key = `${mode}:${routeLat},${routeLng}:${candidates
            .map((restaurant) => restaurant.id)
            .join(",")}`;
        if (prefetchedRef.current === key) return;
        prefetchedRef.current = key;

        const timers = candidates.map((restaurant, index) =>
            setTimeout(() => {
                void utils.routes.route
                    .prefetch({
                        from: routeFromRef.current,
                        to: { lat: restaurant.lat, lng: restaurant.lng },
                        mode,
                    })
                    .catch(() => undefined);
            }, 800 + index * 350),
        );
        return () => timers.forEach(clearTimeout);
    }, [utils, routeLat, routeLng, visibleRestaurants, mode]);

    // El destino de la ruta manda; si no hay ruta, resaltamos el lugar elegido en la búsqueda.
    const destination = useMemo(
        () =>
            routeTarget
                ? { lat: routeTarget.lat, lng: routeTarget.lng, name: routeTarget.name }
                : searchFocus
                  ? { lat: searchFocus.lat, lng: searchFocus.lng, name: searchFocus.name }
                  : null,
        [routeTarget, searchFocus],
    );

    const hasFilters = types.length > 0 || cuisines.length > 0;
    function toggle<T extends string>(value: T, list: T[], set: (next: T[]) => void) {
        set(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
    }
    const clearFilters = () => {
        setTypes([]);
        setCuisines([]);
    };
    const selectPlace = (place: {
        id: string;
        lat: number;
        lng: number;
        name: string;
        kind: string;
    }) => {
        setSearchFocus({ id: place.id, lat: place.lat, lng: place.lng, name: place.name });
        setSearchText(place.name);
        // Al elegir un resultado se traza la ruta desde nuestra ubicación sin otro toque.
        setRouteTarget({
            id: place.id,
            name: place.name,
            type: asRestaurantType(place.kind),
            cuisines: [],
            lat: place.lat,
            lng: place.lng,
            distanceM: 0,
        });
        setFiltersOpen(false);
    };
    const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
    const eventsQuery = trpc.events.list.useQuery(undefined, { staleTime: 60_000 });
    const eventParticipants = trpc.events.participants.useQuery(
        { eventId: selectedEventId ?? "" },
        { enabled: !!selectedEventId },
    );
    const myRestaurantsForEvents = trpc.restaurants.myList.useQuery(undefined, { enabled: !!user && selectedOption === "events" });
    const [eventRestaurantId, setEventRestaurantId] = useState<string>("");
    const eventForRestaurant = trpc.events.forRestaurant.useQuery(
        { restauranteId: eventRestaurantId },
        { enabled: !!eventRestaurantId && selectedOption === "events" },
    );
    const joinEvent = trpc.events.join.useMutation({
        onSuccess: () => { void utils.events.forRestaurant.invalidate({ restauranteId: eventRestaurantId }); void utils.events.participants.invalidate({ eventId: selectedEventId ?? "" }); void utils.events.list.invalidate(); },
    });
    const leaveEvent = trpc.events.leave.useMutation({
        onSuccess: () => { void utils.events.forRestaurant.invalidate({ restauranteId: eventRestaurantId }); void utils.events.participants.invalidate({ eventId: selectedEventId ?? "" }); void utils.events.list.invalidate(); },
    });
    const selectedEvent = (eventsQuery.data ?? []).find((event) => event.id === selectedEventId) ?? null;
    const clearSearch = () => {
        setSearchFocus(null);
        setSearchText("");
        setRouteTarget(null);
    };
    const handleHowToGetThere = useCallback(
        (restaurant: NearbyRestaurant) =>
            setRouteTarget((current) => (current?.id === restaurant.id ? null : restaurant)),
        [],
    );
    const geoUri = routeTarget
        ? `geo:${routeTarget.lat},${routeTarget.lng}?q=${routeTarget.lat},${routeTarget.lng}(${encodeURIComponent(routeTarget.name)})`
        : "";

    const favoriteIds = useMemo(() => {
        const ids = new Set(favorites.data?.map((favorite) => favorite.id) ?? []);
        for (const id of optimisticFavoriteIds) ids.add(id);
        return ids;
    }, [favorites.data, optimisticFavoriteIds]);

    const revertFavorite = useCallback((restauranteId: string, wasFavorite: boolean) => {
        setOptimisticFavoriteIds((current) => {
            const next = new Set(current);
            if (wasFavorite) next.add(restauranteId);
            else next.delete(restauranteId);
            return next;
        });
    }, []);

    const { mutate: addFavoriteMutate } = addFavorite;
    const { mutate: removeFavoriteMutate } = removeFavorite;
    const toggleFavorite = useCallback(
        (restaurant: NearbyRestaurant) => {
            if (!user) {
                setFavoriteError(true);
                return;
            }
            const wasFavorite = favoriteIds.has(restaurant.id);
            setFavoriteError(false);
            setOptimisticFavoriteIds((current) => {
                const next = new Set(current);
                if (wasFavorite) next.delete(restaurant.id);
                else next.add(restaurant.id);
                return next;
            });

            const input = { restauranteId: restaurant.id };
            const onError = () => {
                revertFavorite(restaurant.id, wasFavorite);
                setFavoriteError(true);
            };
            if (wasFavorite) removeFavoriteMutate(input, { onError });
            else addFavoriteMutate(input, { onError });
        },
        [user, favoriteIds, addFavoriteMutate, removeFavoriteMutate, revertFavorite],
    );

    const openFavorite = (favorite: {
        id: string;
        nombre: string;
        tipo: string;
        lat: number;
        lng: number;
    }) => {
        setSearchFocus({
            id: favorite.id,
            lat: favorite.lat,
            lng: favorite.lng,
            name: favorite.nombre,
        });
        setSearchText(favorite.nombre);
        setRouteTarget({
            id: favorite.id,
            name: favorite.nombre,
            type: asRestaurantType(favorite.tipo),
            cuisines: [],
            lat: favorite.lat,
            lng: favorite.lng,
            distanceM: 0,
        });
        setFiltersOpen(false);
        setOptionsOpen(false);
        optionsTriggerRef.current?.focus();
    };

    const submitRestaurant = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!queryPoint) return;
        setAddMessage(null);
        createRestaurant.mutate({
            nombre: newRestaurant.name.trim(),
            tipo: newRestaurant.type,
            lat: queryPoint.lat,
            lng: queryPoint.lng,
            direccion: newRestaurant.address.trim() || undefined,
            telefono: newRestaurant.phone.trim() || undefined,
            web: newRestaurant.website.trim() || undefined,
        });
    };

    // F4-02: descarga por lotes, reanudable, con progreso guardado en IndexedDB.
    const downloadZone = async () => {
        const point = selectionZone ?? (queryPoint ? { ...queryPoint, radiusM: 500 } : null);
        if (!point || downloading) return;

        const blocked = await downloadBlockedReason(preferences);
        if (blocked) {
            setOfflineMessage(blocked);
            return;
        }

        const id = zoneIdOf(point);
        const batchSize = 50;
        const maxRestaurants = 500;
        let done = 0;
        setDownloading(true);
        setOfflineMessage(null);

        try {
            const previous = await getProgress(id);
            if (previous?.status === "done" && !selectionZone) {
                // Ya descargada; mostrar estado actual
                const existing = await zoneRestaurants(id);
                setOfflineRestaurants(existing);
                setSavedZone({ ...point, id, updatedAt: previous.updatedAt });
                setDownloadProgress(previous);
                setOfflineMessage("alreadyDownloaded");
                setDownloading(false);
                return;
            }
            const resuming = previous?.status === "paused" || previous?.status === "error";
            const existing = resuming ? await zoneRestaurants(id) : [];
            const seen = new Set(existing.map((restaurant) => restaurant.id));
            let collected = existing;
            done = resuming ? previous.done : 0;

            await saveZone({ ...point, id, updatedAt: Date.now() });

            while (done < maxRestaurants) {
                if (typeof navigator !== "undefined" && !navigator.onLine) {
                    throw new Error("offline");
                }
                const batch = await utils.restaurants.nearby.fetch({
                    ...point,
                    limit: batchSize,
                    offset: done,
                });
                const fresh = batch.filter((restaurant) => !seen.has(restaurant.id));
                for (const restaurant of fresh) seen.add(restaurant.id);
                await storeRestaurants(
                    id,
                    fresh.map((restaurant) => ({
                        ...restaurant,
                        cuisines: restaurant.cuisines ?? [],
                    })),
                );
                collected = [...collected, ...fresh];
                done += batch.length;

                const finished = batch.length < batchSize || done >= maxRestaurants;
                const progress: DownloadProgress = {
                    zoneId: id,
                    done,
                    total: finished ? done : null,
                    status: finished ? "done" : "downloading",
                    updatedAt: Date.now(),
                };
                await saveProgress(progress);
                setDownloadProgress(progress);
                if (finished) break;
            }

            const zone = { ...point, id, updatedAt: Date.now() };
            await saveZone(zone);
            setSavedZone(zone);
            setOfflineRestaurants(collected);
            if (typeof caches !== "undefined") {
                const cache = await caches.open(OFFLINE_CACHE);
                await Promise.all([cache.add("/"), cache.add("/sw.js")]);
            }
            // F4-05: las teselas de la zona se piden por el proxy y el SW las guarda.
            try {
                await prefetchZoneTiles(point, (tilesDone, tilesTotal) => {
                    setTileProgress({ done: tilesDone, total: tilesTotal });
                });
            } catch {
                // Si falla el estilo, el mapa sigue funcionando con lo que ya haya en caché.
            } finally {
                setTileProgress(null);
            }
            void loadOfflineState();
            setOfflineMessage("saved");
        } catch {
            const progress: DownloadProgress = {
                zoneId: id,
                done,
                total: null,
                status: "paused",
                updatedAt: Date.now(),
            };
            await saveProgress(progress).catch(() => undefined);
            setDownloadProgress(progress);
            setOfflineMessage(navigator.onLine ? "error" : "paused");
        } finally {
            setDownloading(false);
        }
    };

    const removeZone = async (zone: OfflineZone) => {
        try {
            await deleteZone(zone.id);
            if (savedZone?.id === zone.id) {
                setSavedZone(null);
                setSelectionZone(null);
                setOfflineRestaurants([]);
                setDownloadProgress(null);
            }
            await loadOfflineState();
        } catch {
            setOfflineMessage("error");
        }
    };

    const handleSignOut = async () => {
        await signOut();
        setSelectedOption(null);
        setOptionsOpen(false);
    };

    const waitingForPermission = status === "idle" || status === "prompt";

    // El circulo de zona solo se muestra dentro de la seccion Offline.
    const offlineSectionOpen = optionsOpen && selectedOption === "offline";
    const wasOfflineOpen = useRef(false);
    useEffect(() => {
        if (wasOfflineOpen.current && !offlineSectionOpen) {
            setSelectingZone(false);
            setRouteTarget(null);
        }
        wasOfflineOpen.current = offlineSectionOpen;
    }, [offlineSectionOpen]);

    return (
        <main className="relative h-dvh overflow-hidden bg-[#f6e7cc] text-[#2b1a10]">
            <div className="absolute inset-0">
                <MapView
                    restaurants={visibleRestaurants}
                    route={routeTarget ? route.data ?? null : null}
                    routePreview={routePreview}
                    focus={searchFocus}
                    destination={destination}
                    selectionZone={offlineSectionOpen ? selectionZone : null}
                    selecting={offlineSectionOpen && selectingZone}
                    onSelectPoint={(lat, lng) => {
                        setSelectionZone((current) => ({
                            lat,
                            lng,
                            radiusM: current?.radiusM ?? 500,
                        }));
                    }}
                />
            </div>

            <div ref={topRef} className="absolute inset-x-4 top-4 z-20">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setFiltersOpen((open) => !open);
                            setOptionsOpen(false);
                            setSelectedOption(null);
                        }}
                        aria-expanded={filtersOpen}
                        aria-label={m.search.placeholder}
                        className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-[#fbf1df]/95 px-4 text-left shadow-lg backdrop-blur"
                    >
                        <SearchIcon />
                        <span className="min-w-0 flex-1 truncate text-sm text-[#3b2a1c]/65">
                            {m.search.placeholder}
                        </span>
                    </button>
                    <button
                        ref={optionsTriggerRef}
                        type="button"
                        onClick={() => {
                            setOptionsOpen((open) => !open);
                            setFiltersOpen(false);
                            setSelectedOption(null);
                        }}
                        aria-expanded={optionsOpen}
                        aria-label={m.options.open}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#b45309]/30 bg-[#b45309]/10 text-[#2b1a10] shadow-lg backdrop-blur-xl transition-colors hover:bg-[#b45309]/20 focus:outline-none focus:ring-2 focus:ring-[#b45309]/50"
                    >
                        <OptionsIcon />
                    </button>
                </div>

                {!filtersOpen && !optionsOpen && (
                    <button
                        type="button"
                        onClick={() => {
                            setFiltersOpen(false);
                            setSelectedEventId(null);
                            setSelectedOption("events");
                            setOptionsOpen(true);
                        }}
                        className="mt-3 block w-full cursor-pointer rounded-2xl border border-[#b45309]/35 bg-[#b45309]/15 px-4 py-3 text-center backdrop-blur transition-colors hover:bg-[#b45309]/25 focus:outline-none focus:ring-2 focus:ring-[#b45309]/50"
                    >
                        <span className="text-xs leading-relaxed text-[#3b2a1c]/80">
                            {m.event.text}{" "}
                            <span className="font-semibold text-[#b45309] underline">
                                {m.event.link}
                            </span>
                        </span>
                    </button>
                )}

                {filtersOpen && (
                    <section
                        className="mt-2 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-[#b45309]/30 bg-[#f6e7cc]/95 px-4 py-3 shadow-xl backdrop-blur"
                        aria-label={m.filters.title}
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#3b2a1c]/65">
                                {m.filters.title}
                            </h2>
                            {hasFilters && (
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="text-xs font-medium text-[#b45309]"
                                >
                                    {m.filters.all}
                                </button>
                            )}
                        </div>
                        <div className="mt-3">
                            <label
                                htmlFor="place-search"
                                className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/65"
                            >
                                {m.search.nameLabel}
                            </label>
                            <input
                                ref={searchInputRef}
                                id="place-search"
                                type="search"
                                value={searchText}
                                onChange={(event) => setSearchText(event.target.value)}
                                placeholder={m.search.namePlaceholder}
                                className="mt-1 w-full rounded-xl border border-[#b45309]/30 bg-[#fbf1df] px-3 py-2 text-sm text-[#2b1a10] outline-none placeholder:text-[#3b2a1c]/45 focus:ring-2 focus:ring-[#b45309]/50"
                            />
                            {searchFocus && (
                                <button
                                    type="button"
                                    onClick={clearSearch}
                                    className="mt-2 text-xs font-medium text-[#b45309] underline"
                                >
                                    {m.search.clear}
                                </button>
                            )}
                            {online && debouncedQuery.length >= 3 && (
                                <div className="mt-2 space-y-1">
                                    {placeSearch.isFetching && (
                                        <p className="text-xs text-[#3b2a1c]/65">
                                            {m.search.searching}
                                        </p>
                                    )}
                                    {placeSearch.isError && (
                                        <p role="alert" className="text-xs text-[#b91c1c]">
                                            {m.search.error}
                                        </p>
                                    )}
                                    {placeSearch.isSuccess && placeSearch.data.length === 0 && (
                                        <p className="text-xs text-[#3b2a1c]/65">
                                            {m.search.noResults}
                                        </p>
                                    )}
                                    {placeSearch.data?.map((place) => (
                                        <button
                                            key={place.id}
                                            type="button"
                                            onClick={() => selectPlace(place)}
                                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#b45309]/20 bg-[#fbf1df]/70 px-3 py-2 text-left text-xs hover:bg-[#f2dfbe]"
                                        >
                                            <span className="min-w-0 truncate font-medium text-[#2b1a10]">
                                                {place.name}
                                            </span>
                                            <span className="shrink-0 text-[#3b2a1c]/60">
                                                {place.description}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {!online && debouncedQuery.length >= 3 && (
                                <p className="mt-2 text-xs text-[#3b2a1c]/65">{m.search.offlineHint}</p>
                            )}
                        </div>

                        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                            <button
                                type="button"
                                onClick={clearFilters}
                                aria-pressed={!hasFilters}
                                className={chipClass(!hasFilters)}
                            >
                                {m.filters.all}
                            </button>
                            {FILTER_TYPES.map(({ value, key }) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => toggle(value, types, setTypes)}
                                    aria-pressed={types.includes(value)}
                                    className={chipClass(types.includes(value))}
                                >
                                    {m.categories[key]}
                                </button>
                            ))}
                            <button
                                type="button"
                                disabled
                                title={m.filters.hoursUnavailable}
                                aria-label={`${m.filters.openNow} · ${m.filters.hoursUnavailable}`}
                                className="shrink-0 cursor-not-allowed rounded-full border border-[#b45309]/20 px-3 py-1.5 text-xs font-medium text-[#3b2a1c]/45 opacity-50"
                            >
                                {m.filters.openNow}
                            </button>
                        </div>

                        {availableCuisines.length > 0 && (
                            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                                {availableCuisines.map((cuisine) => (
                                    <button
                                        key={cuisine}
                                        type="button"
                                        onClick={() => toggle(cuisine, cuisines, setCuisines)}
                                        aria-pressed={cuisines.includes(cuisine)}
                                        className={chipClass(cuisines.includes(cuisine))}
                                    >
                                        {cuisine}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="mt-3 flex items-center gap-2">
                            <span className="shrink-0 text-[11px] text-[#3b2a1c]/65">
                                {m.filters.modeLabel}
                            </span>
                            <div className="flex gap-1 rounded-full bg-[#fbf1df] p-1">
                                {ROUTE_MODES.map((value) => (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => setMode(value)}
                                        aria-pressed={mode === value}
                                        className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                                            mode === value
                                                ? "bg-[#b45309] text-[#fff7e8]"
                                                : "text-[#3b2a1c]/80"
                                        }`}
                                    >
                                        {m.filters.modes[value]}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </section>
                )}

            </div>

            <section
                className="results-scroll absolute inset-x-0 bottom-0 z-20 max-h-[30dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-[#f6e7cc]/70 px-4 pb-6 pt-0 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur"
                aria-label={m.results.title}
            >
                {routeTarget && (
                    <div className="mb-3 rounded-2xl bg-[#f2dfbe]/70 backdrop-blur-sm px-3 py-2 text-xs">
                        {route.isFetching && (
                            <p className="text-[#3b2a1c]/65">{m.filters.routeCalculating}</p>
                        )}
                        {route.isError && <p className="text-[#b91c1c]">{m.filters.routeError}</p>}
                        {route.data && (
                            <div className="flex flex-wrap items-center gap-3">
                                <span className="text-[#3b2a1c]/80">
                                    {new Intl.NumberFormat(locale).format(route.data.distanceM)} m ·{" "}
                                    {Math.max(1, Math.round(route.data.durationS / 60))} min
                                </span>
                                <a href={geoUri} className="font-semibold text-[#b45309] underline">
                                    {m.filters.openInMaps}
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setRouteTarget(null)}
                                    className="font-medium text-[#3b2a1c]/65 underline"
                                >
                                    {m.filters.hideRoute}
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {searchFocus && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#f2dfbe]/70 backdrop-blur-sm px-3 py-2 text-xs">
                        <span className="min-w-0 truncate text-[#2b1a10]">
                            <span className="font-semibold">{m.search.selected}:</span>{" "}
                            {searchFocus.name}
                            {routeTarget && (
                                <span className="ml-1 font-medium text-[#b45309]">
                                    · {m.search.routeAuto} {routeTarget.name}
                                </span>
                            )}
                        </span>
                        <button
                            type="button"
                            onClick={clearSearch}
                            className="shrink-0 font-medium text-[#b45309] underline"
                        >
                            {m.search.clear}
                        </button>
                    </div>
                )}

                <div className="sticky top-0 z-10 mb-4 flex items-center justify-between gap-3 bg-[#f6e7cc]/95 pb-1 pt-3 backdrop-blur-md after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-5 after:bg-gradient-to-b after:from-[#f6e7cc]/95 after:to-transparent">
                    <h2 className="text-base font-semibold">{m.results.title}</h2>
                    <div className="flex items-center gap-3">
                        <button type="button" className="text-xs font-medium text-[#b45309]">
                            {m.results.viewAll}
                        </button>
                        <LanguageSwitcher />
                    </div>
                </div>

                {!position && (
                    <p className="mt-3 text-xs text-[#3b2a1c]/65">{m.results.hint}</p>
                )}

                {position && nearby.isPending && (
                    <p className="mt-3 text-xs text-[#3b2a1c]/65">{m.results.loading}</p>
                )}

                {position && nearby.isError && (
                    <p role="alert" className="mt-3 text-xs text-[#b91c1c]">
                        {m.results.error}
                    </p>
                )}

                {favoriteError && (
                    <p role="alert" className="mt-3 text-xs text-[#b91c1c]">
                        {m.favorites.saveError}
                    </p>
                )}

                {position && nearby.isSuccess && visibleRestaurants.length === 0 && (
                    <p className="mt-3 text-xs text-[#3b2a1c]/65">{m.results.empty}</p>
                )}

                {position && nearby.isSuccess && visibleRestaurants.length > 0 && (
                    <div className="mt-3 space-y-3">
                        {visibleRestaurants.map((restaurant) => (
                            <RestaurantCard
                                key={restaurant.id}
                                restaurant={restaurant}
                                onHowToGetThere={handleHowToGetThere}
                                routeActive={routeTarget?.id === restaurant.id}
                                favorite={favoriteIds.has(restaurant.id)}
                                favoriteBusy={addFavorite.isPending || removeFavorite.isPending}
                                onToggleFavorite={toggleFavorite}
                            />
                        ))}
                    </div>
                )}
            </section>

            {optionsOpen && (
                <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    className="fixed inset-0 z-30 cursor-default bg-black/40 backdrop-blur-sm"
                    onClick={() => {
                        setOptionsOpen(false);
                        optionsTriggerRef.current?.focus();
                    }}
                />
            )}

            <section
                ref={optionsRef}
                role="dialog"
                aria-modal={optionsOpen}
                aria-label={m.options.title}
                aria-hidden={!optionsOpen}
                inert={!optionsOpen}
                className={`fixed inset-y-0 right-0 z-40 flex w-[70vw] flex-col border-l border-amber-900/20 bg-gradient-to-b from-[#f8ead0]/95 via-[#efd0a6]/95 to-[#e0ae78]/95 shadow-[-14px_0_36px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-transform duration-300 ease-out ${
                    optionsOpen ? "translate-x-0" : "pointer-events-none translate-x-full"
                }`}
            >
                <div className="h-1 w-full shrink-0 bg-gradient-to-r from-amber-700 to-orange-500" />
                <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-6">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-black/50">
                            FoodMap
                        </p>
                        <h2 className="mt-1 text-xl font-semibold text-black/85">
                            {m.options.title}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setOptionsOpen(false);
                            optionsTriggerRef.current?.focus();
                        }}
                        aria-label={m.options.close}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/15 bg-[#fbf1df]/40 text-black/70 transition-colors hover:bg-[#fbf1df] focus:outline-none focus:ring-2 focus:ring-black/30"
                    >
                        <CloseIcon />
                    </button>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto px-5 pb-6">
                    {!selectedOption ? (
                        <>
                            <DrawerItem
                                label={m.options.account}
                                onClick={() => setSelectedOption("account")}
                            />
                            <DrawerItem
                                label={hasMyRestaurant ? (m.account.myRestaurant ?? "Mi restaurante") : m.account.addRestaurant}
                                onClick={() => setSelectedOption(hasMyRestaurant ? "my" : "add")}
                            />
                            <DrawerItem
                                label={m.account.favorites}
                                onClick={() => setSelectedOption("favorites")}
                            />
                            <DrawerItem
                                label={m.options.ranking}
                                soon={m.options.comingSoon}
                                onClick={() => setSelectedOption("ranking")}
                            />
                            <DrawerItem
                                label={eventsLabel}
                                onClick={() => setSelectedOption("events")}
                            />
                            <DrawerItem
                                label={settingsLabel}
                                onClick={() => setSelectedOption("settings")}
                            />
                            <DrawerItem
                                label={m.account.offline}
                                onClick={() => setSelectedOption("offline")}
                            />
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    if (selectedOption === "events" && selectedEventId) {
                                        setSelectedEventId(null);
                                    } else {
                                        setSelectedOption(null);
                                    }
                                }}
                                className="mb-3 flex items-center gap-2 text-xs font-medium text-black/65 focus:outline-none focus:ring-2 focus:ring-black/30"
                            >
                                <span aria-hidden="true">←</span> {m.options.back}
                            </button>

                            {selectedOption === "account" && (
                                <section className="space-y-3 rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4 text-sm">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-black/50">
                                            {m.account.email}
                                        </p>
                                        <p className="mt-1 break-all text-black/80">{user?.email}</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleSignOut}
                                        className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8] focus:outline-none focus:ring-2 focus:ring-black/30"
                                    >
                                        {m.auth.signOut}
                                    </button>
                                </section>
                            )}

                            {selectedOption === "add" && (
                                <form
                                    onSubmit={submitRestaurant}
                                    className="space-y-3 rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4"
                                >
                                    <p className="text-xs text-black/60">{m.addRestaurant.hint}</p>
                                    <div>
                                        <label htmlFor="new-name" className="text-xs font-semibold">
                                            {m.addRestaurant.name}
                                        </label>
                                        <input
                                            id="new-name"
                                            required
                                            minLength={2}
                                            maxLength={120}
                                            value={newRestaurant.name}
                                            onChange={(event) =>
                                                setNewRestaurant({
                                                    ...newRestaurant,
                                                    name: event.target.value,
                                                })
                                            }
                                            className={FIELD_CLASS}
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="new-type" className="text-xs font-semibold">
                                            {m.addRestaurant.type}
                                        </label>
                                        <select
                                            id="new-type"
                                            value={newRestaurant.type}
                                            onChange={(event) =>
                                                setNewRestaurant({
                                                    ...newRestaurant,
                                                    type: event.target.value as RestaurantType,
                                                })
                                            }
                                            className={FIELD_CLASS}
                                        >
                                            {FILTER_TYPES.map(({ value, key }) => (
                                                <option key={value} value={value}>
                                                    {m.categories[key]}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="new-address" className="text-xs font-semibold">
                                            {m.addRestaurant.address}
                                        </label>
                                        <input
                                            id="new-address"
                                            maxLength={200}
                                            value={newRestaurant.address}
                                            onChange={(event) =>
                                                setNewRestaurant({
                                                    ...newRestaurant,
                                                    address: event.target.value,
                                                })
                                            }
                                            className={FIELD_CLASS}
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label
                                                htmlFor="new-phone"
                                                className="text-xs font-semibold"
                                            >
                                                {m.addRestaurant.phone}
                                            </label>
                                            <input
                                                id="new-phone"
                                                maxLength={40}
                                                value={newRestaurant.phone}
                                                onChange={(event) =>
                                                    setNewRestaurant({
                                                        ...newRestaurant,
                                                        phone: event.target.value,
                                                    })
                                                }
                                                className={FIELD_CLASS}
                                            />
                                        </div>
                                        <div>
                                            <label
                                                htmlFor="new-website"
                                                className="text-xs font-semibold"
                                            >
                                                {m.addRestaurant.website}
                                            </label>
                                            <input
                                                id="new-website"
                                                maxLength={200}
                                                value={newRestaurant.website}
                                                onChange={(event) =>
                                                    setNewRestaurant({
                                                        ...newRestaurant,
                                                        website: event.target.value,
                                                    })
                                                }
                                                className={FIELD_CLASS}
                                            />
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-[#f6e7cc] p-3 text-xs text-black/70">
                                        <p>
                                            {m.addRestaurant.lat}: {queryPoint?.lat.toFixed(5) ?? "—"}
                                        </p>
                                        <p>
                                            {m.addRestaurant.lng}: {queryPoint?.lng.toFixed(5) ?? "—"}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                clearSearch();
                                                requestLocation();
                                            }}
                                            className="mt-2 font-medium text-[#b45309] underline"
                                        >
                                            {m.addRestaurant.useMyLocation}
                                        </button>
                                    </div>
                                    {addMessage && (
                                        <p role="status" className="text-xs text-[#b45309]">
                                            {addMessage === "submitted"
                                                ? m.addRestaurant.submitted
                                                : addMessage === "duplicate"
                                                  ? m.addRestaurant.duplicate
                                                  : addMessage.startsWith("custom:")
                                                    ? addMessage.slice(7)
                                                    : m.addRestaurant.error}
                                        </p>
                                    )}
                                    <button
                                        type="submit"
                                        disabled={createRestaurant.isPending || !queryPoint}
                                        className="w-full rounded-xl bg-[#b45309] px-4 py-2.5 text-xs font-semibold text-[#fff7e8] disabled:opacity-50"
                                    >
                                        {m.addRestaurant.submit}
                                    </button>
                                </form>
                            )}

                            {selectedOption === "favorites" && (
                                <section className="space-y-2">
                                    {!user && (
                                        <p className="text-xs text-black/60">{m.account.signInPrompt}</p>
                                    )}
                                    {user && favorites.isPending && (
                                        <p className="text-xs text-black/60">{m.favorites.loading}</p>
                                    )}
                                    {user && favorites.isError && (
                                        <p role="alert" className="text-xs text-[#b91c1c]">
                                            {m.favorites.error}
                                        </p>
                                    )}
                                    {user && favorites.isSuccess && favorites.data.length === 0 && (
                                        <p className="text-xs text-black/60">
                                            {m.account.emptyFavorites}
                                        </p>
                                    )}
                                    {user && favorites.data?.map((favorite) => (
                                        <div
                                            key={favorite.id}
                                            className="rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-3"
                                        >
                                            <p className="text-sm font-semibold text-black/80">
                                                {favorite.nombre}
                                            </p>
                                            <p className="text-xs text-black/55">
                                                {m.categories[categoryOf({ type: favorite.tipo })]}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => openFavorite(favorite)}
                                                className="mt-2 text-xs font-medium text-[#b45309] underline"
                                            >
                                                {m.favorites.viewOnMap}
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            )}

                            {selectedOption === "my" && (
                                <section className="space-y-3 rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4 text-sm">
                                    <p className="text-xs text-black/60">
                                        {m.account.myRestaurant ?? "Mi restaurante"}
                                    </p>
                                    <a
                                        href="/mi-restaurante"
                                        className="inline-flex rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8]"
                                    >
                                        Abrir Mi restaurante
                                    </a>
                                    {myRestaurantsQuery.isPending && <p className="text-xs text-black/60">Cargando…</p>}
                                    {myRestaurantsQuery.isSuccess && myRestaurantsQuery.data.length === 0 && (
                                        <p className="text-xs text-black/60">Aún no tienes restaurantes registrados.</p>
                                    )}
                                </section>
                            )}

                            {selectedOption === "offline" && (
                                <section className="space-y-3 rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-black/50">
                                        {m.offline.title}
                                    </p>
                                    <p className="text-sm text-black/75">
                                        {online ? m.offline.online : m.offline.offline}
                                    </p>
                                    {selectingZone ? (
                                        <div className="space-y-2">
                                            <p role="status" className="text-xs text-[#1d4ed8]">
                                                {m.offline.tapMap}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => setSelectingZone(false)}
                                                className="rounded-full border border-black/20 px-4 py-2 text-xs font-semibold"
                                            >
                                                {m.offline.cancelPick}
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setSelectingZone(true)}
                                            className="rounded-full border border-[#b45309]/40 px-4 py-2 text-xs font-semibold text-[#b45309]"
                                        >
                                            {m.offline.pickZone}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (!queryPoint) return;
                                            setSelectionZone({
                                                ...queryPoint,
                                                radiusM: selectionZone?.radiusM ?? 500,
                                            });
                                            setSelectingZone(false);
                                        }}
                                        disabled={!queryPoint}
                                        className="rounded-full border border-black/20 px-4 py-2 text-xs font-semibold disabled:opacity-50"
                                    >
                                        {m.offline.useCurrentPoint}
                                    </button>
                                    <label className="block text-xs text-black/70">
                                        {m.offline.radius}: {selectionZone?.radiusM ?? 500} m
                                        <input
                                            type="range"
                                            min={250}
                                            max={1000}
                                            step={50}
                                            value={selectionZone?.radiusM ?? 500}
                                            onChange={(event) => {
                                                const radiusM = Number(event.target.value);
                                                setSelectionZone((current) =>
                                                    current
                                                        ? { ...current, radiusM }
                                                        : queryPoint
                                                          ? { ...queryPoint, radiusM }
                                                          : null,
                                                );
                                            }}
                                            className="mt-2 w-full accent-[#b45309]"
                                        />
                                    </label>
                                    {selectionZone && (
                                        <>
                                            <p role="status" className="text-xs text-[#166534]">
                                                {m.offline.zoneReady}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectionZone(null);
                                                    setSelectingZone(false);
                                                }}
                                                className="rounded-full border border-black/20 px-4 py-2 text-xs font-semibold"
                                            >
                                                {m.offline.clearSelection}
                                            </button>
                                        </>
                                    )}
                                    {savedZone && (
                                        <p className="text-xs text-black/55">
                                            {m.offline.savedZone}: {savedZone.radiusM} m
                                        </p>
                                    )}
                                    <div className="space-y-2 rounded-xl bg-white/40 p-3">
                                        <label className="flex items-center gap-2 text-xs text-black/75">
                                            <input
                                                type="checkbox"
                                                checked={preferences.wifiOnly}
                                                onChange={(event) => {
                                                    const next = {
                                                        ...preferences,
                                                        wifiOnly: event.target.checked,
                                                    };
                                                    setPreferences(next);
                                                    savePreferences(next);
                                                }}
                                                className="accent-[#b45309]"
                                            />
                                            {m.offline.wifiOnly}
                                        </label>
                                        <label className="flex items-center gap-2 text-xs text-black/75">
                                            <input
                                                type="checkbox"
                                                checked={preferences.chargingOnly}
                                                onChange={(event) => {
                                                    const next = {
                                                        ...preferences,
                                                        chargingOnly: event.target.checked,
                                                    };
                                                    setPreferences(next);
                                                    savePreferences(next);
                                                }}
                                                className="accent-[#b45309]"
                                            />
                                            {m.offline.chargingOnly}
                                        </label>
                                    </div>
                                    {tileProgress && (
                                        <p role="status" className="text-xs text-black/60">
                                            {m.offline.tiles}: {tileProgress.done} /{" "}
                                            {tileProgress.total}
                                        </p>
                                    )}
                                    {downloadProgress && downloadProgress.status !== "done" && (
                                        <div className="space-y-1">
                                            <p role="status" className="text-xs text-black/60">
                                                {m.offline.progress}: {downloadProgress.done} /{" "}
                                                {downloadProgress.total ?? "…"}
                                            </p>
                                            <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
                                                <div
                                                    className="h-full rounded-full bg-[#b45309] transition-all"
                                                    style={{
                                                        width:
                                                            downloadProgress.total &&
                                                            downloadProgress.total > 0
                                                                ? `${Math.min(100, (downloadProgress.done / downloadProgress.total) * 100)}%`
                                                                : "100%",
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => void downloadZone()}
                                        disabled={downloading || (!selectionZone && !queryPoint)}
                                        className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8] disabled:opacity-50"
                                    >
                                        {downloading
                                            ? m.offline.downloading
                                            : downloadProgress?.status === "paused"
                                              ? m.offline.resume
                                              : m.offline.save}
                                    </button>
                                    {offlineMessage && (
                                        <p role="status" className="text-xs text-[#b45309]">
                                            {offlineMessage === "saved"
                                                ? m.offline.saved
                                                : offlineMessage === "alreadyDownloaded"
                                                  ? m.offline.alreadyDownloaded
                                                  : offlineMessage === "paused"
                                                    ? m.offline.paused
                                                    : offlineMessage === "needWifi"
                                                      ? m.offline.needWifi
                                                      : offlineMessage === "needCharging"
                                                        ? m.offline.needCharging
                                                        : m.offline.error}
                                        </p>
                                    )}
                                    <div className="space-y-2 border-t border-black/10 pt-3">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-black/50">
                                            {m.offline.storage}
                                        </p>
                                        <p className="text-xs text-black/60">
                                            {m.offline.size}: {storageMb ?? "—"} MB ·{" "}
                                            {m.offline.ttl}
                                        </p>
                                        {zones.length === 0 ? (
                                            <p className="text-xs text-black/55">
                                                {m.offline.noZones}
                                            </p>
                                        ) : (
                                            zones.map((zone) => (
                                                <div
                                                    key={zone.id}
                                                    className="flex items-center justify-between gap-2 rounded-xl bg-white/40 px-3 py-2 text-xs"
                                                >
                                                    <span className="text-black/70">
                                                        {m.offline.savedZoneLabel
                                                            .replace("{radius}", String(zone.radiusM))
                                                            .replace(
                                                                "{date}",
                                                                new Date(zone.updatedAt).toLocaleDateString(
                                                                    locale,
                                                                ),
                                                            )}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void removeZone(zone)}
                                                        className="font-medium text-[#b45309] underline"
                                                    >
                                                        {m.offline.delete}
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </section>
                            )}

                            {selectedOption === "ranking" && (
                                <section className="space-y-3 rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-black/50">
                                        {m.options.ranking}
                                    </p>
                                    <p className="text-[11px] text-black/55">{m.filters.title}</p>
                                    <div className="flex gap-2 overflow-x-auto pb-1">
                                        <button
                                            type="button"
                                            onClick={() => setRankingType(null)}
                                            aria-pressed={rankingType === null}
                                            className={chipClass(rankingType === null)}
                                        >
                                            {m.filters.all}
                                        </button>
                                        {FILTER_TYPES.map(({ value, key }) => (
                                            <button
                                                key={value}
                                                type="button"
                                                onClick={() => setRankingType(value)}
                                                aria-pressed={rankingType === value}
                                                className={chipClass(rankingType === value)}
                                            >
                                                {m.categories[key]}
                                            </button>
                                        ))}
                                    </div>
                                    {rankingQuery.isPending && (
                                        <p className="text-xs text-black/60">{m.results.loading}</p>
                                    )}
                                    {rankingQuery.isError && (
                                        <p role="alert" className="text-xs text-[#b91c1c]">
                                            {m.results.error}
                                        </p>
                                    )}
                                    {rankingQuery.isSuccess && rankingQuery.data.length === 0 && (
                                        <p className="text-xs text-black/60">{m.results.empty}</p>
                                    )}
                                    {rankingQuery.data?.map((row, idx) => (
                                        <div
                                            key={row.id}
                                            className="rounded-2xl border border-black/10 bg-[#fff7e8]/80 p-3"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-black/50">
                                                        #{idx + 1}
                                                    </p>
                                                    <p className="truncate text-sm font-semibold text-black/85">
                                                        {row.name}
                                                    </p>
                                                    <p className="text-xs text-black/55">
                                                        {m.categories[categoryOf({ type: row.type })]}
                                                    </p>
                                                </div>
                                                <div className="shrink-0 text-right text-xs text-black/75">
                                                    <p className="font-semibold">
                                                        ★ {Number(row.avg).toFixed(1)}
                                                    </p>
                                                    <p className="text-[10px] text-black/50">
                                                        ({row.count})
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearchFocus({
                                                        id: row.id,
                                                        lat: row.lat,
                                                        lng: row.lng,
                                                        name: row.name,
                                                    });
                                                    setSearchText(row.name);
                                                    setRouteTarget(null);
                                                    setFiltersOpen(false);
                                                    setOptionsOpen(false);
                                                    optionsTriggerRef.current?.focus();
                                                }}
                                                className="mt-2 text-xs font-medium text-[#b45309] underline"
                                            >
                                                {m.favorites.viewOnMap}
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            )}
                            {selectedOption === "events" && (
                                <section className="rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4 text-sm text-black/70">
                                    <h3 className="font-semibold">
                                        {selectedEvent ? selectedEvent.name : eventsLabel}
                                    </h3>
                                    {!selectedEvent ? (
                                        <div className="mt-3 space-y-2">
                                            {eventsQuery.isPending && <p className="text-xs text-black/60">…</p>}
                                            {eventsQuery.isSuccess && eventsQuery.data.length === 0 && (
                                                <p className="text-xs text-black/60">{m.events.noEvents}</p>
                                            )}
                                            {(eventsQuery.data ?? []).map((event) => (
                                                <button
                                                    key={event.id}
                                                    type="button"
                                                    onClick={() => { setSelectedEventId(event.id); setEventRestaurantId(""); }}
                                                    aria-label={`Ver restaurantes de ${event.name}`}
                                                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/10 bg-[#fbf1df] px-4 py-3 text-left text-sm font-semibold text-black/80 shadow-sm transition-colors hover:bg-[#f6e7cc] focus:outline-none focus:ring-2 focus:ring-black/30"
                                                >
                                                    <span>{event.name}</span>
                                                    <span className="text-[11px] font-normal text-black/50">{event.participants} · <span className="text-[#b45309]">→</span></span>
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="mt-3 space-y-3">
                                            <p className="text-xs text-black/55">{m.events.participants}</p>
                                            {eventParticipants.isPending && <p className="text-xs text-black/60">…</p>}
                                            {eventParticipants.isSuccess && eventParticipants.data.length === 0 && (
                                                <p className="text-xs text-black/60">{m.events.none}</p>
                                            )}
                                            {(eventParticipants.data ?? []).map((p) => (
                                                <div key={p.restaurantId} className="rounded-2xl border border-black/10 bg-[#fbf1df] p-3">
                                                    <p className="text-sm font-semibold text-black/80">{p.name}</p>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSearchFocus({ id: p.restaurantId, lat: p.lat, lng: p.lng, name: p.name });
                                                            setRouteTarget({ id: p.restaurantId, name: p.name, type: p.type as RestaurantType, cuisines: [], lat: p.lat, lng: p.lng, distanceM: 0 });
                                                            setOptionsOpen(false);
                                                        }}
                                                        className="mt-2 text-xs font-medium text-[#b45309] underline"
                                                    >
                                                        {m.favorites.viewOnMap}
                                                    </button>
                                                </div>
                                            ))}

                                            <div className="mt-2 rounded-2xl border border-[#b45309]/20 bg-white/70 p-3">
                                                <p className="text-xs font-semibold text-[#3b2a1c]/80">{m.events.joinHint}</p>
                                                {!user && <p className="mt-1 text-[11px] text-[#3b2a1c]/60">{m.account.signInPrompt}</p>}
                                                {user && myRestaurantsForEvents.isSuccess && myRestaurantsForEvents.data.length === 0 && (
                                                    <p className="mt-1 text-[11px] text-[#3b2a1c]/60">{m.events.noMyRestaurants}</p>
                                                )}
                                                {user && (myRestaurantsForEvents.data?.length ?? 0) > 0 && (
                                                    <div className="mt-2 space-y-2">
                                                        <label className="block text-[11px] text-[#3b2a1c]/70">
                                                            {m.events.selectRestaurant}
                                                            <select
                                                                value={eventRestaurantId}
                                                                onChange={(e) => setEventRestaurantId(e.target.value)}
                                                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-xs"
                                                            >
                                                                <option value="">—</option>
                                                                {myRestaurantsForEvents.data?.map((r) => (
                                                                    <option key={r.id} value={r.id}>{r.name}</option>
                                                                ))}
                                                            </select>
                                                        </label>
                                                        {eventRestaurantId && (() => {
                                                            const joined = (eventForRestaurant.data ?? []).includes(selectedEvent.id);
                                                            const pending = joinEvent.isPending || leaveEvent.isPending;
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    disabled={pending}
                                                                    onClick={() => {
                                                                        if (joined) leaveEvent.mutate({ eventId: selectedEvent.id, restauranteId: eventRestaurantId });
                                                                        else joinEvent.mutate({ eventId: selectedEvent.id, restauranteId: eventRestaurantId });
                                                                    }}
                                                                    className={`rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${joined ? "bg-[#7c2d12]" : "bg-[#b45309]"}`}
                                                                >
                                                                    {pending ? "…" : joined ? m.events.leave : m.events.join}
                                                                </button>
                                                            );
                                                        })()}
                                                        {(joinEvent.isError || leaveEvent.isError) && (
                                                            <p className="text-[11px] text-[#b91c1c]">{(joinEvent.error ?? leaveEvent.error)?.message}</p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </section>
                            )}
                            {selectedOption === "settings" && (
                                <section className="rounded-2xl border border-black/10 bg-[#fbf1df]/45 p-4 text-sm text-black/70">
                                    <h3 className="font-semibold">{settingsLabel}</h3>
                                    <div className="mt-3">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-black/50">
                                            {m.language.label}
                                        </p>
                                        <div role="radiogroup" aria-label={m.language.label} className="mt-2 space-y-2">
                                            {SUPPORTED_LOCALES.map((code) => (
                                                <button
                                                    key={code}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={locale === code}
                                                    onClick={() => setLocale(code)}
                                                    className={
                                                        "flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-black/30 " +
                                                        (locale === code
                                                            ? "border-[#b45309] bg-[#f6e7cc] text-black/90"
                                                            : "border-black/10 bg-[#fbf1df] text-black/75 hover:bg-[#f6e7cc]")
                                                    }
                                                >
                                                    <span>
                                                        {LOCALE_LABELS[code]}
                                                        {code === "es" ? " (Default)" : ""}
                                                    </span>
                                                    <span aria-hidden="true" className="text-[#b45309]">
                                                        {locale === code ? "\u2713" : ""}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </section>
                            )}
                        </>
                    )}
                </div>
            </section>

            {status !== "granted" && (
                <div
                    className="absolute inset-0 z-50 flex items-center justify-center bg-[#f6e7cc]/95 p-6"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="location-title"
                >
                    <div className="w-full max-w-sm rounded-2xl bg-[#fbf1df] p-6 text-center shadow-2xl">
                        <p id="location-title" className="text-lg font-semibold">
                            {m.prompt.title}
                        </p>
                        <p className="mt-2 text-sm text-[#3b2a1c]/80">{m.prompt.description}</p>
                        {messageKey && (
                            <p role="alert" className="mt-3 text-xs text-[#b91c1c]">
                                {m.errors[messageKey]}
                            </p>
                        )}
                        {waitingForPermission ? (
                            <p className="mt-4 text-sm text-[#b45309]">{m.prompt.searching}</p>
                        ) : (
                            <button
                                type="button"
                                onClick={requestLocation}
                                className="mt-4 rounded-full bg-[#b45309] px-5 py-2 text-sm font-semibold text-[#fff7e8]"
                            >
                                {m.prompt.retry}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </main>
    );
}
