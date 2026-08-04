import type { Plugin } from "vite";
import { injectBundlePaths, transformServiceImports } from "./transform.js";

export type DistributedViteOptions = {
  /**
   * Map service id → emitted bundle path (from `dts generate` / bundle-paths.json).
   * When set, `service(import("…"), { id })` compiles to a ServiceRef whose `path`
   * is the generated artifact.
   */
  bundlePaths?: Record<string, string>;
};

/**
 * Vite plugin: rewrite `service(import("mod"), opts)` → `service("mod", opts)` and
 * optionally inject generated `path` values from `bundlePaths`.
 */
export function distributedServicePlugin(opts: DistributedViteOptions = {}): Plugin {
  return {
    name: "poc-distributed-service",
    enforce: "pre",
    transform(code, id) {
      if (id.includes("node_modules")) return null;
      if (!code.includes("service(") && !code.includes("file(")) return null;

      let next = transformServiceImports(code) ?? code;
      if (opts.bundlePaths) {
        next = injectBundlePaths(next, opts.bundlePaths);
      }
      if (next === code) return null;
      return { code: next, map: null };
    },
  };
}

/** @deprecated Use distributedServicePlugin */
export const distributedFilePlugin = distributedServicePlugin;
