/**
 * Persistencia offline (F4-03): zona elegida, restaurantes descargados y progreso.
 * IndexedDB native para no añadir dependencias; se borra junto a la caché al
 * cerrar sesión, porque los datos descargados pertenecen a esa cuenta.
 */
const DB_NAME = "foodmap-offline";
const DB_VERSION = 1;

export type OfflineZone = {
    id: string;
    lat: number;
    lng: number;
    radiusM: number;
    updatedAt: number;
};

export type OfflineRestaurant = {
    id: string;
    name: string;
    type: string;
    cuisines: string[];
    verified: boolean;
    lat: number;
    lng: number;
    distanceM: number;
};

type StoredRestaurant = OfflineRestaurant & { zoneId: string };

export type DownloadProgress = {
    zoneId: string;
    done: number;
    total: number | null;
    status: "downloading" | "paused" | "done" | "error";
    updatedAt: number;
};

/** ID estable de la zona: permite reanudar la descarga aunque se recargue la página. */
export function zoneIdOf(zone: { lat: number; lng: number; radiusM: number }): string {
    return `${zone.lat.toFixed(4)}-${zone.lng.toFixed(4)}-${zone.radiusM}`;
}

function fromRequest<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function fromTransaction(transaction: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB no disponible"));
            return;
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains("zones")) {
                db.createObjectStore("zones", { keyPath: "id" });
            }
            if (!db.objectStoreNames.contains("restaurants")) {
                const store = db.createObjectStore("restaurants", {
                    keyPath: ["zoneId", "id"],
                });
                store.createIndex("zoneId", "zoneId");
            }
            if (!db.objectStoreNames.contains("progress")) {
                db.createObjectStore("progress", { keyPath: "zoneId" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export async function saveZone(zone: OfflineZone): Promise<void> {
    const db = await openDb();
    try {
        const transaction = db.transaction("zones", "readwrite");
        transaction.objectStore("zones").put(zone);
        await fromTransaction(transaction);
    } finally {
        db.close();
    }
}

export async function listZones(): Promise<OfflineZone[]> {
    const db = await openDb();
    try {
        const transaction = db.transaction("zones", "readonly");
        const zones = await fromRequest<OfflineZone[]>(
            transaction.objectStore("zones").getAll() as IDBRequest<OfflineZone[]>,
        );
        return zones.sort((a, b) => b.updatedAt - a.updatedAt);
    } finally {
        db.close();
    }
}

export async function latestZone(): Promise<OfflineZone | null> {
    return (await listZones())[0] ?? null;
}

export async function storeRestaurants(
    zoneId: string,
    restaurants: OfflineRestaurant[],
): Promise<void> {
    if (!restaurants.length) return;
    const db = await openDb();
    try {
        const transaction = db.transaction("restaurants", "readwrite");
        const store = transaction.objectStore("restaurants");
        for (const restaurant of restaurants) {
            store.put({ ...restaurant, zoneId } satisfies StoredRestaurant);
        }
        await fromTransaction(transaction);
    } finally {
        db.close();
    }
}

export async function zoneRestaurants(zoneId: string): Promise<OfflineRestaurant[]> {
    const db = await openDb();
    try {
        const transaction = db.transaction("restaurants", "readonly");
        const index = transaction.objectStore("restaurants").index("zoneId");
        const rows = await fromRequest<StoredRestaurant[]>(
            index.getAll(zoneId) as IDBRequest<StoredRestaurant[]>,
        );
        return rows.map((row) => ({
            id: row.id,
            name: row.name,
            type: row.type,
            cuisines: row.cuisines,
            verified: row.verified,
            lat: row.lat,
            lng: row.lng,
            distanceM: row.distanceM,
        }));
    } finally {
        db.close();
    }
}

export async function saveProgress(progress: DownloadProgress): Promise<void> {
    const db = await openDb();
    try {
        const transaction = db.transaction("progress", "readwrite");
        transaction.objectStore("progress").put(progress);
        await fromTransaction(transaction);
    } finally {
        db.close();
    }
}

export async function getProgress(zoneId: string): Promise<DownloadProgress | null> {
    const db = await openDb();
    try {
        const transaction = db.transaction("progress", "readonly");
        return await fromRequest<DownloadProgress | null>(
            transaction.objectStore("progress").get(zoneId) as IDBRequest<DownloadProgress | null>,
        );
    } finally {
        db.close();
    }
}

export async function deleteZone(zoneId: string): Promise<void> {
    const db = await openDb();
    try {
        const transaction = db.transaction(["zones", "restaurants", "progress"], "readwrite");
        transaction.objectStore("zones").delete(zoneId);
        transaction.objectStore("progress").delete(zoneId);
        const index = transaction.objectStore("restaurants").index("zoneId");
        const cursorRequest = index.openCursor(IDBKeyRange.only(zoneId));
        cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            cursor.delete();
            cursor.continue();
        };
        await fromTransaction(transaction);
    } finally {
        db.close();
    }
}

export async function clearOfflineDatabase(): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    await new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase(DB_NAME);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
    });
}
