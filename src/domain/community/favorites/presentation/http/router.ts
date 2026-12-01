import { deleteFavorite, getFavorites, saveFavorite } from "../../business/favorites";
import { favoriteInputSchema } from "../../schema";

import { protectedProcedure, router } from "@/shared/trpc/init";

export const favoritesRouter = router({
    list: protectedProcedure.query(({ ctx }) => getFavorites(ctx.user.id)),

    add: protectedProcedure
        .input(favoriteInputSchema)
        .mutation(({ ctx, input }) => saveFavorite(ctx.user.id, input.restauranteId)),

    remove: protectedProcedure
        .input(favoriteInputSchema)
        .mutation(({ ctx, input }) => deleteFavorite(ctx.user.id, input.restauranteId)),
});
