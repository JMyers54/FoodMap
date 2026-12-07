"use client";

export const DAY_KEYS = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export type DaySchedule = { open: boolean; abre: string; cierra: string };
export type ScheduleState = Record<DayKey, DaySchedule>;

export function emptySchedule(): ScheduleState {
    return {
        lun: { open: false, abre: "11:00", cierra: "22:00" },
        mar: { open: false, abre: "11:00", cierra: "22:00" },
        mie: { open: false, abre: "11:00", cierra: "22:00" },
        jue: { open: false, abre: "11:00", cierra: "22:00" },
        vie: { open: false, abre: "11:00", cierra: "22:00" },
        sab: { open: false, abre: "11:00", cierra: "22:00" },
        dom: { open: false, abre: "11:00", cierra: "22:00" },
    };
}

function parseTimeRange(value: string): { abre: string; cierra: string } | null {
    const m = value.match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
    if (!m) return null;
    return { abre: m[1].padStart(5, "0"), cierra: m[2].padStart(5, "0") };
}

export function scheduleFromUnknown(value: unknown): ScheduleState {
    const base = emptySchedule();
    if (!value || typeof value !== "object" || Array.isArray(value)) return base;
    const obj = value as Record<string, unknown>;
    for (const day of DAY_KEYS) {
        const raw = obj[day];
        if (typeof raw !== "string") continue;
        const parsed = parseTimeRange(raw);
        if (parsed) {
            base[day] = { open: true, abre: parsed.abre, cierra: parsed.cierra };
        }
    }
    return base;
}

export function scheduleToRecord(state: ScheduleState): Record<string, string> | undefined {
    const out: Record<string, string> = {};
    for (const day of DAY_KEYS) {
        const d = state[day];
        if (d.open && d.abre && d.cierra) {
            out[day] = `${d.abre}–${d.cierra}`;
        }
    }
    return Object.keys(out).length > 0 ? out : undefined;
}

type ScheduleLabels = {
    title: string;
    hint: string;
    open: string;
    closed: string;
    copyMonday: string;
    opensAt: string;
    closesAt: string;
    dayNames: Record<DayKey, string>;
};

export function ScheduleEditor({
    value,
    onChange,
    labels,
}: {
    value: ScheduleState;
    onChange: (next: ScheduleState) => void;
    labels: ScheduleLabels;
}) {
    const copyMonday = () => {
        const src = value.lun;
        onChange({
            ...value,
            mar: { ...value.mar, abre: src.abre, cierra: src.cierra },
            mie: { ...value.mie, abre: src.abre, cierra: src.cierra },
            jue: { ...value.jue, abre: src.abre, cierra: src.cierra },
            vie: { ...value.vie, abre: src.abre, cierra: src.cierra },
            sab: { ...value.sab, abre: src.abre, cierra: src.cierra },
            dom: { ...value.dom, abre: src.abre, cierra: src.cierra },
        });
    };

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-semibold text-[#3b2a1c]/80">{labels.title}</p>
                    <p className="text-[11px] text-[#3b2a1c]/60">{labels.hint}</p>
                </div>
                <button
                    type="button"
                    onClick={copyMonday}
                    className="rounded-full border border-[#b45309]/35 px-3 py-1.5 text-[11px] font-semibold text-[#8a4409]"
                >
                    {labels.copyMonday}
                </button>
            </div>
            <div className="space-y-2">
                {DAY_KEYS.map((day) => {
                    const d = value[day];
                    return (
                        <div key={day} className="grid grid-cols-[5.5rem_auto_1fr_1fr] items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-xs">
                            <label className="flex items-center gap-2 font-medium text-[#3b2a1c]/80">
                                <input
                                    type="checkbox"
                                    checked={d.open}
                                    onChange={(e) => onChange({ ...value, [day]: { ...d, open: e.target.checked } })}
                                    className="h-4 w-4 accent-[#b45309]"
                                />
                                {labels.dayNames[day]}
                            </label>
                            <span className={`text-[11px] ${d.open ? "text-[#166534]" : "text-[#3b2a1c]/45"}`}>
                                {d.open ? labels.open : labels.closed}
                            </span>
                            <label className="flex flex-col gap-0.5">
                                <span className="text-[10px] text-[#3b2a1c]/55">{labels.opensAt}</span>
                                <input
                                    type="time"
                                    value={d.abre}
                                    disabled={!d.open}
                                    onChange={(e) => onChange({ ...value, [day]: { ...d, abre: e.target.value } })}
                                    className="rounded-lg border border-[#b45309]/20 bg-white px-2 py-1.5 text-xs disabled:opacity-40"
                                />
                            </label>
                            <label className="flex flex-col gap-0.5">
                                <span className="text-[10px] text-[#3b2a1c]/55">{labels.closesAt}</span>
                                <input
                                    type="time"
                                    value={d.cierra}
                                    disabled={!d.open}
                                    onChange={(e) => onChange({ ...value, [day]: { ...d, cierra: e.target.value } })}
                                    className="rounded-lg border border-[#b45309]/20 bg-white px-2 py-1.5 text-xs disabled:opacity-40"
                                />
                            </label>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
