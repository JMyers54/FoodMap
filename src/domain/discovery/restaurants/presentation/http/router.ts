import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
    createRestaurant,
    createRestaurantSchema,
    DuplicateRestaurantError,
    NotFoundInSourcesError,
} from "../../business/create-restaurant";
import { getRestaurantDetail } from "../../business/restaurant-detail";
import { listNearbyRestaurants } from "../../business/nearby-restaurants";

import { protectedProcedure, publicProcedure, router } from "@/shared/trpc/init";

const RESTAURANT_TYPES = ["restaurant", "cafe", "fast_food", "bar"] as const;

export const restaurantsRouter = router({
    nearby: publicProcedure
        .input(
            z.object({
                lat: z.number().min(-90).max(90),
                lng: z.number().min(-180).max(180),
                radiusM: z.number().int().min(100).max(5000).default(1500),
                limit: z.number().int().min(1).max(50).default(10),
                types: z.array(z.enum(RESTAURANT_TYPES)).optional(),
                cuisines: z.array(z.string().min(1).max(40)).max(10).optional(),
                openNow: z.boolean().optional(),
            }),
        )
        .query(({ input }) => listNearbyRestaurants(input)),

    byId: publicProcedure
        .input(z.object({ id: z.uuid() }))
        .query(({ input }) => getRestaurantDetail(input.id)),

    /** Alta de usuario: pendiente de moderación (F3-03/F3-10). */
    create: protectedProcedure
        .input(createRestaurantSchema)
        .mutation(async ({ ctx, input }) => {
            try {
                return await createRestaurant(input, ctx.user.id);
            } catch (error) {
                if (error instanceof DuplicateRestaurantError) {
                    throw new TRPCError({ code: "CONFLICT", message: error.message });
                }
                if (error instanceof NotFoundInSourcesError) {
                    throw new TRPCError({ code: "PRECONDITION_FAILED", message: error.message });
                }
                if (error instanceof Error && error.message.includes("fuera del área")) {
                    throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
                }
                throw error;
            }
        }),

    ping: publicProcedure
        .input(
            z.object({
                message: z.string().min(1),
            }),
        )
        .query(({ input }) => ({
            message: input.message,
            at: new Date().toISOString(),
        })),
});
