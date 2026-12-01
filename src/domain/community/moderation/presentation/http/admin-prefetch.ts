import { canAdminister } from "../../business/moderation";

/**
 * Arranca la consulta de permiso en paralelo con la validación del JWT.
 * El resultado solo se usa si el `sub` del JWT coincide con el usuario validado
 * (se comprueba en `adminProcedure`), así que un token falso nunca autoriza.
 */
export function startAdminPrefetch(userId: string | null): Promise<boolean> | null {
    return userId ? canAdminister(userId).catch(() => false) : null;
}
