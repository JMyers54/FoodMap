import { FOOD_CATEGORIES } from "@/shared/food-categories";

/** Tipos compartidos por las pestañas de administración de restaurantes. */

export type AdminRestaurantRow = {
    id: string;
    nombre: string;
    tipo: string;
    direccion: string | null;
    lat: number;
    lng: number;
    estado: string;
    fuente: string;
    verificado: boolean;
    ubicacion_corregida_en: string | null;
};

/** Solo categorías de comida: ni cafés ni bares como tipo seleccionable. */
export const RESTAURANT_TYPES = FOOD_CATEGORIES.map((value) => ({ value, key: value }));

/** Centro aproximado de Caicedonia, usado como punto inicial del mini mapa. */
export const CAICEDONIA_CENTER = { lat: 4.3354479, lng: -75.826652 };

export const OUTSIDE_CAICEDONIA = (lat: number, lng: number) =>
    lat < 4.29 || lat > 4.381 || lng < -75.872 || lng > -75.781;

export const matchesName = (typed: string, expected: string) =>
    typed.trim().toLowerCase() === expected.trim().toLowerCase();
