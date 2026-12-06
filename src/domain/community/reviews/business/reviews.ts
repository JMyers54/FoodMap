import { listReviews, upsertReview, type ReviewRow } from "../data/reviews-repository";

export async function getReviews(restauranteId: string): Promise<ReviewRow[]> {
    return listReviews(restauranteId, 30);
}

export async function saveReview(userId: string, restauranteId: string, texto: string): Promise<void> {
    const t = texto.trim();
    if (t.length < 10 || t.length > 1000) {
        throw new Error("La reseña debe tener entre 10 y 1000 caracteres");
    }
    await upsertReview(userId, restauranteId, t);
}
