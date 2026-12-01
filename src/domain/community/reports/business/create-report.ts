import { createReport } from "../data/reports-repository";

export type CreateReportInput = {
    restaurantId: string;
    motivo: string;
};

export async function submitReport(userId: string, input: CreateReportInput): Promise<void> {
    const motivo = input.motivo.trim();
    if (motivo.length < 5) {
        throw new Error("Motivo demasiado corto");
    }
    if (motivo.length > 500) {
        throw new Error("Motivo demasiado largo");
    }
    await createReport(input.restaurantId, userId, motivo);
}
