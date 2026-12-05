"use client";

import { useEffect, useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { categoryOf } from "@/shared/food-categories";

import {
    matchesName,
    type AdminRestaurantRow,
} from "./admin-restaurant-types";

/** F3-17: borrado definitivo con confirmación del nombre exacto. */
export function RestaurantDeleter() {
    const { m } = useI18n();
    const utils = trpc.useUtils();
    const [text, setText] = useState("");
    const [term, setTerm] = useState("");
    const [selected, setSelected] = useState<AdminRestaurantRow | null>(null);
    const [confirmacion, setConfirmacion] = useState("");
    const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setTerm(text.trim()), 350);
        return () => clearTimeout(timer);
    }, [text]);

    const search = trpc.moderation.searchRestaurants.useQuery(
        { q: term },
        { enabled: term.length >= 2 && !selected, retry: 1 },
    );

    const remove = trpc.moderation.deleteRestaurant.useMutation({
        onSuccess: () => {
            setStatus({ text: m.admin.deleter.deleteOk, ok: true });
            setSelected(null);
            setConfirmacion("");
            setText("");
            setTerm("");
            void utils.moderation.searchRestaurants.invalidate();
        },
        onError: (error) => {
            setStatus({
                text:
                    error.data?.code === "NOT_FOUND"
                        ? m.admin.deleter.nameMismatch
                        : m.admin.deleter.deleteError,
                ok: false,
            });
        },
    });

    const confirmed = selected ? matchesName(confirmacion, selected.nombre) : false;

    return (
        <section className="space-y-4">
            <div className="rounded-2xl bg-[#fff7e8] p-5">
                <h2 className="text-base font-semibold">{m.admin.deleter.title}</h2>
                <p className="mt-1 text-xs text-[#3b2a1c]/70">
                    {m.admin.deleter.deleteHint}
                </p>
                <label className="mt-4 block text-xs font-semibold text-[#3b2a1c]/80">
                    {m.admin.deleter.searchPlaceholder}
                    <input
                        type="search"
                        value={text}
                        onChange={(event) => {
                            setText(event.target.value);
                            setStatus(null);
                        }}
                        placeholder={m.admin.deleter.searchHint}
                        className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#b45309]/60"
                    />
                </label>
            </div>

            {term.length >= 2 && search.isPending && (
                <p className="text-sm text-[#3b2a1c]/70">{m.admin.deleter.searching}</p>
            )}
            {term.length >= 2 && search.isError && (
                <p role="alert" className="text-sm text-[#b91c1c]">
                    {m.admin.pending.saveError}
                </p>
            )}
            {term.length >= 2 && search.isSuccess && search.data.length === 0 && (
                <p className="text-sm text-[#3b2a1c]/70">{m.admin.deleter.noResults}</p>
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
                                onClick={() => {
                                    setSelected(row);
                                    setConfirmacion("");
                                    setStatus(null);
                                }}
                                className="shrink-0 rounded-full border border-[#b91c1c]/40 px-3 py-1.5 text-xs font-semibold text-[#b91c1c]"
                            >
                                {m.admin.deleter.delete}
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {selected && (
                <div className="rounded-2xl border border-[#b91c1c]/30 bg-[#fff7e8] p-5">
                    <h3 className="text-base font-semibold">{m.admin.deleter.title}</h3>
                    <p className="mt-1 text-xs text-[#3b2a1c]/75">
                        {m.admin.deleter.confirmLabel(selected.nombre)}
                    </p>
                    <label className="mt-3 block text-xs">
                        <span className="text-[#3b2a1c]/70">{m.admin.deleter.confirmPlaceholder}</span>
                        <input
                            type="text"
                            value={confirmacion}
                            onChange={(event) => {
                                setConfirmacion(event.target.value);
                                setStatus(null);
                            }}
                            placeholder={selected.nombre}
                            className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 outline-none focus:border-[#b45309]/60"
                        />
                    </label>
                    {confirmacion.trim() !== "" && !confirmed && (
                        <p className="mt-2 text-[11px] text-[#b91c1c]">
                            {m.admin.deleter.nameMismatch}
                        </p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={!confirmed || remove.isPending}
                            onClick={() =>
                                remove.mutate({
                                    id: selected.id,
                                    confirmacion: confirmacion.trim(),
                                })
                            }
                            className="rounded-full bg-[#b91c1c] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                            {remove.isPending ? m.admin.deleter.deleting : m.admin.deleter.delete}
                        </button>
                        <button
                            type="button"
                            disabled={remove.isPending}
                            onClick={() => {
                                setSelected(null);
                                setConfirmacion("");
                                setStatus(null);
                            }}
                            className="rounded-full border border-[#b45309]/40 px-4 py-2 text-xs font-semibold text-[#8a4409] disabled:opacity-50"
                        >
                            {m.admin.pending.rejectCancel}
                        </button>
                    </div>
                </div>
            )}

            {status && (
                <p
                    role="status"
                    className={`rounded-xl px-4 py-3 text-xs ${status.ok ? "bg-green-100 text-[#166534]" : "bg-red-100 text-[#b91c1c]"}`}
                >
                    {status.text}
                </p>
            )}
        </section>
    );
}
