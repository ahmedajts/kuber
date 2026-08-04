# Distributed TypeScript POC

Each **node** is `dependencies → { router }` (tRPC). The **graph** wires ServiceRefs.
Nodes never import the graph. Runtime serves every router the same way.

## Shape

```ts
// worker
export default defineService({
  id: "worker",
  deps: {},
  create: () => ({ router: workerRouter }),
});

// gateway — same structure; deps are typed tRPC clients
export default defineService({
  id: "gateway",
  deps: { worker: dep<WorkerRouter>() },
  create: (deps) => ({ router: createGatewayRouter(deps) }),
});

// graph — composition root only
export const worker = service(import("@poc/worker"), { port: 3001 });
export const gateway = service(import("@poc/gateway"), {
  port: 3100,
  wire: { worker },
});
export default deploy({ services: [worker, gateway] });
```

## Run

```bash
pnpm setup
curl -s 'http://localhost:3100/trpc/demo'
```
