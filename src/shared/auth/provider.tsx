"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { OFFLINE_CACHE } from "@/shared/offline/cache";
import { clearOfflineDatabase } from "@/shared/offline/db";

import { supabase } from "./client";

/** Los datos guardados pertenecen a una sesión: nunca se comparten entre cuentas. */
async function clearOfflineCache() {
    try {
        if (typeof caches !== "undefined") await caches.delete(OFFLINE_CACHE);
        await clearOfflineDatabase();
    } catch {
        // Modo privado o navegador sin almacenamiento: la app sigue funcionando en línea.
    }
}

type AuthValue = {
    user: User | null;
    loading: boolean;
    /** Aviso de éxito que debe verse aunque el alta de cuenta ya haya iniciado sesión. */
    notice: string | null;
    signIn: (email: string, password: string) => Promise<string | null>;
    signUp: (email: string, password: string) => Promise<string | null>;
    recover: (email: string) => Promise<string | null>;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

/** Supabase no impone timeout: sin él el botón de acceso puede quedarse en "…" para siempre. */
function withTimeout<T>(promise: Promise<T>, ms = 15_000): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("network timeout")), ms);
    });
    return Promise.race([promise, limit]).finally(() => {
        if (timer) clearTimeout(timer);
    });
}

function messageOf(error: unknown): string {
    const text = error instanceof Error ? error.message.toLowerCase() : "";
    if (text.includes("invalid login") || text.includes("invalid credentials")) {
        return "invalidCredentials";
    }
    if (text.includes("password") && text.includes("6")) return "weakPassword";
    if (text.includes("already registered") || text.includes("already in use")) {
        return "emailInUse";
    }
    return "error";
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(null), 8_000);
        return () => clearTimeout(timer);
    }, [notice]);

    useEffect(() => {
        let active = true;

        // getSession() es local y no espera a la red: la UI se desbloquea aunque la
        // validación remota (getUser) tarde o falle por un corte del túnel.
        void withTimeout(supabase.auth.getSession())
            .then(({ data }) => {
                if (active) {
                    setUser(data.session?.user ?? null);
                    setLoading(false);
                }
            })
            .catch(() => {
                if (active) {
                    setUser(null);
                    setLoading(false);
                }
            });

        void supabase.auth
            .getUser()
            .then(({ data, error }) => {
                if (!active) return;

                if (error) {
                    // Un error de red (túnel caído) no cambia nada: se conserva la
                    // sesión local. Pero un 401/403 es definitivo: el usuario fue
                    // borrado o el token fue revocado. Dejarlo ahí haría que la UI
                    // pareciera autenticada mientras todas las API devuelven 401
                    // (y el panel de admin se quedaba entre "Cargando…" y 404).
                    const status = (error as { status?: number }).status;
                    if (status === 401 || status === 403) {
                        void supabase.auth.signOut();
                        setUser(null);
                    }
                    setLoading(false);
                    return;
                }

                if (data.user) setUser(data.user);
                setLoading(false);
            })
            .catch(() => {
                // Si la validación remota falla por red, se mantiene la sesión local.
            });

        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => {
            active = false;
            data.subscription.unsubscribe();
        };
    }, []);

    const value: AuthValue = {
        user,
        loading,
        notice,
        signIn: async (email, password) => {
            const { error } = await withTimeout(
                supabase.auth.signInWithPassword({ email, password }),
            );
            if (error) return messageOf(error);
            await clearOfflineCache();
            return null;
        },
        signUp: async (email, password) => {
            const { error } = await withTimeout(
                supabase.auth.signUp({
                    email,
                    password,
                    options: { emailRedirectTo: window.location.origin },
                }),
            );
            if (error) return messageOf(error);
            await clearOfflineCache();
            // Aviso global: con o sin sesión, el alta se ha registrado correctamente.
            setNotice("signUpSuccess");
            return null;
        },
        recover: async (email) => {
            const { error } = await withTimeout(
                supabase.auth.resetPasswordForEmail(email, {
                    redirectTo: window.location.origin,
                }),
            );
            return error ? messageOf(error) : null;
        },
        signOut: async () => {
            await supabase.auth.signOut();
            await clearOfflineCache();
            setUser(null);
        },
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
    const value = useContext(AuthContext);
    if (!value) throw new Error("useAuth debe usarse dentro de AuthProvider");
    return value;
}
