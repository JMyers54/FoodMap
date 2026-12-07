import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
    createRestaurant,
    createRestaurantSchema,
    DuplicateRestaurantError,
    RESTAURANT_TYPES,
} from "../../business/create-restaurant";
import { getRestaurantDetail } from "../../business/restaurant-detail";
import { getMyRestaurants } from "../../business/my-restaurants";
import { addPhotoAsOwner, getRestaurantPhotos, removePhotoAsOwner } from "../../business/restaurant-photos";
import { listNearbyRestaurants } from "../../business/nearby-restaurants";
import { listTopRatedRestaurants } from "../../business/top-rated-restaurants";

import { protectedProcedure, publicProcedure, router } from "@/shared/trpc/init";

export const restaurantsRouter = router({
    nearby: publicProcedure
        .input(
            z.object({
                lat: z.number().min(-90).max(90),
                lng: z.number().min(-180).max(180),
                radiusM: z.number().int().min(100).max(5000).default(1500),
                limit: z.number().int().min(1).max(50).default(10),
                offset: z.number().int().min(0).max(1000).default(0),
                types: z.array(z.enum(RESTAURANT_TYPES)).optional(),
                cuisines: z.array(z.string().min(1).max(40)).max(10).optional(),
                openNow: z.boolean().optional(),
            }),
        )
        .query(({ input }) => listNearbyRestaurants(input)),

    byId: publicProcedure
        .input(z.object({ id: z.uuid() }))
        .query(({ input }) => getRestaurantDetail(input.id)),

    ranking: publicProcedure
        .input(
            z.object({
                limit: z.number().int().min(1).max(50).default(20),
                type: z.enum(RESTAURANT_TYPES).optional(),
            }),
        )
        .query(({ input }) => listTopRatedRestaurants(input)),

    myList: protectedProcedure.query(({ ctx }) => getMyRestaurants(ctx.user.id)),

    photos: publicProcedure.input(z.object({ restauranteId: z.string().uuid() })).query(({ input }) => getRestaurantPhotos(input.restauranteId)),

    addPhoto: protectedProcedure
        .input(z.object({ restauranteId: z.string().uuid(), url: z.string().url().max(2000) }))
        .mutation(async ({ ctx, input }) => {
            await addPhotoAsOwner(input.restauranteId, ctx.user.id, input.url);
            return { ok: true };
        }),

    removePhoto: protectedProcedure
        .input(z.object({ restauranteId: z.string().uuid(), photoId: z.string().uuid() }))
        .mutation(async ({ ctx, input }) => {
            await removePhotoAsOwner(input.restauranteId, ctx.user.id, input.photoId);
            return { ok: true };
        }),

    create: protectedProcedure
        .input(createRestaurantSchema)
        .mutation(async ({ ctx, input }) => {
            try {
                return await createRestaurant(input, ctx.user.id);
            } catch (error) {
                if (error instanceof DuplicateRestaurantError) {
                    throw new TRPCError({ code: "CONFLICT", message: error.message });
                }
                if (error instanceof Error && error.message.includes("fuera del área")) {
                    throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
                }
                throw error;
            }
        }),
});
