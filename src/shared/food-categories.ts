/**
 * Categorías de comida de restaurante. Son las únicas que se muestran en la
 * interfaz: no hay categorías de cafés, bares ni locales similares.
 *
 * Los valores coinciden con lo que se guarda en `public.restaurante.tipo`, así
 * que se pueden usar directamente como opción de filtro o de alta.
 */
import type { Messages } from "@/shared/i18n/messages/es";

export type FoodCategory = keyof Messages["categories"];

export const FOOD_CATEGORIES = [
    "restaurant",
    "gourmet",
    "fast_food",
    "mexican",
    "pizza",
    "burger",
    "barbecue",
    "empanada",
] as const satisfies readonly FoodCategory[];

/** Valores antiguos o de cocinas que se traducen a una categoría de comida. */
export const CATEGORY_KEYS: Record<string, FoodCategory> = {
    restaurant: "restaurant",
    gourmet: "gourmet",
    fast_food: "fast_food",
    fast_food_restaurant: "fast_food",
    wings: "fast_food",
    mexican: "mexican",
    mexicana: "mexican",
    pizza: "pizza",
    burger: "burger",
    barbecue: "barbecue",
    empanada: "empanada",
    // Legado: cafés y bares se siguen mostrando como restaurantes, sin categoría propia.
    cafe: "restaurant",
    coffee_shop: "restaurant",
    bar: "restaurant",
    pub: "restaurant",
};

/** Categoría visible de un local, a partir de su tipo y, si aplica, sus cocinas. */
export function categoryOf(item: { type: string; cuisines?: string[] }): FoodCategory {
    const direct = CATEGORY_KEYS[item.type];
    if (direct && direct !== "restaurant") return direct;
    for (const cuisine of item.cuisines ?? []) {
        const derived = CATEGORY_KEYS[cuisine];
        if (derived && derived !== "restaurant") return derived;
    }
    return direct ?? "restaurant";
}
