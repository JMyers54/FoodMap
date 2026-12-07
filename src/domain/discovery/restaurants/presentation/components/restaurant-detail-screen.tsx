"use client";

import Link from "next/link";
import { useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { useAuth } from "@/shared/auth/provider";

import { categoryOf } from "@/shared/food-categories";
import { HowToGetThere } from "./how-to-get-there";

export function RestaurantDetailScreen({ id }: { id: string }) {
    const { m } = useI18n();
    const { user } = useAuth();
    const utils = trpc.useUtils();
    const detail = trpc.restaurants.byId.useQuery({ id });
    const ratingSummary = trpc.ratings.summary.useQuery({ restauranteId: id });
    const myRating = trpc.ratings.my.useQuery(
        { restauranteId: id },
        { enabled: !!user },
    );
    const reviewsQuery = trpc.reviews.list.useQuery({ restauranteId: id });
    const photosQuery = trpc.restaurants.photos.useQuery({ restauranteId: id });
    const [reviewText, setReviewText] = useState("");
    const [reviewStatus, setReviewStatus] = useState<{ ok: boolean; text: string } | null>(null);
    const [editingReview, setEditingReview] = useState(false);
    const setRating = trpc.ratings.set.useMutation({
        onSuccess: () => {
            void utils.ratings.summary.invalidate({ restauranteId: id });
            void utils.ratings.my.invalidate({ restauranteId: id });
        },
        onError: () => {
            // silencioso: el botón vuelve a habilitarse
        },
    });
    const createReview = trpc.reviews.create.useMutation({
        onSuccess: () => {
            setReviewStatus({ ok: true, text: m.review?.sent ?? (m.review?.saved ?? "Reseña guardada") });
            setEditingReview(false);
            void utils.reviews.list.invalidate({ restauranteId: id });
        },
        onError: (e) => {
            setReviewStatus({ ok: false, text: e.message || (m.review?.error ?? "No se pudo publicar") });
        },
    });
    const [showReport, setShowReport] = useState(false);
    const [motivo, setMotivo] = useState("");
    const [reportStatus, setReportStatus] = useState<{ ok: boolean; text: string } | null>(null);
    const [shareStatus, setShareStatus] = useState<string | null>(null);
    const report = trpc.reports.create.useMutation({
        onSuccess: () => {
            setReportStatus({ ok: true, text: m.report.sent });
            setMotivo("");
            setShowReport(false);
        },
        onError: () => {
            setReportStatus({ ok: false, text: m.report.error });
        },
    });

    if (detail.isPending) {
        return <main className="min-h-dvh bg-[#f6e7cc] p-6 text-sm text-[#3b2a1c]/65">{m.detail.loading}</main>;
    }
    if (detail.isError) {
        return (
            <main className="min-h-dvh bg-[#f6e7cc] p-6 text-sm text-[#b91c1c]" role="alert">
                {m.detail.error}
            </main>
        );
    }
    if (!detail.data) {
        return <main className="min-h-dvh bg-[#f6e7cc] p-6 text-sm text-[#3b2a1c]/65">{m.detail.notFound}</main>;
    }

    const restaurant = detail.data;
    const category = m.categories[categoryOf(restaurant)];
    const cuisines = restaurant.cuisines.filter(Boolean).join(", ");
    const websiteHref = restaurant.website?.startsWith("http")
        ? restaurant.website
        : `https://${restaurant.website}`;
    const hasContact = Boolean(restaurant.address || restaurant.phone || restaurant.website);

    const handleShare = async () => {
        const url = typeof window !== "undefined" ? window.location.href : "";
        const title = restaurant.name;
        const text = m.share?.message?.replace("{name}", restaurant.name) ?? `Mira ${restaurant.name} en FoodMap`;
        try {
            if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                await navigator.share({ title, text, url });
                return;
            }
            if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
                setShareStatus(m.share?.copied ?? "Enlace copiado");
                window.setTimeout(() => setShareStatus(null), 2500);
                return;
            }
            setShareStatus(m.share?.copyFailed ?? "No se pudo compartir");
            window.setTimeout(() => setShareStatus(null), 2500);
        } catch {
            // cancelado o no disponible
        }
    };

    return (
        <main className="min-h-dvh bg-[#f6e7cc] px-4 pb-12 pt-5 text-[#2b1a10]">
            <div className="mx-auto max-w-lg">
                <Link
                    href="/"
                    className="mb-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#b45309]/35 bg-white/70 px-4 py-3 text-sm font-semibold text-[#b45309] shadow-sm transition-colors hover:bg-[#b45309]/10 active:bg-[#b45309]/15 sm:w-auto sm:min-w-[10rem]"
                >
                    <span aria-hidden="true">←</span>
                    <span>{m.detail.back}</span>
                </Link>
                <header className="mt-5 rounded-2xl bg-[#f2dfbe] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/60">
                        {m.detail.title}
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold leading-tight text-[#2b1a10]">{restaurant.name}</h1>
                    <p className="mt-1 text-sm font-medium text-[#b45309]">{category}</p>
                    {restaurant.verified && (
                        <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-[#1b5e20]/15 px-2 py-1 text-xs font-semibold text-[#1b5e20]">
                            ✓ {m.detail.verified}
                        </span>
                    )}
                    {cuisines && <p className="mt-2 text-xs text-[#3b2a1c]/65">{cuisines}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleShare}
                            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8]"
                        >
                            {m.share?.button ?? "Compartir"}
                        </button>
                        {shareStatus && <span className="text-xs text-[#166534]" role="status">{shareStatus}</span>}
                    </div>
                </header>

            {photosQuery.isSuccess && photosQuery.data.length > 0 && (
                <section className="mt-5 rounded-2xl bg-[#f2dfbe] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/60">Fotos</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {photosQuery.data.map((p) => (
                            <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-[#e9d8b6]">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={p.url} alt={`Foto de ${restaurant.name}`} loading="lazy" className="h-32 w-full object-cover transition-transform hover:scale-[1.02]" referrerPolicy="no-referrer" />
                            </a>
                        ))}
                    </div>
                </section>
            )}

            <section className="mt-5 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                <p className="text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                    {m.rating?.title ?? "Calificación"}
                </p>
                {ratingSummary.isPending && (
                    <p className="mt-1 text-xs text-[#3b2a1c]/65">{m.detail.loading}</p>
                )}
                {ratingSummary.isSuccess && (
                    <div className="mt-1">
                        {ratingSummary.data.promedio != null ? (
                            <p className="text-[#3b2a1c]/90">
                                <span className="text-lg font-semibold text-[#b45309]">
                                    ★ {ratingSummary.data.promedio.toFixed(1)}
                                </span>{" "}
                                <span className="text-xs text-[#3b2a1c]/65">
                                    ({ratingSummary.data.cantidad} {ratingSummary.data.cantidad === 1 ? "calificación" : "calificaciones"})
                                </span>
                            </p>
                        ) : (
                            <p className="text-xs text-[#3b2a1c]/65">{m.rating?.none ?? "Sin calificaciones"}</p>
                        )}
                    </div>
                )}
                {user && (
                    <div className="mt-3">
                        {myRating.data?.valor ? (
                            <p className="mb-2 text-xs text-[#3b2a1c]/70">
                                {m.rating?.yourRating ?? "Tu calificación"}: <span className="font-semibold">{myRating.data.valor} ★</span>
                            </p>
                        ) : null}
                        <p className="mb-1 text-[11px] text-[#3b2a1c]/60">
                            {myRating.data?.valor ? (m.rating?.change ?? "Cambiar calificación") : (m.rating?.ratePrompt ?? "Califica este lugar")}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {[1, 2, 3, 4, 5].map((v) => (
                                <button
                                    key={v}
                                    type="button"
                                    disabled={setRating.isPending}
                                    onClick={() => setRating.mutate({ restauranteId: id, valor: v })}
                                    className={`min-w-[2.5rem] rounded-full px-3 py-2 text-sm font-semibold transition-colors ${
                                        myRating.data?.valor === v
                                            ? "bg-[#b45309] text-white"
                                            : "border border-[#b45309]/40 bg-white/60 text-[#b45309] hover:bg-[#b45309]/10"
                                    } disabled:opacity-50`}
                                    aria-label={`${m.rating?.sendRating ?? "Enviar calificación"}: ${v}`}
                                >
                                    {v} ★
                                </button>
                            ))}
                        </div>
                        {setRating.isPending && (
                            <p className="mt-2 text-[11px] text-[#3b2a1c]/60">{m.detail.loading}</p>
                        )}
                        {setRating.isError && (
                            <p role="alert" className="mt-2 text-[11px] text-[#b91c1c]">
                                {m.rating?.saveError ?? "No se pudo guardar la calificación"}
                            </p>
                        )}
                        {!setRating.isPending && !setRating.isError && (
                            <p className="mt-2 text-[11px] text-[#3b2a1c]/50">{m.rating?.sendRating ?? "Enviar calificación"}</p>
                        )}
                    </div>
                )}
                {!user && <p className="mt-2 text-xs text-[#3b2a1c]/65">{m.account.signInPrompt}</p>}
            </section>

            <section className="mt-3 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                {hasContact ? (
                    <dl className="space-y-3">
                        {restaurant.address && (
                            <div>
                                <dt className="text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                                    {m.detail.address}
                                </dt>
                                <dd className="mt-0.5 text-[#3b2a1c]/80">{restaurant.address}</dd>
                            </div>
                        )}
                        {restaurant.phone && (
                            <div>
                                <dt className="text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                                    {m.detail.phone}
                                </dt>
                                <dd className="mt-0.5">
                                    <a
                                        href={`tel:${restaurant.phone}`}
                                        className="inline-flex min-h-11 items-center rounded-full bg-[#b45309] px-4 py-2 text-sm font-semibold text-[#fff7e8]"
                                    >
                                        {restaurant.phone}
                                    </a>
                                </dd>
                            </div>
                        )}
                        {restaurant.website && websiteHref && (
                            <div>
                                <dt className="text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                                    {m.detail.website}
                                </dt>
                                <dd className="mt-0.5">
                                    <a
                                        href={websiteHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="break-all text-[#b45309] underline"
                                    >
                                        {restaurant.website}
                                    </a>
                                </dd>
                            </div>
                        )}
                    </dl>
                ) : (
                    <p className="text-xs text-[#3b2a1c]/65">{m.detail.noContact}</p>
                )}
            </section>

            <section className="mt-3 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/60">
                    {m.detail.hours}
                </p>
                {restaurant.hoursText ? (
                    <ul className="mt-2 space-y-1 text-[#3b2a1c]/85">
                        {Object.entries(restaurant.hoursText).map(([day, val]) => (
                            <li key={day} className="flex justify-between gap-2 text-xs">
                                <span className="font-medium capitalize text-[#3b2a1c]/70">{day}</span>
                                <span>{String(val)}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-1 text-[#3b2a1c]/80">{m.detail.hoursUnavailable}</p>
                )}
            </section>



            <section className="mt-3 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/60">
                    {m.review?.title ?? "Reseñas"}
                </p>
                <p className="mt-1 text-xs text-[#3b2a1c]/60">
                    {m.review?.hint ?? "Opiniones de la comunidad (no afectan el ranking)."}
                </p>
                {reviewsQuery.isPending && <p className="mt-2 text-xs text-[#3b2a1c]/65">{m.detail.loading}</p>}
                {reviewsQuery.isSuccess && reviewsQuery.data.length === 0 && (
                    <p className="mt-2 text-xs text-[#3b2a1c]/60">{m.review?.empty ?? "Aún no hay reseñas."}</p>
                )}
                {reviewsQuery.isSuccess && reviewsQuery.data.length > 0 && (() => {
                    const myReview = user ? reviewsQuery.data.find((r) => r.usuario_id === user.id) : undefined;
                    const others = user ? reviewsQuery.data.filter((r) => r.usuario_id !== user.id) : reviewsQuery.data;
                    return (
                        <>
                            {myReview && !editingReview && (
                                <div className="mt-3 rounded-xl border border-[#b45309]/30 bg-white/70 p-3 text-xs text-[#3b2a1c]/90">
                                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#b45309]">
                                        {m.review?.yourReview ?? "Tu reseña"}
                                    </p>
                                    <p className="whitespace-pre-wrap">{myReview.texto}</p>
                                    <p className="mt-1 text-[10px] text-[#3b2a1c]/45">
                                        {new Date(myReview.creado_en).toLocaleString()}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setReviewText(myReview.texto);
                                            setReviewStatus(null);
                                            setEditingReview(true);
                                        }}
                                        className="mt-2 text-xs font-semibold text-[#b45309] underline"
                                    >
                                        {m.review?.edit ?? "Editar reseña"}
                                    </button>
                                </div>
                            )}
                            {others.length > 0 && (
                                <ul className="mt-3 space-y-2">
                                    {others.map((r) => (
                                        <li key={r.id} className="rounded-xl bg-white/60 p-3 text-xs text-[#3b2a1c]/85">
                                            <p className="whitespace-pre-wrap">{r.texto}</p>
                                            <p className="mt-1 text-[10px] text-[#3b2a1c]/45">
                                                {new Date(r.creado_en).toLocaleString()}
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    );
                })()}
                {user && (editingReview || !reviewsQuery.data?.some((r) => r.usuario_id === user.id)) && (
                    <div className="mt-3 space-y-2 border-t border-[#b45309]/15 pt-3">
                        <label className="block text-xs text-[#3b2a1c]/70">
                            {m.review?.label ?? "Tu reseña (10–1000 caracteres)"}
                            <textarea
                                value={reviewText}
                                onChange={(e) => {
                                    setReviewText(e.target.value);
                                    setReviewStatus(null);
                                }}
                                rows={3}
                                maxLength={1000}
                                placeholder={m.review?.placeholder ?? "Cuéntale a la comunidad cómo te fue…"}
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white/90 px-3 py-2 text-sm text-[#2b1a10] outline-none placeholder:text-[#3b2a1c]/40 focus:border-[#b45309]/60 focus:ring-2 focus:ring-[#b45309]/20"
                            />
                        </label>
                        {reviewStatus && (
                            <p className={`text-xs ${reviewStatus.ok ? "text-[#166534]" : "text-[#b91c1c]"}`}>
                                {reviewStatus.text}
                            </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                disabled={reviewText.trim().length < 10 || createReview.isPending}
                                onClick={() =>
                                    createReview.mutate({ restauranteId: id, texto: reviewText })
                                }
                                className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8] disabled:opacity-50"
                            >
                                {createReview.isPending ? "..." : (m.review?.submit ?? "Publicar reseña")}
                            </button>
                            {editingReview && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingReview(false);
                                        setReviewText("");
                                        setReviewStatus(null);
                                    }}
                                    className="rounded-full border border-[#b45309]/40 px-4 py-2 text-xs font-semibold text-[#b45309]"
                                >
                                    {m.review?.cancel ?? "Cancelar"}
                                </button>
                            )}
                        </div>
                    </div>
                )}
                {user && !editingReview && reviewsQuery.isSuccess && reviewsQuery.data.some((r) => r.usuario_id === user.id) && (
                    <p className="mt-3 text-[11px] text-[#3b2a1c]/50">{m.review?.onePerPlace ?? "Puedes editar tu reseña desde el bloque de arriba."}</p>
                )}
                {!user && (
                    <p className="mt-3 text-xs text-[#3b2a1c]/65">{m.account.signInPrompt}</p>
                )}
            </section>

            <HowToGetThere name={restaurant.name} lat={restaurant.lat} lng={restaurant.lng} />

            <section className="mt-3 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                <button
                    type="button"
                    onClick={() => {
                        setShowReport((v) => !v);
                        setReportStatus(null);
                    }}
                    className="text-xs font-semibold text-[#b45309] underline decoration-transparent hover:decoration-current"
                >
                    {m.report.button}
                </button>
                {showReport && (
                    <div className="mt-3 space-y-2">
                        <label className="block text-xs text-[#3b2a1c]/70">
                            {m.report.motivo}
                            <textarea
                                value={motivo}
                                onChange={(e) => setMotivo(e.target.value)}
                                rows={3}
                                maxLength={500}
                                placeholder={m.report.placeholder}
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white/90 px-3 py-2 text-sm text-[#2b1a10] outline-none placeholder:text-[#3b2a1c]/40 focus:border-[#b45309]/60 focus:ring-2 focus:ring-[#b45309]/20"
                            />
                        </label>
                        {reportStatus && (
                            <p className={`text-xs ${reportStatus.ok ? "text-[#166534]" : "text-[#b91c1c]"}`}>
                                {reportStatus.text}
                            </p>
                        )}
                        <button
                            type="button"
                            disabled={motivo.trim().length < 5 || report.isPending}
                            onClick={() => report.mutate({ restaurantId: id, motivo: motivo.trim() })}
                            className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8] disabled:opacity-50"
                        >
                            {report.isPending ? "..." : m.report.send}
                        </button>
                    </div>
                )}
            </section>
            </div>
        </main>
    );
}
