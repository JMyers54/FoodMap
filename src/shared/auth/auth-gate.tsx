"use client";

import type { ReactNode } from "react";

import { useI18n } from "@/shared/i18n/provider/locale-provider";

import { LoginScreen } from "./login-screen";
import { useAuth } from "./provider";

/** Acceso obligatorio: la app no se monta hasta que haya una sesión válida. */
export function AuthGate({ children }: { children: ReactNode }) {
    const { user, loading, notice } = useAuth();
    const { m } = useI18n();

    if (loading) {
        return (
            <main className="flex min-h-dvh items-center justify-center bg-[#f6e7cc] text-sm text-[#3b2a1c]/70">
                {m.results.loading}
            </main>
        );
    }

    const noticeText = notice
        ? (m.auth as unknown as Record<string, string>)[notice] ?? m.auth.error
        : null;

    return (
        <>
            {noticeText && (
                <p
                    role="status"
                    className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-xl bg-[#166534] px-4 py-3 text-center text-sm font-medium text-[#f0fdf4] shadow-lg"
                >
                    {noticeText}
                </p>
            )}
            {user ? children : <LoginScreen />}
        </>
    );
}
