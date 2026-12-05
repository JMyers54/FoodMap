"use client";

import { useEffect, useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { categoryOf } from "@/shared/food-categories";

import {
    OUTSIDE_CAICEDONIA,
    type AdminRestaurantRow,
} from "./admin-restaurant-types";
import { LocationPicker } from "./location-picker";

type SearchRow = AdminRestaurantRow;

export function LocationEditor() {
    const { m } = useI18n();
    const utils = trpc.useUtils();
    const [text, setText] = useState("");
    const [term, setTerm] = useState("");
    const [selected, setSelected] = useState<SearchRow | null>(null);
    const [draft, setDraft] = useState({ lat: "", lng: "", motivo: "" });
    const [status, setStatus] = useState<string | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setTerm(text.trim()), 350);
        return () => clearTimeout(timer);
    }, [text]);

    const search = trpc.moderation.searchRestaurants.useQuery(
        { q: term },
        { enabled: term.length >= 2, retry: 1 },
    );

    const lat = Number(draft.lat);
    const lng = Number(draft.lng);
    const validCoords =
        draft.lat.trim() !== "" &&
        draft.lng.trim() !== "" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;

    const update = trpc.moderation.updateLocation.useMutation({
        onSuccess: () => {
            setStatus("Ubicación guardada.");
            setSelected((current) =>
                current ? { ...current, lat, lng, ubicacion_corregida_en: new Date().toISOString() } : null,
            );
            void utils.moderation.searchRestaurants.invalidate({ q: term });
        },
        onError: (error) => {
            setStatus(
                error.data?.code === "NOT_FOUND"
                    ? "No se encontró el restaurante. Actualiza la búsqueda."
                    : "No se pudo guardar la ubicación. Inténtalo de nuevo.",
            );
        },
    });

    const open = (row: SearchRow) => {
        setSelected(row);
        setDraft({ lat: row.lat.toFixed(6), lng: row.lng.toFixed(6), motivo: "" });
        setStatus(null);
    };

    return (
        <section className="space-y-4">
            <div>
                <label className="block text-xs font-semibold text-[#3b2a1c]/80">
                    Buscar restaurante por nombre
                </label>
                <input
                    type="search"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder="Escribe al menos 2 letras"
                    className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm outline-none focus:border-[#b45309]/60"
                />
                <p className="mt-1 text-[11px] text-[#3b2a1c]/60">
                    Busca en nuestra base de datos, sin consultar Google ni otros servicios.
                </p>
            </div>

            {term.length >= 2 && search.isPending && (
                <p className="text-sm text-[#3b2a1c]/70">Buscando…</p>
            )}
            {term.length >= 2 && search.isError && (
                <p role="alert" className="text-sm text-[#b91c1c]">
                    No se pudo buscar en la base de datos.
                </p>
            )}
            {term.length >= 2 && search.isSuccess && search.data.length === 0 && (
                <p className="text-sm text-[#3b2a1c]/70">Sin resultados.</p>
            )}

            {search.data && search.data.length > 0 && (
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-[#fff7e8] p-3">
                    {search.data.map((row) => (
                        <div
                            key={row.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2"
                        >
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{row.nombre}</p>
                                <p className="text-[11px] text-[#3b2a1c]/65">
                                    {m.categories[categoryOf({ type: row.tipo })]} · {row.estado} ·{" "}
                                    {row.lat.toFixed(5)}, {row.lng.toFixed(5)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => open(row)}
                                className="shrink-0 rounded-full border border-[#b45309]/40 px-3 py-1.5 text-xs font-semibold text-[#8a4409]"
                            >
                                Editar
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {selected && (
                <div className="rounded-2xl bg-[#fff7e8] p-4">
                    <h2 className="text-base font-semibold">{selected.nombre}</h2>
                    <p className="mt-1 text-xs text-[#3b2a1c]/70">
                        Ubicación actual: {selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}
                        {selected.ubicacion_corregida_en && " · corregida antes"}
                    </p>

                    <div className="mt-4">
                        <LocationPicker
                            lat={validCoords ? lat : selected.lat}
                            lng={validCoords ? lng : selected.lng}
                            onPick={(nextLat, nextLng) => {
                                setDraft((current) => ({
                                    ...current,
                                    lat: nextLat.toFixed(6),
                                    lng: nextLng.toFixed(6),
                                }));
                                setStatus(null);
                            }}
                        />
                        <p className="mt-2 text-[11px] text-[#3b2a1c]/65">
                            Toca el mapa para mover el marcador o usa el botón “Usar mi ubicación
                            actual” si estás frente al local.
                        </p>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs">
                            <span className="text-[#3b2a1c]/70">Latitud</span>
                            <input
                                type="number"
                                step="any"
                                value={draft.lat}
                                onChange={(event) =>
                                    setDraft((current) => ({ ...current, lat: event.target.value }))
                                }
                                className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-xs">
                            <span className="text-[#3b2a1c]/70">Longitud</span>
                            <input
                                type="number"
                                step="any"
                                value={draft.lng}
                                onChange={(event) =>
                                    setDraft((current) => ({ ...current, lng: event.target.value }))
                                }
                                className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                            />
                        </label>
                    </div>

                    {validCoords && OUTSIDE_CAICEDONIA(lat, lng) && (
                        <p className="mt-3 text-xs text-[#b45309]">
                            Esta coordenada está fuera del área de Caicedonia. Revísala antes de
                            guardar.
                        </p>
                    )}

                    <label className="mt-4 flex flex-col gap-1 text-xs">
                        <span className="text-[#3b2a1c]/70">Motivo (opcional)</span>
                        <input
                            type="text"
                            maxLength={300}
                            value={draft.motivo}
                            onChange={(event) =>
                                setDraft((current) => ({ ...current, motivo: event.target.value }))
                            }
                            placeholder="Ej.: el local cambió de dirección"
                            className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                        />
                    </label>

                    {status && (
                        <p
                            role="status"
                            className={`mt-3 text-xs ${status === "Ubicación guardada." ? "text-[#166534]" : "text-[#b91c1c]"}`}
                        >
                            {status}
                        </p>
                    )}

                    <button
                        type="button"
                        disabled={!validCoords || update.isPending}
                        onClick={() =>
                            update.mutate({
                                id: selected.id,
                                lat,
                                lng,
                                motivo: draft.motivo.trim() || undefined,
                            })
                        }
                        className="mt-4 rounded-full bg-[#b45309] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                        {update.isPending ? "Guardando…" : "Guardar ubicación"}
                    </button>
                </div>
            )}
        </section>
    );
}
