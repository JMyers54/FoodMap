import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
    adminCreateEvent,
    adminDeleteEvent,
    adminSetEventActive,
    EventJoinError,
    getActiveEvents,
    getEventParticipants,
    getEvents,
    getRestaurantEventIds,
    ownerJoinEvent,
    ownerLeaveEvent,
} from "../../business/events";

import { adminProcedure } from "@/domain/community/moderation/presentation/http/admin-procedure";
import { protectedProcedure, publicProcedure, router } from "@/shared/trpc/init";

export const eventsRouter = router({
    /** Lista pública: solo eventos activos (para el drawer de usuario). */
    list: publicProcedure.query(() => getActiveEvents()),

    /** Lista completa para el panel admin. */
    adminList: adminProcedure.query(() => getEvents()),

    participants: publicProcedure
        .input(z.object({ eventId: z.string().uuid() }))
        .query(({ input }) => getEventParticipants(input.eventId)),

    create: adminProcedure
        .input(
            z.object({
                nombre: z.string().trim().min(2).max(120),
                descripcion: z.string().trim().max(500).optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            try {
                return await adminCreateEvent(input, ctx.user.id);
            } catch (e) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "No se pudo crear el evento (¿nombre duplicado?)" });
            }
        }),

    setActive: adminProcedure
        .input(z.object({ id: z.string().uuid(), activo: z.boolean() }))
        .mutation(async ({ input }) => {
            try {
                await adminSetEventActive(input.id, input.activo);
                return { ok: true };
            } catch {
                throw new TRPCError({ code: "NOT_FOUND", message: "Evento no encontrado" });
            }
        }),

    remove: adminProcedure
        .input(z.object({ id: z.string().uuid() }))
        .mutation(async ({ input }) => {
            try {
                await adminDeleteEvent(input.id);
                return { ok: true };
            } catch {
                throw new TRPCError({ code: "NOT_FOUND", message: "Evento no encontrado" });
            }
        }),

    /** Eventos en los que ya participa un restaurante (para el dueño). */
    forRestaurant: protectedProcedure
        .input(z.object({ restauranteId: z.string().uuid() }))
        .query(({ input }) => getRestaurantEventIds(input.restauranteId)),

    join: protectedProcedure
        .input(z.object({ eventId: z.string().uuid(), restauranteId: z.string().uuid() }))
        .mutation(async ({ ctx, input }) => {
            try {
                await ownerJoinEvent(input.eventId, input.restauranteId, ctx.user.id);
                return { ok: true };
            } catch (e) {
                if (e instanceof EventJoinError) {
                    if (e.code === "not_owner") throw new TRPCError({ code: "FORBIDDEN", message: "No eres dueño de este restaurante" });
                    if (e.code === "inactive") throw new TRPCError({ code: "BAD_REQUEST", message: "El evento no está activo" });
                    throw new TRPCError({ code: "NOT_FOUND", message: "Evento no encontrado" });
                }
                throw e;
            }
        }),

    leave: protectedProcedure
        .input(z.object({ eventId: z.string().uuid(), restauranteId: z.string().uuid() }))
        .mutation(async ({ ctx, input }) => {
            try {
                await ownerLeaveEvent(input.eventId, input.restauranteId, ctx.user.id);
                return { ok: true };
            } catch (e) {
                if (e instanceof EventJoinError) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "No eres dueño de este restaurante" });
                }
                throw e;
            }
        }),
});
