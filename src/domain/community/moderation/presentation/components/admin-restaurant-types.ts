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

export const TYPE_LABELS: Record<string, string> = {
    restaurant: "Restaurante",
    cafe: "Café",
    fast_food: "Comida rápida",
    bar: "Bar",
};

export const RESTAURANT_TYPES = [
    { value: "restaurant", label: "Restaurante" },
    { value: "cafe", label: "Café" },
    { value: "fast_food", label: "Comida rápida" },
    { value: "bar", label: "Bar" },
] as const;

/** Centro aproximado de Caicedonia, usado como punto inicial del mini mapa. */
export const CAICEDONIA_CENTER = { lat: 4.3354479, lng: -75.826652 };

export const OUTSIDE_CAICEDONIA = (lat: number, lng: number) =>
    lat < 4.29 || lat > 4.381 || lng < -75.872 || lng > -75.781;

export const matchesName = (typed: string, expected: string) =>
    typed.trim().toLowerCase() === expected.trim().toLowerCase();
