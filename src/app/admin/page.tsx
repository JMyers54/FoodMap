import type { Metadata } from "next";

import { AdminGate } from "@domain/community/moderation/presentation/components/admin-gate";
import { ModerationPanel } from "@domain/community/moderation/presentation/components/moderation-panel";

/** Sin índice y sin enlaces desde la app: solo se abre escribiendo la URL. */
export const metadata: Metadata = {
    title: "FoodMap",
    robots: { index: false, follow: false },
};

export default function AdminPage() {
    return (
        <AdminGate>
            <ModerationPanel />
        </AdminGate>
    );
}
