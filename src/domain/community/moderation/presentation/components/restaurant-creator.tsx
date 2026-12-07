"use client";

import { useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import {
    emptySchedule,
    scheduleToRecord,
    ScheduleEditor,
    type ScheduleState,
} from "@/shared/restaurant-schedule/schedule-offers-editor";

import {
    CAICEDONIA_CENTER,
    OUTSIDE_CAICEDONIA,
    RESTAURANT_TYPES,
} from "./admin-restaurant-types";
import { LocationPicker } from "./location-picker";

type Draft = {
    nombre: string;
    tipo: string;
    direccion: string;
    telefono: string;
    web: string;
    lat: string;
    lng: string;
};

const EMPTY: Draft = {
    nombre: "",
    tipo: "restaurant",
    direccion: "",
    telefono: "",
    web: "",
    lat: CAICEDONIA_CENTER.lat.toFixed(6),
    lng: CAICEDONIA_CENTER.lng.toFixed(6),
};

/** F3-17: alta directa del administrador, publicada al guardar. */
export function RestaurantCreator() {
    const { m } = useI18n();
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [schedule, setSchedule] = useState<ScheduleState>(emptySchedule());
    const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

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
    const create = trpc.moderation.createRestaurant.useMutation({
        onSuccess: () => {
            setStatus({ text: m.admin.creator.saveOk, ok: true });
            setDraft(EMPTY);
            setSchedule(emptySchedule());
        },
        onError: (error) => {
            if (error.data?.code === "CONFLICT") {
                setStatus({ text: m.admin.creator.duplicate, ok: false });
                return;
            }
            setStatus({ text: m.admin.creator.saveError, ok: false });
        },
    });

    const canSubmit =
        draft.nombre.trim().length >= 2 && validCoords && !create.isPending;

    const set = (key: keyof Draft, value: string) => {
        setDraft((current) => ({ ...current, [key]: value }));
        setStatus(null);
    };

    return (
        <section className="rounded-2xl bg-[#fff7e8] p-5">
            <h2 className="text-base font-semibold">{m.admin.creator.title}</h2>
            <p className="mt-1 text-xs text-[#3b2a1c]/70">
                {m.admin.creator.mapHint}
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.name} *</span>
                    <input
                        type="text"
                        maxLength={120}
                        value={draft.nombre}
                        onChange={(event) => set("nombre", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.type}</span>
                    <select
                        value={draft.tipo}
                        onChange={(event) => set("tipo", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    >
                        {RESTAURANT_TYPES.map((type) => (
                            <option key={type.value} value={type.value}>
                                {m.categories[type.key]}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.phone}</span>
                    <input
                        type="tel"
                        maxLength={40}
                        value={draft.telefono}
                        onChange={(event) => set("telefono", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.address}</span>
                    <input
                        type="text"
                        maxLength={200}
                        value={draft.direccion}
                        onChange={(event) => set("direccion", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.website}</span>
                    <input
                        type="url"
                        maxLength={200}
                        value={draft.web}
                        onChange={(event) => set("web", event.target.value)}
                        placeholder="https://…"
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>
            </div>

            <div className="mt-5 rounded-2xl border border-[#b45309]/10 bg-[#fbf1df]/60 p-4">
                <ScheduleEditor
                    value={schedule}
                    onChange={(next) => { setSchedule(next); setStatus(null); }}
                    labels={{
                        title: m.admin.creator.schedule,
                        hint: m.admin.creator.scheduleHint,
                        open: m.admin.creator.open,
                        closed: m.admin.creator.closed,
                        copyMonday: m.admin.creator.copyMonday,
                        opensAt: m.admin.creator.opensAt,
                        closesAt: m.admin.creator.closesAt,
                        dayNames: m.admin.creator.dayNames,
                    }}
                />
            </div>



            <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-[#3b2a1c]/80">{m.admin.locationEditor.selected} *</p>
                <LocationPicker
                    lat={validCoords ? lat : CAICEDONIA_CENTER.lat}
                    lng={validCoords ? lng : CAICEDONIA_CENTER.lng}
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
                    {m.admin.creator.mapHint}
                </p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.lat}</span>
                    <input
                        type="number"
                        step="any"
                        value={draft.lat}
                        onChange={(event) => set("lat", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#3b2a1c]/70">{m.admin.creator.lng}</span>
                    <input
                        type="number"
                        step="any"
                        value={draft.lng}
                        onChange={(event) => set("lng", event.target.value)}
                        className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                    />
                </label>
            </div>

            {validCoords && OUTSIDE_CAICEDONIA(lat, lng) && (
                <p className="mt-3 text-xs text-[#b45309]">
                    {m.admin.creator.outOfBounds}
                </p>
            )}

            {status && (
                <p
                    role="status"
                    className={`mt-4 rounded-xl px-4 py-3 text-xs ${status.ok ? "bg-green-100 text-[#166534]" : "bg-red-100 text-[#b91c1c]"}`}
                >
                    {status.text}
                </p>
            )}

            <button
                type="button"
                disabled={!canSubmit}
                onClick={() => {
                    create.mutate({
                        nombre: draft.nombre.trim(),
                        tipo: draft.tipo as (typeof RESTAURANT_TYPES)[number]["value"],
                        lat,
                        lng,
                        direccion: draft.direccion.trim() || undefined,
                        telefono: draft.telefono.trim() || undefined,
                        web: draft.web.trim() || undefined,
                        horarios: scheduleToRecord(schedule),
                    });
                }}
                className="mt-4 rounded-full bg-[#b45309] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
                {create.isPending ? m.admin.creator.saving : m.admin.creator.submit}
            </button>
        </section>
    );
}
