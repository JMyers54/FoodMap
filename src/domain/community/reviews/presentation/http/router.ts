import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { addReview, getReviews } from "../../business/reviews";
import { reviewCreateSchema } from "../../schema";

import { protectedProcedure, publicProcedure, router } from "@/shared/trpc/init";

export const reviewsRouter = router({
    list: publicProcedure
        .input(z.object({ restauranteId: z.string().uuid() }))
        .query(({ input }) => getReviews(input.restauranteId)),

    create: protectedProcedure
        .input(reviewCreateSchema)
        .mutation(async ({ ctx, input }) => {
            try {
                await addReview(ctx.user.id, input.restauranteId, input.texto);
                return { ok: true };
            } catch (error) {
                throw new TRPCError({
                    code: "BAD_REQUEST",
                    message: error instanceof Error ? error.message : "No se pudo publicar la reseña",
                });
            }
        }),
});
