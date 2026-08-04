import { deploy, service } from "@poc/meta";

/**
 * System graph — composition root only.
 * Leaves (worker/gateway) never import this package.
 *
 * Each `service(import(…))` is a node; `wire` satisfies that node's `deps`
 * with upstream ServiceRefs (tRPC over the network at runtime).
 */
export const worker = service(import("@poc/worker"), {
  port: 3001,
});

export const gateway = service(import("@poc/gateway"), {
  port: 3100,
  wire: { worker },
});

export default deploy({
  projectName: "distributed-ts",
  services: [worker, gateway],
});
