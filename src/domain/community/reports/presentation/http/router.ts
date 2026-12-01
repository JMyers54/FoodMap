import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { submitReport } from "../../business/create-report";

import { protectedProcedure, router } from "@/shared/trpc/init";

export const reportsRouter = router({
    create: protectedProcedure
        .input(z.object({ restaurantId: z.string().uuid(), motivo: z.string().min(5).max(500) }))
        .mutation(async ({ ctx, input }) => {
            try {
                await submitReport(ctx.user.id, {
                    restaurantId: input.restaurantId,
                    motivo: input.motivo,
                });
                return { ok: true };
            } catch (error) {
                throw new TRPCError({
                    code: "BAD_REQUEST",
                    message: error instanceof Error ? error.message : "No se pudo enviar el reporte",
                });
            }
        }),
});
