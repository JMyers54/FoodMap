"use client";

import { useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

export function EventsAdmin() {
    const { m } = useI18n();
    const utils = trpc.useUtils();
    const list = trpc.events.adminList.useQuery();
    const [name, setName] = useState("");
    const [desc, setDesc] = useState("");
    const [status, setStatus] = useState<string | null>(null);

    const create = trpc.events.create.useMutation({
        onSuccess: () => {
            setName("");
            setDesc("");
            setStatus("Evento creado.");
            void utils.events.adminList.invalidate();
            void utils.events.list.invalidate();
        },
        onError: (e) => setStatus(e.message || "No se pudo crear."),
    });

    const setActive = trpc.events.setActive.useMutation({
        onSuccess: () => {
            void utils.events.adminList.invalidate();
            void utils.events.list.invalidate();
        },
    });

    const remove = trpc.events.remove.useMutation({
        onSuccess: () => {
            void utils.events.adminList.invalidate();
            void utils.events.list.invalidate();
        },
    });

    return (
        <section className="space-y-4">
            <div className="rounded-2xl bg-[#fff7e8] p-4">
                <h2 className="text-base font-semibold">Eventos gastronómicos</h2>
                <p className="mt-1 text-xs text-[#3b2a1c]/70">Crea eventos para que los dueños de restaurantes puedan unirse.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                        <span className="text-[#3b2a1c]/70">Nombre del evento *</span>
                        <input
                            type="text"
                            maxLength={120}
                            value={name}
                            onChange={(e) => { setName(e.target.value); setStatus(null); }}
                            placeholder="Ej. BurgerMaster"
                            className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                        <span className="text-[#3b2a1c]/70">Descripción (opcional)</span>
                        <input
                            type="text"
                            maxLength={500}
                            value={desc}
                            onChange={(e) => { setDesc(e.target.value); setStatus(null); }}
                            className="rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                        />
                    </label>
                </div>
                {status && <p className="mt-2 text-xs text-[#b45309]">{status}</p>}
                <button
                    type="button"
                    disabled={create.isPending || name.trim().length < 2}
                    onClick={() => create.mutate({ nombre: name.trim(), descripcion: desc.trim() || undefined })}
                    className="mt-3 rounded-full bg-[#b45309] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                    {create.isPending ? "Creando…" : "Crear evento"}
                </button>
            </div>

            <div className="rounded-2xl bg-[#fff7e8] p-4">
                <h3 className="text-sm font-semibold">Eventos existentes</h3>
                {list.isPending && <p className="mt-2 text-xs">Cargando…</p>}
                {list.isError && <p className="mt-2 text-xs text-[#b91c1c]">No se pudieron cargar.</p>}
                {list.isSuccess && list.data.length === 0 && <p className="mt-2 text-xs text-[#3b2a1c]/60">No hay eventos.</p>}
                <ul className="mt-3 space-y-2">
                    {list.data?.map((ev) => (
                        <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold">{ev.name} {!ev.active && <span className="text-[10px] font-normal text-[#b91c1c]">(inactivo)</span>}</p>
                                <p className="text-[11px] text-[#3b2a1c]/60">{ev.participants} participante(s){ev.description ? ` · ${ev.description}` : ""}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setActive.mutate({ id: ev.id, activo: !ev.active })}
                                    className="rounded-full border border-[#b45309]/35 px-3 py-1.5 text-[11px] font-semibold text-[#8a4409]"
                                >
                                    {ev.active ? "Desactivar" : "Activar"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { if (confirm(`¿Eliminar "${ev.name}"?`)) remove.mutate({ id: ev.id }); }}
                                    className="rounded-full border border-red-300 px-3 py-1.5 text-[11px] font-semibold text-[#b91c1c]"
                                >
                                    Eliminar
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
