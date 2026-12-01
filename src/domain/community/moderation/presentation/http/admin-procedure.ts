import { TRPCError } from "@trpc/server";

import { canAdminister } from "../../business/moderation";

import { protectedProcedure } from "@/shared/trpc/init";

/**
 * Toda consulta o mutación del panel pasa por aquí. Aunque alguien descubra la
 * ruta o llame a la API directamente, sin fila en public.administrador no entra.
 * La comprobación puede haberse iniciado en createContext, en paralelo con la
 * validación del JWT, pero solo se acepta si el `sub` coincide con el usuario validado.
 */
export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
    const prefetchUsable =
        ctx.adminPrefetch && ctx.adminPrefetchSub === ctx.user.id ? ctx.adminPrefetch : null;
    const allowed = prefetchUsable ? await prefetchUsable : await canAdminister(ctx.user.id);

    if (!allowed) {
        throw new TRPCError({ code: "FORBIDDEN", message: "No autorizado" });
    }
    return next({ ctx });
});
