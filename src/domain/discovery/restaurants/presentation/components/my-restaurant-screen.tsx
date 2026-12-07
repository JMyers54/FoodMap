"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { useAuth } from "@/shared/auth/provider";
import { supabase } from "@/shared/auth/client";
import {
    emptySchedule,
    scheduleFromUnknown,
    scheduleToRecord,
    ScheduleEditor,
    type ScheduleState,
} from "@/shared/restaurant-schedule/schedule-offers-editor";

type Details = { nombre: string; direccion: string; telefono: string; web: string };

export function MyRestaurantScreen() {
    const { m } = useI18n();
    const { user } = useAuth();
    const myList = trpc.restaurants.myList.useQuery(undefined, { enabled: !!user });
    const utils = trpc.useUtils();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [details, setDetails] = useState<Details>({ nombre: "", direccion: "", telefono: "", web: "" });
    const [schedule, setSchedule] = useState<ScheduleState>(emptySchedule());
    const [status, setStatus] = useState<string | null>(null);
    const [photoStatus, setPhotoStatus] = useState<string | null>(null);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const photosQuery = trpc.restaurants.photos.useQuery(
        { restauranteId: selectedId ?? "" },
        { enabled: !!selectedId },
    );

    const updateDetails = trpc.moderation.updateDetailsOwner.useMutation({
        onSuccess: () => {
            setStatus("Guardado.");
            void utils.restaurants.myList.invalidate();
        },
        onError: (e: { message?: string }) => setStatus(e.message || "Error al guardar"),
    });

    const addPhoto = trpc.restaurants.addPhoto.useMutation({
        onSuccess: () => {
            setPhotoStatus("Foto agregada.");
            if (selectedId) void utils.restaurants.photos.invalidate({ restauranteId: selectedId });
        },
        onError: (e: { message?: string }) => setPhotoStatus(e.message || "Error al agregar foto"),
    });

    const handlePhotoFile = async (file: File | null) => {
        if (!file || !selectedId || !user) return;
        if (!file.type.startsWith("image/")) {
            setPhotoStatus("Selecciona una imagen (JPG, PNG, WebP).");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setPhotoStatus("La imagen es muy grande (máximo 5 MB).");
            return;
        }
        setUploadingPhoto(true);
        setPhotoStatus(null);
        try {
            const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
            const path = `${user.id}/${selectedId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            const { error: upErr } = await supabase.storage
                .from("restaurant-photos")
                .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
            if (upErr) throw upErr;
            const { data } = supabase.storage.from("restaurant-photos").getPublicUrl(path);
            await addPhoto.mutateAsync({ restauranteId: selectedId, url: data.publicUrl });
        } catch (e) {
            const msg = e instanceof Error ? e.message : "Error al subir la foto";
            setPhotoStatus(msg);
        } finally {
            setUploadingPhoto(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const removePhoto = trpc.restaurants.removePhoto.useMutation({
        onSuccess: () => {
            if (selectedId) void utils.restaurants.photos.invalidate({ restauranteId: selectedId });
        },
    });

    if (!user) {
        return (
            <main className="min-h-dvh bg-[#f6e7cc] p-6 text-[#2b1a10]">
                <Link href="/" className="text-sm text-[#b45309] underline">
                    ← {m.detail.back}
                </Link>
                <p className="mt-4 text-sm">{m.account.signInPrompt}</p>
            </main>
        );
    }

    const selected = myList.data?.find((r) => r.id === selectedId) ?? null;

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
        <main className="min-h-dvh bg-[#f6e7cc] px-4 pb-12 pt-5 text-[#2b1a10]">
            <div className="mx-auto max-w-lg">
                <Link
                    href="/"
                    className="mb-4 inline-flex min-h-11 items-center rounded-full border border-[#b45309]/35 bg-white/70 px-4 py-2 text-sm font-semibold text-[#b45309]"
                >
                    ← {m.detail.back}
                </Link>
                <h1 className="mt-2 text-xl font-semibold">{m.account.myRestaurant ?? "Mi restaurante"}</h1>
                <p className="mt-1 text-xs text-[#3b2a1c]/70">Edita la información y horarios de tu restaurante.</p>
                {myList.isPending && <p className="mt-4 text-sm">Cargando…</p>}
                {myList.isError && <p className="mt-4 text-sm text-[#b91c1c]">No se pudo cargar.</p>}
                {myList.isSuccess && myList.data.length === 0 && (
                    <p className="mt-4 text-sm text-[#3b2a1c]/70">No tienes restaurantes registrados todavía.</p>
                )}
                {myList.isSuccess && myList.data.length > 0 && !selected && (
                    <ul className="mt-4 space-y-2">
                        {myList.data.map((r) => (
                            <li key={r.id}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedId(r.id);
                                        setStatus(null);
                                        setPhotoStatus(null);
                                        setDetails({
                                            nombre: r.name,
                                            direccion: r.address ?? "",
                                            telefono: r.phone ?? "",
                                            web: r.website ?? "",
                                        });
                                        setSchedule(scheduleFromUnknown(r.horarios));

                                    }}
                                    className="w-full rounded-2xl bg-[#fff7e8] p-4 text-left"
                                >
                                    <p className="font-semibold">{r.name}</p>
                                    <p className="text-xs text-[#3b2a1c]/60">{r.estado}</p>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {selected && (
                    <div className="mt-4 space-y-3 rounded-2xl bg-[#fff7e8] p-4">
                        <button type="button" onClick={() => setSelectedId(null)} className="text-xs text-[#b45309] underline">
                            ← Volver a la lista
                        </button>
                        <h2 className="font-semibold">{selected.name}</h2>
                        <label className="block text-xs">
                            Nombre
                            <input
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm"
                                value={details.nombre}
                                onChange={(e) => { setDetails((d) => ({ ...d, nombre: e.target.value })); setStatus(null); }}
                            />
                        </label>
                        <label className="block text-xs">
                            Dirección
                            <input
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm"
                                value={details.direccion}
                                onChange={(e) => { setDetails((d) => ({ ...d, direccion: e.target.value })); setStatus(null); }}
                            />
                        </label>
                        <label className="block text-xs">
                            Teléfono
                            <input
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm"
                                value={details.telefono}
                                onChange={(e) => { setDetails((d) => ({ ...d, telefono: e.target.value })); setStatus(null); }}
                            />
                        </label>
                        <label className="block text-xs">
                            Web
                            <input
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm"
                                value={details.web}
                                onChange={(e) => { setDetails((d) => ({ ...d, web: e.target.value })); setStatus(null); }}
                                placeholder="https://…"
                            />
                        </label>

                        <div className="rounded-2xl border border-[#b45309]/10 bg-[#fbf1df]/60 p-4">
                            <ScheduleEditor value={schedule} onChange={(next) => { setSchedule(next); setStatus(null); }} labels={scheduleLabels} />
                        </div>



                        {status && <p className="text-xs text-[#b45309]">{status}</p>}
                        <button
                            type="button"
                            disabled={updateDetails.isPending || details.nombre.trim().length < 2}
                            onClick={() =>
                                updateDetails.mutate({
                                    id: selected.id,
                                    nombre: details.nombre.trim(),
                                    direccion: details.direccion.trim() || null,
                                    telefono: details.telefono.trim() || null,
                                    web: details.web.trim() || null,
                                    horarios: scheduleToRecord(schedule) ?? null,
                                })
                            }
                            className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                            {updateDetails.isPending ? "Guardando…" : "Guardar"}
                        </button>
                        <hr className="border-[#b45309]/20" />
                        <h3 className="text-sm font-semibold">Fotos</h3>
                        <p className="text-[11px] text-[#3b2a1c]/60">
                            Sube una foto desde tu dispositivo (JPG, PNG o WebP, máx. 5 MB).
                        </p>
                        <div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/*"
                                disabled={uploadingPhoto}
                                onChange={(e) => void handlePhotoFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-[#3b2a1c]/80 file:mr-3 file:rounded-full file:border-0 file:bg-[#8a4409] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white disabled:opacity-50"
                            />
                            {uploadingPhoto && <p className="mt-1 text-xs text-[#3b2a1c]/70">Subiendo foto…</p>}
                        </div>
                        {photoStatus && <p className="text-xs text-[#b45309]">{photoStatus}</p>}
                        {photosQuery.isPending && <p className="text-xs">Cargando fotos…</p>}
                        {photosQuery.data && photosQuery.data.length > 0 && (
                            <ul className="space-y-2">
                                {photosQuery.data.map((p: { id: string; url: string }) => (
                                    <li key={p.id} className="flex items-center gap-2 rounded-xl bg-white/80 p-2">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={p.url}
                                            alt=""
                                            className="h-14 w-14 rounded-lg object-cover"
                                            referrerPolicy="no-referrer"
                                        />
                                        <a
                                            href={p.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="min-w-0 flex-1 truncate text-[10px] text-[#b45309] underline"
                                        >
                                            {p.url}
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => removePhoto.mutate({ restauranteId: selected.id, photoId: p.id })}
                                            className="text-xs text-red-700 underline"
                                        >
                                            Quitar
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}
