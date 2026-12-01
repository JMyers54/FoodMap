import { fetchRequestHandler } from "@trpc/server/adapters/fetch";

import { startAdminPrefetch } from "@domain/community/moderation/presentation/http/admin-prefetch";
import { userFromToken } from "@/shared/auth/server";

import { appRouter } from "../router";

/** Solo lee el `sub` del JWT; NO lo usa para autorizar, solo para adelantar la consulta. */
function subjectOf(token: string | null): string | null {
    if (!token) return null;
    try {
        const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
        return typeof payload.sub === "string" ? payload.sub : null;
    } catch {
        return null;
    }
}

const handler = (req: Request) =>
    fetchRequestHandler({
        endpoint: "/api/trpc",
        req,
        router: appRouter,
        createContext: async () => {
            const header = req.headers.get("authorization") ?? "";
            const token = header.toLowerCase().startsWith("bearer ")
                ? header.slice(7).trim()
                : null;

            // Auth y BD tardan ~7 s cada una detrás del túnel. Se lanzan en paralelo;
            // el resultado de la BD se descarta si el JWT no valida o el `sub` no coincide.
            const sub = req.url.includes("/moderation.") ? subjectOf(token) : null;
            const adminPrefetch = startAdminPrefetch(sub);

            const user = await userFromToken(token);
            return { user, adminPrefetch, adminPrefetchSub: sub };
        },
    });

export { handler as GET, handler as POST };
