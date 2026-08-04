import { initTRPC } from "@trpc/server";
import type { DepClients } from "@poc/meta/runtime";
import type { DepToken } from "@poc/meta/runtime";
import type { WorkerRouter } from "@poc/worker/router";

const t = initTRPC.create();

type GatewayDeps = { worker: DepToken<WorkerRouter> };

/** Same shape as worker: a tRPC router. Deps are typed clients from DI. */
export function createGatewayRouter(deps: DepClients<GatewayDeps>) {
  return t.router({
    health: t.procedure.query(() => ({
      ok: true as const,
      service: "gateway" as const,
    })),
    demo: t.procedure.query(async () => {
      const health = await deps.worker.health.query();
      const ping = await deps.worker.ping.query({ n: 42 });
      return {
        gateway: "ok" as const,
        worker: { health, ping },
      };
    }),
  });
}

export type GatewayRouter = ReturnType<typeof createGatewayRouter>;
