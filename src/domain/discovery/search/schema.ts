import { z } from "zod";

export const searchInputSchema = z.object({
    q: z.string().trim().min(2).max(80),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    locale: z.string().min(2).max(10).optional(),
    limit: z.number().int().min(1).max(5).default(5),
});

export type SearchInput = z.infer<typeof searchInputSchema>;

export type PlaceResult = {
    id: string;
    name: string;
    description: string;
    lat: number;
    lng: number;
    /** Categorías de comida de restaurante o 'place' (ver shared/food-categories). */
    kind: string;
};
