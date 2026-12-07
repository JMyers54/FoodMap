import { favoritesRouter } from "@/domain/community/favorites/presentation/http/router";
import { eventsRouter } from "@/domain/community/events/presentation/http/router";
import { moderationRouter } from "@/domain/community/moderation/presentation/http/router";
import { ratingsRouter } from "@/domain/community/ratings/presentation/http/router";
import { reportsRouter } from "@/domain/community/reports/presentation/http/router";
import { reviewsRouter } from "@/domain/community/reviews/presentation/http/router";
import { restaurantsRouter } from "@/domain/discovery/restaurants/presentation/http/router";
import { searchRouter } from "@/domain/discovery/search/presentation/http/router";
import { routesRouter } from "@/domain/navigation/routes/presentation/http/router";
import { router } from "@/shared/trpc/init";

export const appRouter = router({
  restaurants: restaurantsRouter,
  routes: routesRouter,
  search: searchRouter,
  favorites: favoritesRouter,
  ratings: ratingsRouter,
  reviews: reviewsRouter,
  moderation: moderationRouter,
  reports: reportsRouter,
  events: eventsRouter,
});

export type AppRouter = typeof appRouter;
