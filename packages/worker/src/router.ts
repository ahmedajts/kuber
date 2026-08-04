import { initTRPC } from "@trpc/server";
import { PingInput, PingOutput } from "@poc/contracts";

const t = initTRPC.create();

/**
 * Object-level implementation. Exporting `typeof workerRouter` lets other
 * Exporting `typeof workerRouter` lets other packages import the router type.
 */
export const workerRouter = t.router({
  ping: t.procedure.input(PingInput).query(({ input }) => {
    const result = PingOutput.parse({
      echo: `pong:${input.n}`,
      from: "worker" as const,
    });
    return result;
  }),
  health: t.procedure.query(() => ({ ok: true as const, service: "worker" as const })),
});

export type WorkerRouter = typeof workerRouter;
