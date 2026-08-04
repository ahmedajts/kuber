import { defineService, dep } from "@poc/meta/runtime";
import type { WorkerRouter } from "@poc/worker/router";
import { createGatewayRouter } from "./router.js";

export type { GatewayRouter } from "./router.js";

/**
 * Gateway node: same structure as worker — deps → { router }.
 * Runtime boots HTTP/tRPC; this package only defines the API.
 */
export default defineService({
  id: "gateway",
  deps: {
    worker: dep<WorkerRouter>(),
  },
  create(deps) {
    return { router: createGatewayRouter(deps) };
  },
});
