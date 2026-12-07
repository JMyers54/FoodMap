"use client";

import type { ReactNode } from "react";

import { trpc } from "@/app/trpc";
import { useAuth } from "@/shared/auth/provider";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

/** Para quien no es administrador, la ruta no existe: ni enlace ni pista. */
export function AdminGate({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    const { m } = useI18n();
    const me = trpc.moderation.me.useQuery(undefined, {
        enabled: !!user && !loading,
        retry: false,
    });

    if (loading || (user && me.isPending)) {
        return (
            <main className="flex min-h-dvh items-center justify-center bg-[#f6e7cc] text-sm text-[#3b2a1c]/70">
                {m.admin.gateLoading}
            </main>
        );
    }

    if (me.isError) {
        return (
            <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#f6e7cc] px-6 text-center">
                <p className="text-2xl font-semibold text-[#2b1a10]">Error al comprobar acceso</p>
                <p className="text-sm text-[#3b2a1c]/70">{me.error.message}</p>
            </main>
        );
    }

    if (!user || !me.data?.admin) {
        return (
            <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#f6e7cc] px-6 text-center">
                <p className="text-2xl font-semibold text-[#2b1a10]">{m.admin.notFoundTitle}</p>
                <p className="text-sm text-[#3b2a1c]/70">{m.admin.notFoundBody}</p>
            </main>
        );
    }

    return <>{children}</>;
}
