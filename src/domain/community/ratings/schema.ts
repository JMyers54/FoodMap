import { z } from "zod";

export const ratingSetSchema = z.object({
    restauranteId: z.string().uuid(),
    valor: z.number().int().min(1).max(5),
});

export type RatingSetInput = z.infer<typeof ratingSetSchema>;
