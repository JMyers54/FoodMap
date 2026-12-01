import { z } from "zod";

export const favoriteInputSchema = z.object({
    restauranteId: z.uuid(),
});

export type FavoriteInput = z.infer<typeof favoriteInputSchema>;
