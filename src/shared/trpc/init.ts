import type { User } from "@supabase/supabase-js";
import { initTRPC, TRPCError } from "@trpc/server";

export type Context = {
    user: User | null;
    /** Comprobación de admin iniciada antes de validar el JWT; solo se usa si coincide el `sub`. */
    adminPrefetch?: Promise<boolean> | null;
    adminPrefetchSub?: string | null;
};

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

/** Solo usable con sesión de Supabase Auth; el usuario llega en el contexto de la request. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
    if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Inicia sesión" });
    return next({ ctx: { ...ctx, user: ctx.user } });
});
