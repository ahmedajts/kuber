import type { ServiceRef } from "./types.js";
import type { DepToken, ServiceDefinition } from "./runtime.js";
import type { AnyRouter } from "@trpc/server";

export type ServiceOptions<M = unknown> = {
  /** Defaults to last segment of the module specifier (`@poc/worker` → `worker`). */
  id?: string;
  port: number;
  envKey?: string;
  /**
   * Wire dep slots declared by the service's `defineService({ deps })`
   * to upstream `service(import(…))` nodes.
   */
  wire?: WireFor<M>;
  /** Injected by generate / Vite — path of the bundled artifact. */
  path?: string;
};

/** Extract `deps` from `export default defineService(...)`. */
type DefaultService<M> = M extends { default: infer D } ? D : M;

type DepsOf<M> =
  DefaultService<M> extends ServiceDefinition<infer D, AnyRouter> ? D : Record<string, never>;

type WireFor<M> = {
  [K in keyof DepsOf<M>]: ServiceRef<unknown>;
};

function idFromSpecifier(specifier: string): string {
  const base = specifier.split("/").pop() ?? specifier;
  return base.replace(/\.[cm]?[jt]sx?$/, "");
}

/**
 * System-level node: `service(import("@poc/worker"), { port, wire? })`.
 *
 * Types flow from `import()`; `wire` must cover the service's `deps` tokens.
 * Transform rewrites `import()` to a string; generate bundles + boots the service.
 */
export function service<M>(
  mod: Promise<M>,
  opts: ServiceOptions<M>,
): ServiceRef<M>;
export function service<M = unknown>(
  mod: string,
  opts: ServiceOptions<M>,
): ServiceRef<M>;
export function service(
  mod: Promise<unknown> | string,
  opts: ServiceOptions,
): ServiceRef {
  if (typeof mod !== "string") {
    throw new Error(
      `service(import("…")) must be compiled by the dts CLI or @poc/meta/vite plugin`,
    );
  }

  const id = opts.id ?? idFromSpecifier(mod);
  const wire = (opts.wire ?? {}) as Record<string, ServiceRef>;

  return {
    __brand: "ServiceRef",
    id,
    entry: mod,
    path: opts.path ?? "",
    port: opts.port,
    envKey:
      opts.envKey ??
      `${id.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase()}_URL`,
    wire,
  };
}

/** @deprecated Use `service` */
export const file = service;
/** @deprecated Use ServiceOptions */
export type FileOptions<M = unknown> = ServiceOptions<M>;
