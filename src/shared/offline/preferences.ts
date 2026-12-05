/** F4-07: preferencias de descarga. No son datos de cuenta, viven en localStorage. */
const KEY = "foodmap-offline-prefs";

export type OfflinePreferences = {
    wifiOnly: boolean;
    chargingOnly: boolean;
};

const DEFAULT_PREFERENCES: OfflinePreferences = {
    wifiOnly: false,
    chargingOnly: false,
};

export function loadPreferences(): OfflinePreferences {
    if (typeof localStorage === "undefined") return DEFAULT_PREFERENCES;
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return DEFAULT_PREFERENCES;
        const parsed = JSON.parse(raw) as Partial<OfflinePreferences>;
        return {
            wifiOnly: parsed.wifiOnly === true,
            chargingOnly: parsed.chargingOnly === true,
        };
    } catch {
        return DEFAULT_PREFERENCES;
    }
}

export function savePreferences(preferences: OfflinePreferences): void {
    if (typeof localStorage === "undefined") return;
    try {
        localStorage.setItem(KEY, JSON.stringify(preferences));
    } catch {
        // Modo privado: las preferencias solo duran la sesión en memoria.
    }
}

type ConnectionInfo = { type?: string };

type BatteryLike = { charging: boolean };

/** Devuelve la clave i18n del requisito incumplido, o null si se puede descargar. */
export async function downloadBlockedReason(
    preferences: OfflinePreferences,
): Promise<"needWifi" | "needCharging" | null> {
    if (typeof navigator === "undefined") return null;

    const connection = (navigator as Navigator & { connection?: ConnectionInfo }).connection;
    if (
        preferences.wifiOnly &&
        connection?.type &&
        connection.type !== "wifi" &&
        connection.type !== "ethernet"
    ) {
        return "needWifi";
    }

    const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> })
        .getBattery;
    if (preferences.chargingOnly && typeof getBattery === "function") {
        try {
            const battery = await getBattery.call(navigator);
            if (!battery.charging) return "needCharging";
        } catch {
            // API no disponible: no bloqueamos la descarga por no poder comprobarlo.
        }
    }
    return null;
}
