"use client";

import { memo } from "react";
import Link from "next/link";

import type { NearbyRestaurant } from "@domain/discovery/restaurants/business/nearby-restaurants";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

import { categoryOf } from "@/shared/food-categories";

type RestaurantCardProps = {
    restaurant: NearbyRestaurant;
    onHowToGetThere?: (restaurant: NearbyRestaurant) => void;
    routeActive?: boolean;
    favorite?: boolean;
    favoriteBusy?: boolean;
    onToggleFavorite?: (restaurant: NearbyRestaurant) => void;
};

function HeartIcon({ filled }: { filled: boolean }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill={filled ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-4 w-4"
            aria-hidden="true"
        >
            <path d="M12 20s-7-4.35-7-9.5A3.5 3.5 0 0 1 12 8a3.5 3.5 0 0 1 7 2.5C19 15.65 12 20 12 20Z" />
        </svg>
    );
}

const TONES: Record<string, { from: string; to: string }> = {
    restaurant: { from: "#d9b382", to: "#8c5a2b" },
    gourmet: { from: "#c9a98b", to: "#6b4a32" },
    fast_food: { from: "#e0c27c", to: "#a7682e" },
    mexican: { from: "#d99b6c", to: "#8c4a3a" },
    pizza: { from: "#e0a76c", to: "#a1522e" },
    burger: { from: "#d4a15e", to: "#7d4a2a" },
    barbecue: { from: "#c98f68", to: "#7b3f2f" },
    empanada: { from: "#d9b06c", to: "#8a5a30" },
};

export const RestaurantCard = memo(function RestaurantCard({
    restaurant,
    onHowToGetThere,
    routeActive = false,
    favorite = false,
    favoriteBusy = false,
    onToggleFavorite,
}: RestaurantCardProps) {
    const { locale, m } = useI18n();
    const distance = new Intl.NumberFormat(locale).format(restaurant.distanceM);
    const categoryKey = categoryOf(restaurant);
    const category = m.categories[categoryKey];
    const tone = TONES[categoryKey] ?? TONES.restaurant;
    const cuisines = restaurant.cuisines.filter(Boolean).join(", ");

    return (
        <article className="relative flex items-center gap-3 rounded-2xl bg-[#f2dfbe]/70 backdrop-blur-sm p-3">
            <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-[#fff7e8]/85"
                style={{
                    backgroundImage: `linear-gradient(135deg, ${tone.from}, ${tone.to})`,
                }}
                aria-hidden="true"
            >
                {restaurant.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
                <Link
                    href={`/restaurant/${restaurant.id}`}
                    className="block truncate text-sm font-semibold text-[#2b1a10] after:absolute after:inset-0"
                >
                    {restaurant.name}
                </Link>
                <p className="mt-1 truncate text-xs text-[#3b2a1c]/65">
                    {category} · {distance} m
                </p>
                {restaurant.verified && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#1b5e20]/15 px-2 py-0.5 text-[10px] font-semibold text-[#1b5e20]">
                        ✓ {m.detail.verified}
                    </span>
                )}
                {cuisines && (
                    <p className="mt-0.5 truncate text-[11px] text-[#b45309]">{cuisines}</p>
                )}
            </div>
            {onToggleFavorite && (
                <button
                    type="button"
                    onClick={() => onToggleFavorite(restaurant)}
                    disabled={favoriteBusy}
                    aria-pressed={favorite}
                    aria-label={favorite ? m.favorites.remove : m.favorites.add}
                    className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#b45309]/50 ${
                        favorite
                            ? "border-[#b45309] bg-[#b45309] text-[#fff7e8]"
                            : "border-[#b45309]/30 bg-[#fbf1df]/60 text-[#b45309] hover:bg-[#fbf1df]"
                    }`}
                >
                    <HeartIcon filled={favorite} />
                </button>
            )}
            {onHowToGetThere && (
                <button
                    type="button"
                    onClick={() => onHowToGetThere(restaurant)}
                    aria-pressed={routeActive}
                    className={`relative z-10 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        routeActive
                            ? "bg-[#b45309] text-[#fff7e8]"
                            : "bg-[#b45309]/15 text-[#b45309] hover:bg-[#b45309]/25"
                    }`}
                >
                    {m.filters.howToGetThere}
                </button>
            )}
        </article>
    );
});
