import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
    title: "FoodMap",
    description: "Encuentra restaurantes cerca de ti",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
        capable: true,
        title: "FoodMap",
        statusBarStyle: "default",
    },
};

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    themeColor: "#b45309",
};

export default function RootLayout({ children, modal }: { children: ReactNode; modal: ReactNode }) {
    return (
        <html lang="es">
            <body className="min-h-dvh bg-[#f6e7cc] text-[#2b1a10] antialiased">
                <Providers>{children}{modal}</Providers>
            </body>
        </html>
    );
}