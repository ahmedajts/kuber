/**
 * Shared shapes for deployable ServiceRefs and the system graph.
 */

export type ServiceRef<T = unknown> = {
  readonly __brand: "ServiceRef";
  readonly __type?: T;
  /** Service id (compose service name, env prefix). */
  readonly id: string;
  /** Module specifier from `service(import("…"))`. */
  readonly entry: string;
  /** Generated bundle path (set by dts generate). */
  path: string;
  readonly port: number;
  readonly envKey: string;
  /**
   * Wired dependency ServiceRefs: dep slot name → upstream service.
   * Keys must match `defineService({ deps: { … } })`.
   */
  readonly wire: Readonly<Record<string, ServiceRef>>;
};

/** @deprecated Use ServiceRef */
export type FileRef<T = unknown> = ServiceRef<T>;

export type DeployConfig = {
  root?: string;
  outDir?: string;
  services: readonly ServiceRef[];
  projectName?: string;
};

export type ResolvedDeployConfig = {
  root: string;
  outDir: string;
  services: readonly ServiceRef[];
  projectName: string;
};
