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
    updateRestaurantDetailsAsAdmin,
    updateRestaurantDetailsAsOwner,
} from "../../business/moderation";
import { addPhotoAsAdmin, removePhotoAsAdmin } from "@/domain/discovery/restaurants/business/restaurant-photos";

import { adminProcedure } from "./admin-procedure";

import {
    createRestaurantSchema,
    DuplicateRestaurantError,
} from "@/domain/discovery/restaurants/business/create-restaurant";
import { protectedProcedure, router } from "@/shared/trpc/init";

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

    updateDetails: adminProcedure
        .input(
            z.object({
                id: z.uuid(),
                nombre: z.string().trim().min(2).max(120).optional(),
                tipo: z.string().trim().min(1).max(60).optional(),
                direccion: z.string().trim().max(200).nullable().optional(),
                telefono: z.string().trim().max(40).nullable().optional(),
                web: z.string().trim().max(200).nullable().optional(),
                horarios: z.record(z.string(), z.string().trim().max(60)).nullable().optional(),
                horariosJson: z.string().max(4000).optional(),
            }),
        )
        .mutation(async ({ input }) => {
            let horarios: Record<string, string> | null | undefined = input.horarios;
            if (input.horariosJson !== undefined) {
                const raw = input.horariosJson.trim();
                if (!raw) {
                    horarios = null;
                } else {
                    try {
                        const parsed = JSON.parse(raw) as unknown;
                        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
                            throw new Error("bad");
                        }
                        horarios = parsed as Record<string, string>;
                    } catch {
                        throw new TRPCError({ code: "BAD_REQUEST", message: "JSON de horarios inválido" });
                    }
                }
            }
            await locate(() =>
                updateRestaurantDetailsAsAdmin(input.id, {
                    nombre: input.nombre,
                    tipo: input.tipo,
                    direccion: input.direccion,
                    telefono: input.telefono,
                    web: input.web,
                    horarios,
                }),
            );
            return { ok: true };
        }),

    updateDetailsOwner: protectedProcedure
        .input(
            z.object({
                id: z.uuid(),
                nombre: z.string().trim().min(2).max(120).optional(),
                tipo: z.string().trim().min(1).max(60).optional(),
                direccion: z.string().trim().max(200).nullable().optional(),
                telefono: z.string().trim().max(40).nullable().optional(),
                web: z.string().trim().max(200).nullable().optional(),
                horarios: z.record(z.string(), z.string().trim().max(60)).nullable().optional(),
                horariosJson: z.string().max(4000).optional(),
            }),
        )
        .mutation(async ({ ctx, input }: { ctx: { user: { id: string } }; input: { id: string; nombre?: string; tipo?: string; direccion?: string | null; telefono?: string | null; web?: string | null; horarios?: Record<string, string> | null; horariosJson?: string } }) => {
            let horarios: Record<string, string> | null | undefined = input.horarios;
            if (input.horariosJson !== undefined) {
                const raw = input.horariosJson.trim();
                if (!raw) horarios = null;
                else {
                    try {
                        const parsed = JSON.parse(raw) as unknown;
                        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("bad");
                        horarios = parsed as Record<string, string>;
                    } catch {
                        throw new TRPCError({ code: "BAD_REQUEST", message: "JSON de horarios inválido" });
                    }
                }
            }
            try {
                await updateRestaurantDetailsAsOwner(input.id, ctx.user.id, {
                    nombre: input.nombre,
                    tipo: input.tipo,
                    direccion: input.direccion,
                    telefono: input.telefono,
                    web: input.web,
                    horarios,
                });
            } catch (e) {
                if (e instanceof RestaurantNotFoundError) throw new TRPCError({ code: "NOT_FOUND", message: e.message });
                throw e;
            }
            return { ok: true };
        }),

    /** F3-17: borrado definitivo; el cliente pide confirmación escribiendo el nombre. */
    deleteRestaurant: adminProcedure
        .input(z.object({ id: z.uuid(), confirmacion: z.string().trim().min(1).max(120) }))
        .mutation(({ input }) =>
            locate(() => deleteRestaurantAsAdmin(input.id, input.confirmacion)),
        ),

    addPhoto: adminProcedure
        .input(z.object({ restauranteId: z.string().uuid(), url: z.string().url().max(2000) }))
        .mutation(async ({ input }) => {
            await addPhotoAsAdmin(input.restauranteId, input.url);
            return { ok: true };
        }),

    removePhoto: adminProcedure
        .input(z.object({ restauranteId: z.string().uuid(), photoId: z.string().uuid() }))
        .mutation(async ({ input }) => {
            await removePhotoAsAdmin(input.restauranteId, input.photoId);
            return { ok: true };
        }),
});
