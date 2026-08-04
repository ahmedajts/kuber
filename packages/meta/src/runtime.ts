import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import type { AnyRouter } from "@trpc/server";
import { createServer } from "node:http";
import { createHTTPHandler } from "@trpc/server/adapters/standalone";

/** Phantom token: declares a required upstream tRPC router type. */
export type DepToken<R extends AnyRouter = AnyRouter> = {
  readonly __router: R;
};

export function dep<R extends AnyRouter>(): DepToken<R> {
  return { __router: null as unknown as R };
}

export type DepClients<TDeps extends Record<string, DepToken<AnyRouter>>> = {
  [K in keyof TDeps]: ReturnType<
    typeof createTRPCProxyClient<TDeps[K]["__router"]>
  >;
};

/** Every service exposes a tRPC router; runtime serves it uniformly. */
export type ServiceInstance<R extends AnyRouter = AnyRouter> = {
  router: R;
};

export type ServiceDefinition<
  TDeps extends Record<string, DepToken<AnyRouter>> = Record<string, never>,
  TRouter extends AnyRouter = AnyRouter,
> = {
  id: string;
  deps: TDeps;
  create: (
    deps: DepClients<TDeps>,
  ) => ServiceInstance<TRouter> | Promise<ServiceInstance<TRouter>>;
};

export function defineService<
  TDeps extends Record<string, DepToken<AnyRouter>> = Record<string, never>,
  TRouter extends AnyRouter = AnyRouter,
>(
  def: ServiceDefinition<TDeps, TRouter>,
): ServiceDefinition<TDeps, TRouter> {
  return def;
}

function connect<R extends AnyRouter>(url: string) {
  return createTRPCProxyClient<R>({
    links: [
      httpBatchLink({
        url: `${url.replace(/\/$/, "")}/trpc`,
      } as never),
    ],
  });
}

function listenTrpc(router: AnyRouter, port: number, serviceId: string) {
  const trpcHandler = createHTTPHandler({
    router,
    createContext: () => ({}),
    basePath: "/trpc/",
  });

  const server = createServer((req, res) => {
    if (req.url === "/health" || req.url?.startsWith("/health?")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: serviceId }));
      return;
    }
    trpcHandler(req, res);
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`[${serviceId}] listening on http://0.0.0.0:${port} (trpc at /trpc)`);
  });
}

export type BootConfig = {
  port: number;
  /** dep slot → base URL (from compose env). */
  urls: Record<string, string>;
};

/**
 * Process entry for a node: resolve dep URLs → tRPC clients → create() → serve router.
 */
export async function boot<
  TDeps extends Record<string, DepToken<AnyRouter>>,
  TRouter extends AnyRouter,
>(service: ServiceDefinition<TDeps, TRouter>, config: BootConfig): Promise<void> {
  const clients = {} as DepClients<TDeps>;

  for (const key of Object.keys(service.deps) as (keyof TDeps & string)[]) {
    const url = config.urls[key] ?? process.env[`${key.toUpperCase()}_URL`];
    if (!url) {
      throw new Error(
        `[${service.id}] missing URL for dep "${key}" (expected env or boot.urls)`,
      );
    }
    clients[key] = connect(url) as DepClients<TDeps>[typeof key];
  }

  const { router } = await service.create(clients);
  listenTrpc(router, config.port, service.id);
}
