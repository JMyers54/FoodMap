import { z } from "zod";

export const reviewCreateSchema = z.object({
    restauranteId: z.string().uuid(),
    texto: z.string().trim().min(10).max(1000),
});

export type ReviewCreateInput = z.infer<typeof reviewCreateSchema>;
