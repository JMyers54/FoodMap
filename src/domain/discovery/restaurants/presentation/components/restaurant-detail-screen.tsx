"use client";

import Link from "next/link";
import { useState } from "react";

import { trpc } from "@/app/trpc";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

import { CATEGORY_KEYS } from "./category-key";
import { HowToGetThere } from "./how-to-get-there";

export function RestaurantDetailScreen({ id }: { id: string }) {
    const { m } = useI18n();
    const detail = trpc.restaurants.byId.useQuery({ id });
    const [showReport, setShowReport] = useState(false);
    const [motivo, setMotivo] = useState("");
    const [reportStatus, setReportStatus] = useState<{ ok: boolean; text: string } | null>(null);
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
    const category = m.categories[CATEGORY_KEYS[restaurant.type] ?? "restaurant"];
    const cuisines = restaurant.cuisines.filter(Boolean).join(", ");
    const websiteHref = restaurant.website?.startsWith("http")
        ? restaurant.website
        : `https://${restaurant.website}`;
    const hasContact = Boolean(restaurant.address || restaurant.phone || restaurant.website);

    return (
        <main className="min-h-dvh bg-[#f6e7cc] px-4 pb-12 pt-5 text-[#2b1a10]">
            <Link href="/" className="text-xs font-medium text-[#b45309]">
                ← {m.detail.back}
            </Link>

            <p className="mt-5 text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                {m.detail.title}
            </p>
            <h1 className="mt-1 text-2xl font-semibold leading-tight">{restaurant.name}</h1>
            <p className="mt-1 text-sm text-[#b45309]">{category}</p>
            {restaurant.verified && (
                <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-[#1b5e20]/15 px-2 py-1 text-xs font-semibold text-[#1b5e20]">
                    ✓ {m.detail.verified}
                </span>
            )}
            {cuisines && <p className="mt-1 text-xs text-[#3b2a1c]/65">{cuisines}</p>}

            <section className="mt-5 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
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
                                    <a href={`tel:${restaurant.phone}`} className="text-[#b45309]">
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
                <p className="text-[11px] uppercase tracking-wide text-[#3b2a1c]/65">
                    {m.detail.hours}
                </p>
                <p className="mt-1 text-[#3b2a1c]/80">
                    {restaurant.hasHours ? m.detail.hoursAvailable : m.detail.hoursUnavailable}
                </p>
            </section>

            <HowToGetThere name={restaurant.name} lat={restaurant.lat} lng={restaurant.lng} />

            <section className="mt-3 rounded-2xl bg-[#f2dfbe] p-4 text-sm">
                <button
                    type="button"
                    onClick={() => {
                        setShowReport((v) => !v);
                        setReportStatus(null);
                    }}
                    className="text-xs font-semibold text-[#b45309] underline"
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
                                className="mt-1 w-full rounded-xl border border-[#b45309]/25 bg-white px-3 py-2 text-sm outline-none focus:border-[#b45309]/60"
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
                            className="rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                            {report.isPending ? "..." : m.report.send}
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
}
