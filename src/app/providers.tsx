"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { useEffect, useState, type ReactNode } from "react";

import { AuthGate } from "@/shared/auth/auth-gate";
import { AuthProvider } from "@/shared/auth/provider";
import { getAccessToken } from "@/shared/auth/client";
import { GeolocationProvider } from "@domain/location/gps/provider/geolocation-provider";
import { LocaleProvider } from "@/shared/i18n/provider/locale-provider";

import { trpc } from "./trpc";

type ProvidersProps = {
    children: ReactNode;
};

/** Si no hay red, devuelve la última respuesta guardada por el service worker. */
const offlineFetch: typeof fetch = async (input, init) => {
    try {
        return await fetch(input, init);
    } catch (error) {
        const url =
            typeof input === "string"
                ? input
                : input instanceof URL
                    ? input.href
                    : input.url;
        const cached = await caches.match(url);
        if (cached) return cached;
        throw error;
    }
};

export function Providers({ children }: ProvidersProps) {
    const [queryClient] = useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: {
                        staleTime: 60_000,
                        retry: 1,
                    },
                },
            }),
    );

    const [trpcClient] = useState(() =>
        trpc.createClient({
            links: [
                httpBatchLink({
                    url: "/api/trpc",
                    fetch: offlineFetch,
                    headers: async () => {
                        const token = await getAccessToken();
                        return token ? { Authorization: `Bearer ${token}` } : {};
                    },
                }),
            ],
        }),
    );

    useEffect(() => {
        if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");
    }, []);

    return (
        <LocaleProvider>
            <AuthProvider>
                <AuthGate>
                    <QueryClientProvider client={queryClient}>
                        <trpc.Provider client={trpcClient} queryClient={queryClient}>
                            <GeolocationProvider>{children}</GeolocationProvider>
                        </trpc.Provider>
                    </QueryClientProvider>
                </AuthGate>
            </AuthProvider>
        </LocaleProvider>
    );
}
