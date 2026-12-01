import { searchPlaces } from "../../business/search-places";
import { searchInputSchema } from "../../schema";

import { publicProcedure, router } from "@/shared/trpc/init";

export const searchRouter = router({
    places: publicProcedure
        .input(searchInputSchema)
        .query(({ input }) => searchPlaces(input)),
});
