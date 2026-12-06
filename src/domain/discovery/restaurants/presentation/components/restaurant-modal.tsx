"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export function RestaurantModal({ children }: { children: ReactNode }) {
    const router = useRouter();
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const frame = requestAnimationFrame(() => setShown(true));
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") router.back();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("keydown", onKey);
        };
    }, [router]);

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={() => router.back()}
            className={
                "fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-black/25 backdrop-blur-sm transition-opacity duration-200 " +
                (shown ? "opacity-100" : "opacity-0")
            }
        >
            <div
                onClick={(event) => event.stopPropagation()}
                className="mx-auto mt-12 min-h-[calc(100dvh-3rem)] w-full max-w-lg rounded-t-3xl bg-[#f6e7cc]/80 shadow-2xl backdrop-blur-md [&>main]:min-h-0! [&>main]:bg-transparent!"
            >
                {children}
            </div>
        </div>
    );
}