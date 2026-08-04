import { defineService } from "@poc/meta/runtime";
import { workerRouter } from "./router.js";

export { workerRouter, type WorkerRouter } from "./router.js";

/**
 * Worker node: deps → service.
 * No graph import — only the runtime DI helper + local router.
 */
export default defineService({
  id: "worker",
  deps: {},
  create() {
    return { router: workerRouter };
  },
});
