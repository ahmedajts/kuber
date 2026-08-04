import { z } from "zod";

/** Shared Zod schemas — runtime validation on both sides of the wire. */
export const PingInput = z.object({
  n: z.number().int(),
});

export const PingOutput = z.object({
  echo: z.string(),
  from: z.literal("worker"),
});

export type PingInput = z.infer<typeof PingInput>;
export type PingOutput = z.infer<typeof PingOutput>;

/**
 * Object-level API surface of the worker service.
 * Both the tRPC router and Remote<> clients must match this shape.
 */
export type WorkerApi = {
  ping: (input: PingInput) => Promise<PingOutput>;
};
