"use client";

import { useEffect, useRef, useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { categoryOf } from "@/shared/food-categories";
import { supabase } from "@/shared/auth/client";
import { useAuth } from "@/shared/auth/provider";
import {
    emptySchedule,
    scheduleFromUnknown,
    scheduleToRecord,
    ScheduleEditor,
    type ScheduleState,
} from "@/shared/restaurant-schedule/schedule-offers-editor";

import {
    OUTSIDE_CAICEDONIA,
    type AdminRestaurantRow,
} from "./admin-restaurant-types";
import { LocationPicker } from "./location-picker";

type SearchRow = AdminRestaurantRow & { telefono?: string | null; web?: string | null; horarios?: unknown };

export function LocationEditor() {
    const { m } = useI18n();
    const { user } = useAuth();
    const utils = trpc.useUtils();
    const [text, setText] = useState("");
    const [term, setTerm] = useState("");
    const [selected, setSelected] = useState<SearchRow | null>(null);
    const [draft, setDraft] = useState({ lat: "", lng: "", motivo: "" });
    const [details, setDetails] = useState({ nombre: "", direccion: "", telefono: "", web: "" });
    const [schedule, setSchedule] = useState<ScheduleState>(emptySchedule());
    const [status, setStatus] = useState<string | null>(null);
    const [detailsStatus, setDetailsStatus] = useState<string | null>(null);
    const [photoStatus, setPhotoStatus] = useState<string | null>(null);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const photoInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setTerm(text.trim()), 350);
        return () => clearTimeout(timer);
    }, [text]);

    const search = trpc.moderation.searchRestaurants.useQuery(
        { q: term },
        { enabled: term.length >= 2, staleTime: 30_000 },
    );

    const update = trpc.moderation.updateLocation.useMutation({
        onSuccess: () => {
            setStatus("Ubicación guardada.");
            void utils.moderation.searchRestaurants.invalidate();
        },
        onError: (e) => setStatus(e.message || "No se pudo guardar."),
    });

    const updateDetails = trpc.moderation.updateDetails.useMutation({
        onSuccess: () => {
            setDetailsStatus("Datos guardados.");
            void utils.moderation.searchRestaurants.invalidate();
        },
        onError: (e) => setDetailsStatus(e.message || "No se pudo guardar."),
    });

    const photosQuery = trpc.restaurants.photos.useQuery(
        { restauranteId: selected?.id ?? "" },
        { enabled: !!selected?.id },
    );
    const addPhoto = trpc.moderation.addPhoto.useMutation({
        onSuccess: () => {
            setPhotoStatus("Foto agregada.");
            if (selected?.id) void utils.restaurants.photos.invalidate({ restauranteId: selected.id });
        },
        onError: (e) => setPhotoStatus(e.message || "Error al agregar foto"),
    });
    const removePhoto = trpc.moderation.removePhoto.useMutation({
        onSuccess: () => {
            if (selected?.id) void utils.restaurants.photos.invalidate({ restauranteId: selected.id });
        },
    });

    const handlePhotoFile = async (file: File | null) => {
        if (!file || !selected || !user) return;
        if (!file.type.startsWith("image/")) { setPhotoStatus("Selecciona una imagen (JPG, PNG, WebP)."); return; }
        if (file.size > 5 * 1024 * 1024) { setPhotoStatus("La imagen es muy grande (máximo 5 MB)."); return; }
        setUploadingPhoto(true); setPhotoStatus(null);
        try {
            const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
            const path = `${user.id}/${selected.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            const { error: upErr } = await supabase.storage.from("restaurant-photos").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
            if (upErr) throw upErr;
            const { data } = supabase.storage.from("restaurant-photos").getPublicUrl(path);
            await addPhoto.mutateAsync({ restauranteId: selected.id, url: data.publicUrl });
        } catch (e) {
            setPhotoStatus(e instanceof Error ? e.message : "Error al subir la foto");
        } finally {
            setUploadingPhoto(false);
            if (photoInputRef.current) photoInputRef.current.value = "";
        }
    };

    const open = (row: SearchRow) => {
        setSelected(row);
        setDraft({ lat: row.lat.toFixed(6), lng: row.lng.toFixed(6), motivo: "" });
        setDetails({
            nombre: row.nombre ?? "",
            direccion: row.direccion ?? "",
            telefono: row.telefono ?? "",
            web: row.web ?? "",
        });
        setSchedule(scheduleFromUnknown(row.horarios));
        setStatus(null);
        setDetailsStatus(null);
    };

    const lat = Number(draft.lat);
    const lng = Number(draft.lng);
    const validCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

    const scheduleLabels = {
        title: m.admin.creator.schedule,
        hint: m.admin.creator.scheduleHint,
        open: m.admin.creator.open,
        closed: m.admin.creator.closed,
        copyMonday: m.admin.creator.copyMonday,
        opensAt: m.admin.creator.opensAt,
        closesAt: m.admin.creator.closesAt,
        dayNames: m.admin.creator.dayNames,
    };

    return (
        <section className="space-y-4">
            <div className="rounded-2xl bg-[#fff7e8] p-4">
                <h2 className="text-base font-semibold">Corregir restaurante (datos y ubicación)</h2>
                <p className="mt-1 text-xs text-[#3b2a1c]/70">Busca un local por nombre, corrige sus datos/horarios y/o ajusta la ubicación en el mapa.</p>
                <label className="mt-3 block text-xs font-medium text-[#3b2a1c]/75">
                    Nombre del restaurante
                    <input
                        type="search"
                        value={text}
                        onChange={(e) => { setText(e.target.value); setSelected(null); }}
                        placeholder="Escribe al menos 2 letras"
                        className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm outline-none focus:border-[#b45309]/60"
                    />
                </label>
                <p className="mt-1 text-[11px] text-[#3b2a1c]/60">Busca en nuestra base de datos, sin consultar Google ni otros servicios.</p>
            </div>
            {term.length >= 2 && search.isPending && <p className="text-sm text-[#3b2a1c]/70">Buscando…</p>}
            {term.length >= 2 && search.isError && <p role="alert" className="text-sm text-[#b91c1c]">No se pudo buscar en la base de datos.</p>}
            {term.length >= 2 && search.isSuccess && search.data.length === 0 && <p className="text-sm text-[#3b2a1c]/70">Sin resultados.</p>}
            {search.data && search.data.length > 0 && (
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-[#fff7e8] p-3">
                    {search.data.map((row) => (
                        <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{row.nombre}</p>
                                <p className="text-[11px] text-[#3b2a1c]/65">{m.categories[categoryOf({ type: row.tipo })]} · {row.estado} · {row.lat.toFixed(5)}, {row.lng.toFixed(5)}</p>
                            </div>
                            <button type="button" onClick={() => open(row as SearchRow)} className="shrink-0 rounded-full border border-[#b45309]/40 px-3 py-1.5 text-xs font-semibold text-[#8a4409]">Editar</button>
                        </div>
                    ))}
                </div>
            )}
            {selected && (
                <div className="rounded-2xl bg-[#fff7e8] p-4 space-y-4">
                    <h2 className="text-base font-semibold">{selected.nombre}</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs sm:col-span-2"><span className="text-[#3b2a1c]/70">Nombre</span>
                            <input type="text" value={details.nombre} onChange={(e) => { setDetails((d) => ({ ...d, nombre: e.target.value })); setDetailsStatus(null); }} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs sm:col-span-2"><span className="text-[#3b2a1c]/70">Dirección</span>
                            <input type="text" value={details.direccion} onChange={(e) => { setDetails((d) => ({ ...d, direccion: e.target.value })); setDetailsStatus(null); }} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs"><span className="text-[#3b2a1c]/70">Teléfono</span>
                            <input type="tel" value={details.telefono} onChange={(e) => { setDetails((d) => ({ ...d, telefono: e.target.value })); setDetailsStatus(null); }} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs"><span className="text-[#3b2a1c]/70">Web / redes</span>
                            <input type="url" value={details.web} onChange={(e) => { setDetails((d) => ({ ...d, web: e.target.value })); setDetailsStatus(null); }} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                    </div>

                    <div className="rounded-2xl border border-[#b45309]/10 bg-[#fbf1df]/60 p-4">
                        <ScheduleEditor value={schedule} onChange={(next) => { setSchedule(next); setDetailsStatus(null); }} labels={scheduleLabels} />
                    </div>


                    {detailsStatus && <p className={`text-xs ${detailsStatus.includes("guard") ? "text-[#166534]" : "text-[#b91c1c]"}`}>{detailsStatus}</p>}
                    <button type="button" disabled={updateDetails.isPending || details.nombre.trim().length < 2} onClick={() => updateDetails.mutate({
                        id: selected.id,
                        nombre: details.nombre.trim(),
                        direccion: details.direccion.trim() || null,
                        telefono: details.telefono.trim() || null,
                        web: details.web.trim() || null,
                        horarios: scheduleToRecord(schedule) ?? null,
                    })} className="rounded-full bg-[#8a4409] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{updateDetails.isPending ? "Guardando…" : "Guardar datos (nombre, contacto, horarios)"}</button>
                    <hr className="border-[#b45309]/20" />
                    <p className="text-xs font-semibold text-[#3b2a1c]/80">Fotos</p>
                    <p className="text-[11px] text-[#3b2a1c]/60">Sube una foto desde tu dispositivo (JPG, PNG o WebP, máx. 5 MB).</p>
                    <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/*" disabled={uploadingPhoto} onChange={(e) => void handlePhotoFile(e.target.files?.[0] ?? null)} className="block w-full text-xs text-[#3b2a1c]/80 file:mr-3 file:rounded-full file:border-0 file:bg-[#8a4409] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white disabled:opacity-50" />
                    {uploadingPhoto && <p className="text-xs text-[#3b2a1c]/70">Subiendo foto…</p>}
                    {photoStatus && <p className="text-xs text-[#b45309]">{photoStatus}</p>}
                    {photosQuery.data && photosQuery.data.length > 0 && (
                        <ul className="space-y-2">
                            {photosQuery.data.map((p) => (
                                <li key={p.id} className="flex items-center gap-2 rounded-xl bg-white/80 p-2">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={p.url} alt="" className="h-14 w-14 rounded-lg object-cover" referrerPolicy="no-referrer" />
                                    <a href={p.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[10px] text-[#b45309] underline">{p.url}</a>
                                    <button type="button" onClick={() => removePhoto.mutate({ restauranteId: selected.id, photoId: p.id })} className="text-xs text-red-700 underline">Quitar</button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <hr className="border-[#b45309]/20" />
                    <p className="text-xs font-semibold text-[#3b2a1c]/80">Ubicación</p>
                    <p className="text-xs text-[#3b2a1c]/70">Actual: {selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}{selected.ubicacion_corregida_en && " · corregida antes"}</p>
                    <LocationPicker lat={validCoords ? lat : selected.lat} lng={validCoords ? lng : selected.lng} onPick={(nextLat, nextLng) => { setDraft((current) => ({ ...current, lat: nextLat.toFixed(6), lng: nextLng.toFixed(6) })); setStatus(null); }} />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs"><span className="text-[#3b2a1c]/70">Latitud</span>
                            <input type="number" step="any" value={draft.lat} onChange={(event) => setDraft((current) => ({ ...current, lat: event.target.value }))} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs"><span className="text-[#3b2a1c]/70">Longitud</span>
                            <input type="number" step="any" value={draft.lng} onChange={(event) => setDraft((current) => ({ ...current, lng: event.target.value }))} className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                        </label>
                    </div>
                    {validCoords && OUTSIDE_CAICEDONIA(lat, lng) && <p className="text-xs text-[#b45309]">Esta coordenada está fuera del área de Caicedonia. Revísala antes de guardar.</p>}
                    <label className="flex flex-col gap-1 text-xs"><span className="text-[#3b2a1c]/70">Motivo (opcional)</span>
                        <input type="text" maxLength={300} value={draft.motivo} onChange={(event) => setDraft((current) => ({ ...current, motivo: event.target.value }))} placeholder="Ej.: el local cambió de dirección" className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60" />
                    </label>
                    {status && <p role="status" className={`text-xs ${status === "Ubicación guardada." ? "text-[#166534]" : "text-[#b91c1c]"}`}>{status}</p>}
                    <button type="button" disabled={!validCoords || update.isPending} onClick={() => update.mutate({ id: selected.id, lat, lng, motivo: draft.motivo.trim() || undefined })} className="rounded-full bg-[#b45309] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50">{update.isPending ? "Guardando…" : "Guardar ubicación"}</button>
                </div>
            )}
        </section>
    );
}
