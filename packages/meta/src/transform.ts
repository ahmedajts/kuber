import fs from "node:fs/promises";
import path from "node:path";
import type { OnLoadResult, Plugin as EsbuildPlugin } from "esbuild";

/**
 * Rewrite `service(import("spec"), …)` → `service("spec", …)` so deploy graphs can
 * load without executing service modules. Same transform is used by Vite + esbuild.
 */
export function transformServiceImports(code: string): string | null {
  if (!code.includes("import(")) return null;
  if (!code.includes("service(") && !code.includes("file(")) return null;

  // Prefer `service(import(…))`; still accept legacy `file(import(…))`.
  let next = code.replace(
    /\bservice\s*\(\s*import\s*\(\s*(["'])([^"'\\]+)\1\s*\)/g,
    "service($1$2$1",
  );
  next = next.replace(
    /\bfile\s*\(\s*import\s*\(\s*(["'])([^"'\\]+)\1\s*\)/g,
    "service($1$2$1",
  );

  return next === code ? null : next;
}

/** @deprecated Use transformServiceImports */
export const transformFileImports = transformServiceImports;

/** Inject `path: "<bundle>"` into `service("…", { id: "worker", … })` option objects. */
export function injectBundlePaths(
  code: string,
  bundlePaths: Record<string, string>,
): string {
  if (!Object.keys(bundlePaths).length) return code;
  if (!code.includes("service(") && !code.includes("file(")) return code;

  return code.replace(
    /\b(?:service|file)\s*\(\s*(["'])([^"'\\]+)\1\s*,\s*\{([\s\S]*?)\}\s*\)/g,
    (full, q, _spec, body: string) => {
      const idMatch = body.match(/\bid\s*:\s*["']([^"']+)["']/);
      if (!idMatch) return full;
      const serviceId = idMatch[1]!;
      const bundlePath = bundlePaths[serviceId];
      if (!bundlePath) return full;
      if (/\bpath\s*:/.test(body)) return full;
      return `service(${q}${_spec}${q}, { path: ${q}${bundlePath}${q},${body}})`;
    },
  );
}

function workspaceSrcMap(root: string): Record<string, string> {
  return {
    "@poc/contracts": path.join(root, "packages/contracts/src/index.ts"),
    "@poc/graph": path.join(root, "packages/graph/src/index.ts"),
    "@poc/gateway": path.join(root, "packages/gateway/src/index.ts"),
    "@poc/meta": path.join(root, "packages/meta/src/index.ts"),
    "@poc/meta/runtime": path.join(root, "packages/meta/src/runtime.ts"),
    "@poc/meta/vite": path.join(root, "packages/meta/src/vite-plugin.ts"),
    "@poc/worker": path.join(root, "packages/worker/src/index.ts"),
    "@poc/worker/router": path.join(root, "packages/worker/src/router.ts"),
  };
}

/**
 * esbuild plugin: resolve workspace packages to src, transform service(import()).
 */
export function serviceImportEsbuildPlugin(
  root = process.cwd(),
  opts: { bundlePaths?: Record<string, string> } = {},
): EsbuildPlugin {
  const srcMap = workspaceSrcMap(root);
  const bundlePaths = opts.bundlePaths ?? {};

  return {
    name: "poc-service-import",
    setup(build) {
      build.onResolve({ filter: /^@poc\// }, (args) => {
        const mapped = srcMap[args.path];
        if (!mapped) return null;
        return { path: mapped, namespace: "poc-service" };
      });

      build.onResolve({ filter: /^\./ }, (args) => {
        if (args.namespace !== "poc-service" && args.namespace !== "file") {
          return null;
        }
        const importerDir =
          args.namespace === "poc-service"
            ? path.dirname(args.importer)
            : args.resolveDir;
        const resolved = path.resolve(importerDir, args.path);
        return { path: resolved, namespace: "poc-service" };
      });

      build.onLoad(
        { filter: /.*/, namespace: "poc-service" },
        async (args): Promise<OnLoadResult | null> => {
          const candidates = [
            args.path,
            args.path.replace(/\.js$/, ".ts"),
            args.path.replace(/\.jsx$/, ".tsx"),
            args.path + ".ts",
            args.path + ".js",
            path.join(args.path, "index.ts"),
          ];
          let filePath: string | undefined;
          let source: string | undefined;
          for (const c of candidates) {
            try {
              source = await fs.readFile(c, "utf8");
              filePath = c;
              break;
            } catch {
              /* try next */
            }
          }
          if (source == null || filePath == null) return null;

          let contents = transformServiceImports(source) ?? source;
          contents = injectBundlePaths(contents, bundlePaths);
          return {
            contents,
            loader: loaderFor(filePath),
            resolveDir: path.dirname(filePath),
          };
        },
      );
    },
  };
}

/** @deprecated Use serviceImportEsbuildPlugin */
export const fileImportEsbuildPlugin = serviceImportEsbuildPlugin;

function loaderFor(filePath: string): "js" | "jsx" | "ts" | "tsx" {
  if (filePath.endsWith(".tsx")) return "tsx";
  if (filePath.endsWith(".jsx")) return "jsx";
  if (
    filePath.endsWith(".ts") ||
    filePath.endsWith(".mts") ||
    filePath.endsWith(".cts")
  ) {
    return "ts";
  }
  return "js";
}
