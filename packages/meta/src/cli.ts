#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { generate } from "./generate.js";
import { serviceImportEsbuildPlugin } from "./transform.js";
import type { DeployConfig } from "./types.js";

function usage(): never {
  console.log(`Usage:
  dts generate [deploy.ts]   Bundle service(import(…)) modules + Dockerfiles/compose
  dts up [deploy.ts]         generate, then docker compose up --build -d
  dts down [deploy.ts]       docker compose down
  dts logs [deploy.ts]       docker compose logs -f
`);
  process.exit(1);
}

/**
 * Compile deploy.ts: rewrite service(import("mod")) → service("mod") so the graph
 * loads without executing services, then import the result.
 */
async function loadDeploy(deployFile: string): Promise<{
  config: DeployConfig;
  root: string;
}> {
  const root = process.cwd();
  const abs = path.resolve(root, deployFile);
  if (!fs.existsSync(abs)) {
    throw new Error(`deploy file not found: ${abs}`);
  }

  const outDir = path.join(root, ".distributed");
  fs.mkdirSync(outDir, { recursive: true });
  const outfile = path.join(outDir, "_deploy.mjs");

  await esbuild.build({
    absWorkingDir: root,
    entryPoints: [abs],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    // Bundle workspace graph/meta so service(import()) transforms apply.
    // Leave heavy/native deps external.
    external: ["esbuild", "vite", "@trpc/client", "@trpc/server"],
    logLevel: "silent",
    plugins: [serviceImportEsbuildPlugin(root)],
  });

  const mod = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
  const config = (mod.default ?? mod.deploy) as DeployConfig | undefined;
  if (!config?.services) {
    throw new Error(`${deployFile} must default-export deploy({ services })`);
  }
  return { config, root };
}

function run(cmd: string, args: string[], cwd: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const [cmd, deployFile = "deploy.ts"] = process.argv.slice(2);
  if (!cmd || cmd === "-h" || cmd === "--help") usage();

  if (cmd === "generate") {
    const { config, root } = await loadDeploy(deployFile);
    await generate(config, root);
    return;
  }

  if (cmd === "up" || cmd === "down" || cmd === "logs") {
    const { config, root } = await loadDeploy(deployFile);
    const resolved = await generate(config, root);
    const args =
      cmd === "up"
        ? ["compose", "-f", "docker-compose.yml", "up", "--build", "-d"]
        : cmd === "down"
          ? ["compose", "-f", "docker-compose.yml", "down"]
          : ["compose", "-f", "docker-compose.yml", "logs", "-f"];
    const code = await run("docker", args, resolved.outDir);
    process.exit(code);
  }

  usage();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
