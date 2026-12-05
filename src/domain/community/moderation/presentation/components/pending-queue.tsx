"use client";

import { useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { categoryOf } from "@/shared/food-categories";

export function PendingQueue() {
    const { m } = useI18n();
    const utils = trpc.useUtils();
    const pending = trpc.moderation.pending.useQuery(undefined, { retry: 1 });
    const [reasons, setReasons] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);

    const onReviewed = () => {
        setError(null);
        void utils.moderation.pending.invalidate();
    };

    const onFailed = (cause: unknown) => {
        const code = (cause as { data?: { code?: string } | null })?.data?.code;
        setError(code === "CONFLICT" ? m.admin.pending.conflict : m.admin.pending.saveError);
    };

    const approve = trpc.moderation.approve.useMutation({
        onSuccess: onReviewed,
        onError: onFailed,
    });
    const reject = trpc.moderation.reject.useMutation({
        onSuccess: onReviewed,
        onError: onFailed,
    });

    const busy = approve.isPending || reject.isPending;

    return (
        <section className="space-y-4">
            <p className="text-xs text-[#3b2a1c]/70">
                {m.admin.tabs.pending}: {pending.data?.length ?? 0}
            </p>

            <button
                type="button"
                onClick={() => void utils.moderation.pending.invalidate()}
                disabled={pending.isFetching || busy}
                className="rounded-full border border-[#b45309]/40 px-4 py-2 text-xs font-semibold text-[#8a4409] disabled:opacity-50"
            >
                {m.admin.refresh}
            </button>

            {error && (
                <p role="alert" className="rounded-xl bg-red-100 px-4 py-3 text-xs text-[#b91c1c]">
                    {error}
                </p>
            )}

            {pending.isPending && <p className="text-sm text-[#3b2a1c]/70">{m.admin.gateLoading}</p>}

            {pending.isError && (
                <p role="alert" className="text-sm text-[#b91c1c]">
                    {m.admin.pending.saveError}
                </p>
            )}

            {pending.isSuccess && pending.data.length === 0 && (
                <p className="rounded-2xl bg-[#fff7e8] p-5 text-sm text-[#3b2a1c]/70">
                    {m.admin.pending.empty}
                </p>
            )}

            {pending.data?.map((place) => {
                const reason = reasons[place.id] ?? "";
                return (
                    <article key={place.id} className="rounded-2xl bg-[#fff7e8] p-5 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="text-base font-semibold">{place.nombre}</h2>
                                <p className="mt-1 text-xs text-[#3b2a1c]/70">
                                    {m.categories[categoryOf({ type: place.tipo })]} · {place.fuente} ·{" "}
                                    {place.creado_en}
                                </p>
                            </div>
                            <span className="rounded-full bg-[#f2dfbe] px-3 py-1 text-[11px] font-semibold text-[#8a4409]">
                                Pendiente
                            </span>
                        </div>

                        <div className="mt-3 grid gap-1 text-xs text-[#3b2a1c]/80 sm:grid-cols-2">
                            <p>{place.direccion ?? "Sin dirección"}</p>
                            <p>
                                {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
                            </p>
                            {place.telefono && <p>Teléfono: {place.telefono}</p>}
                            {place.web && <p className="break-all">Web: {place.web}</p>}
                        </div>

                        <div className="mt-4 flex flex-wrap items-end gap-3">
                            <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs">
                                <span className="text-[#3b2a1c]/70">
                                    Motivo del rechazo (obligatorio)
                                </span>
                                <textarea
                                    rows={2}
                                    maxLength={300}
                                    value={reason}
                                    onChange={(event) =>
                                        setReasons((current) => ({
                                            ...current,
                                            [place.id]: event.target.value,
                                        }))
                                    }
                                    className="w-full resize-y rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-xs outline-none focus:border-[#b45309]/60"
                                    placeholder="Ej.: no pudimos confirmar que el local exista en Caicedonia"
                                />
                            </label>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => approve.mutate({ id: place.id })}
                                    className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                                >
                                    Aprobar
                                </button>
                                <button
                                    type="button"
                                    disabled={busy || reason.trim().length < 3}
                                    onClick={() =>
                                        reject.mutate({ id: place.id, motivo: reason.trim() })
                                    }
                                    className="rounded-full border border-[#b91c1c]/40 px-4 py-2 text-xs font-semibold text-[#b91c1c] disabled:opacity-50"
                                >
                                    Rechazar
                                </button>
                            </div>
                        </div>
                    </article>
                );
            })}
        </section>
    );
}
