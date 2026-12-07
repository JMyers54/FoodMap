"use client";

import { useState } from "react";

import { useI18n } from "@/shared/i18n/provider/locale-provider";
import { EventsAdmin } from "@/domain/community/events/presentation/components/events-admin";

import { LocationEditor } from "./location-editor";
import { PendingQueue } from "./pending-queue";
import { RestaurantCreator } from "./restaurant-creator";
import { RestaurantDeleter } from "./restaurant-deleter";

type Tab = "pending" | "add" | "delete" | "location" | "events";

export function ModerationPanel() {
    const { m } = useI18n();
    const [tab, setTab] = useState<Tab>("pending");
    const tabs: { id: Tab; label: string }[] = [
        { id: "pending", label: m.admin.tabs.pending },
        { id: "add", label: m.admin.tabs.add },
        { id: "delete", label: m.admin.tabs.delete },
        { id: "location", label: m.admin.tabs.location },
        { id: "events", label: m.admin.tabs.events },
    ];

    return (
        <main className="min-h-dvh bg-[#f6e7cc] p-5 text-[#2b1a10] sm:p-8">
            <div className="mx-auto max-w-5xl">
                <header className="mb-6">
                    <h1 className="text-xl font-semibold">{m.admin.title}</h1>
                    <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label={m.admin.title}>
                        {tabs.map(({ id, label }) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={tab === id}
                                onClick={() => setTab(id)}
                                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                                    tab === id
                                        ? "bg-[#b45309] text-white"
                                        : "border border-[#b45309]/40 text-[#8a4409]"
                                }`}
                            >
                                {label}
                                                       </button>
                        ))}
                    </div>
                </header>

                <div role="tabpanel">
                    {tab === "pending" && <PendingQueue />}
                    {tab === "add" && <RestaurantCreator />}
                    {tab === "delete" && <RestaurantDeleter />}
                    {tab === "location" && <LocationEditor />}
                    {tab === "events" && <EventsAdmin />}
                </div>
            </div>
        </main>
    );
}
