import "server-only";

import { createHash } from "node:crypto";

import { createClient, type User } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Un solo cliente para todo el proceso. Crear uno por petición abría una
 * conexión nueva a Supabase Auth y la primera validación podía costar 7-16 s.
 * El anon key solo permite `auth.getUser`, nunca lee datos directamente:
 * las consultas de negocio las hace el servidor con `DATABASE_URL`.
 */
const supabase =
    url && anonKey
        ? createClient(url, anonKey, {
              auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

type CacheEntry = { user: User | null; at: number };

/** TTL corto: durante una sesión el navegador repite el mismo JWT en cada query. */
const TTL_MS = 60_000;
const MAX_ENTRIES = 200;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<User | null>>();

/** Valida el JWT una sola vez por token y minuto, y deduplica llamadas simultáneas. */
export async function userFromToken(token: string | null | undefined) {
    if (!token || !supabase) return null;

    // El JWT es secreto: solo se guarda su hash, nunca el token en claro.
    const key = createHash("sha256").update(token).digest("hex");

    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.user;

    const pending = inFlight.get(key);
    if (pending) return pending;

    const task = supabase.auth
        .getUser(token)
        .then(({ data, error }) => (error ? null : data.user))
        .then((user) => {
            cache.set(key, { user, at: Date.now() });
            if (cache.size > MAX_ENTRIES) {
                const oldest = cache.keys().next().value;
                if (oldest) cache.delete(oldest);
            }
            return user;
        })
        .finally(() => inFlight.delete(key));

    inFlight.set(key, task);
    return task;
}
