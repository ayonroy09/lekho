export type WorkerConfig = { key: string; base: string; model: string; missing: string | null };

export function readConfig(env: Record<string, unknown>): WorkerConfig;

export function upstreamRequest(
  config: WorkerConfig,
  input: { text: string; from?: string; to?: string; model?: string },
): {
  url: string;
  init: { method: string; headers: Record<string, string>; body: string };
};

declare const worker: {
  fetch(request: Request, env: Record<string, unknown>): Promise<Response>;
};

export default worker;
