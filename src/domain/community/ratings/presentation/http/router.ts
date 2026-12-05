import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { getMy, getSummary, removeRating, setRating } from "../../business/ratings";
import { ratingSetSchema } from "../../schema";

import { protectedProcedure, publicProcedure, router } from "@/shared/trpc/init";

export const ratingsRouter = router({
    summary: publicProcedure
        .input(z.object({ restauranteId: z.string().uuid() }))
        .query(({ input }) => getSummary(input.restauranteId)),

    my: protectedProcedure
        .input(z.object({ restauranteId: z.string().uuid() }))
        .query(({ ctx, input }) => getMy(ctx.user.id, input.restauranteId)),

    set: protectedProcedure
        .input(ratingSetSchema)
        .mutation(async ({ ctx, input }) => {
            try {
                await setRating(ctx.user.id, input.restauranteId, input.valor);
                return { ok: true };
            } catch (error) {
                throw new TRPCError({
                    code: "BAD_REQUEST",
                    message: error instanceof Error ? error.message : "No se pudo guardar la calificación",
                });
            }
        }),

    remove: protectedProcedure
        .input(z.object({ restauranteId: z.string().uuid() }))
        .mutation(async ({ ctx, input }) => {
            await removeRating(ctx.user.id, input.restauranteId);
            return { ok: true };
        }),
});
