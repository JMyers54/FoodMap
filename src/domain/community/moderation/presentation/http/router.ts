import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
    approveRestaurant,
    correctRestaurantLocation,
    createRestaurantAsAdmin,
    deleteRestaurantAsAdmin,
    findRestaurants,
    getPendingRestaurants,
    rejectRestaurant,
    RestaurantNotFoundError,
    ReviewConflictError,
} from "../../business/moderation";

import { adminProcedure } from "./admin-procedure";

import {
    createRestaurantSchema,
    DuplicateRestaurantError,
} from "@/domain/discovery/restaurants/business/create-restaurant";
import { router } from "@/shared/trpc/init";

async function review(action: () => Promise<void>): Promise<void> {
    try {
        await action();
    } catch (error) {
        if (error instanceof ReviewConflictError) {
            throw new TRPCError({ code: "CONFLICT", message: error.message });
        }
        throw error;
    }
}

async function locate(action: () => Promise<void>): Promise<void> {
    try {
        await action();
    } catch (error) {
        if (error instanceof RestaurantNotFoundError) {
            throw new TRPCError({ code: "NOT_FOUND", message: error.message });
        }
        throw error;
    }
}

export const moderationRouter = router({
    /** comprueba el permiso en el servidor antes de mostrar nada del panel. */
    me: adminProcedure.query(() => ({ admin: true as const })),

    pending: adminProcedure.query(() => getPendingRestaurants()),

    approve: adminProcedure
        .input(z.object({ id: z.uuid() }))
        .mutation(({ ctx, input }) =>
            review(() => approveRestaurant(input.id, ctx.user.id)),
        ),

    reject: adminProcedure
        .input(
            z.object({
                id: z.uuid(),
                motivo: z.string().trim().min(3).max(300),
            }),
        )
        .mutation(({ ctx, input }) =>
            review(() => rejectRestaurant(input.id, ctx.user.id, input.motivo)),
        ),

    /** F3-16: búsqueda en la BD propia para corregir coordenadas obsoletas. */
    searchRestaurants: adminProcedure
        .input(z.object({ q: z.string().trim().min(2).max(80) }))
        .query(({ input }) => findRestaurants(input.q)),

    updateLocation: adminProcedure
        .input(
            z.object({
                id: z.uuid(),
                lat: z.number().min(-90).max(90),
                lng: z.number().min(-180).max(180),
                motivo: z.string().trim().max(300).optional(),
            }),
        )
        .mutation(({ ctx, input }) =>
            locate(() =>
                correctRestaurantLocation(
                    input.id,
                    input.lat,
                    input.lng,
                    ctx.user.id,
                    input.motivo?.trim() || null,
                ),
            ),
        ),

    /** F3-17: alta directa del admin: aprobada, verificada y con fuente `admin`. */
    createRestaurant: adminProcedure
        .input(createRestaurantSchema)
        .mutation(async ({ ctx, input }) => {
            try {
                return await createRestaurantAsAdmin(input, ctx.user.id);
            } catch (error) {
                if (error instanceof DuplicateRestaurantError) {
                    throw new TRPCError({ code: "CONFLICT", message: error.message });
                }
                throw error;
            }
        }),

    /** F3-17: borrado definitivo; el cliente pide confirmación escribiendo el nombre. */
    deleteRestaurant: adminProcedure
        .input(z.object({ id: z.uuid(), confirmacion: z.string().trim().min(1).max(120) }))
        .mutation(({ input }) =>
            locate(() => deleteRestaurantAsAdmin(input.id, input.confirmacion)),
        ),
});
