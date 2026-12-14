import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { DEFAULT_CACHE_TTL_MS } from "@/lib/performance";
import { TabSkeleton } from "@/components/tab-skeleton";

function RoutePendingFallback() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-4 md:max-w-5xl lg:max-w-6xl">
      <TabSkeleton />
    </div>
  );
}

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_CACHE_TTL_MS,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        retry: 0,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingMs: 0,
    defaultPendingMinMs: 0,
    defaultPendingComponent: RoutePendingFallback,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: DEFAULT_CACHE_TTL_MS,
  });

  return router;
};
