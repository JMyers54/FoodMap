"use client";

import { useI18n } from "@/shared/i18n/provider/locale-provider";

type HowToGetThereProps = {
    name: string;
    lat: number;
    lng: number;
};

export function HowToGetThere({ name, lat, lng }: HowToGetThereProps) {
    const { m } = useI18n();
    const geoUri = `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(name)})`;
    const webUri = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;

    return (
        <div className="mt-3 rounded-2xl bg-[#f2dfbe] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3b2a1c]/60">
                {m.filters.howToGetThere}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
                <a
                    href={geoUri}
                    className="inline-flex rounded-full bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#fff7e8] transition-colors hover:bg-[#92400e]"
                >
                    {m.filters.openInMaps}
                </a>
                <a
                    href={webUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex rounded-full border border-[#b45309]/40 bg-white/40 px-4 py-2 text-xs font-semibold text-[#b45309] transition-colors hover:bg-[#fbf1df]"
                >
                    OpenStreetMap
                </a>
            </div>
        </div>
    );
}
