"use client";

import type { ReactNode } from "react";

import { useI18n } from "@/shared/i18n/provider/locale-provider";

import { LoginScreen } from "./login-screen";
import { useAuth } from "./provider";

/** Acceso obligatorio: la app no se monta hasta que haya una sesión válida. */
export function AuthGate({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    const { m } = useI18n();

    if (loading) {
        return (
            <main className="flex min-h-dvh items-center justify-center bg-[#f6e7cc] text-sm text-[#3b2a1c]/70">
                {m.results.loading}
            </main>
        );
    }

    return user ? <>{children}</> : <LoginScreen />;
}
