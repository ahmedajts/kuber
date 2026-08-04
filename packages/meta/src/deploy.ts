import path from "node:path";
import type { DeployConfig, ServiceRef, ResolvedDeployConfig } from "./types.js";

export function deploy(config: DeployConfig): DeployConfig {
  if (!config.services?.length) {
    throw new Error("deploy({ services }) requires at least one service(import(…))");
  }
  const ids = new Set<string>();
  for (const svc of config.services) {
    if (ids.has(svc.id)) throw new Error(`duplicate service id: ${svc.id}`);
    ids.add(svc.id);
    for (const [slot, dep] of Object.entries(svc.wire)) {
      if (!config.services.some((s) => s.id === dep.id)) {
        throw new Error(
          `service "${svc.id}" wire.${slot} → "${dep.id}" is not in deploy.services`,
        );
      }
    }
  }
  return config;
}

export function resolveDeployConfig(
  config: DeployConfig,
  cwd = process.cwd(),
): ResolvedDeployConfig {
  const root = path.resolve(cwd, config.root ?? ".");
  return {
    root,
    outDir: path.resolve(root, config.outDir ?? ".distributed"),
    services: config.services,
    projectName: config.projectName ?? "distributed-ts",
  };
}

/** Dependencies first. */
export function orderServices(services: readonly ServiceRef[]): ServiceRef[] {
  const byId = new Map(services.map((s) => [s.id, s]));
  const sorted: ServiceRef[] = [];
  const visiting = new Set<string>();
  const done = new Set<string>();

  function visit(id: string) {
    if (done.has(id)) return;
    if (visiting.has(id)) throw new Error(`circular wire involving "${id}"`);
    visiting.add(id);
    const svc = byId.get(id);
    if (!svc) throw new Error(`unknown service "${id}"`);
    for (const dep of Object.values(svc.wire)) visit(dep.id);
    visiting.delete(id);
    done.add(id);
    sorted.push(svc);
  }

  for (const svc of services) visit(svc.id);
  return sorted;
}
