export type TtsWorkerConfig = { key: string; base: string; model: string; voice: string; missing: string | null };

export function readTtsConfig(env: Record<string, unknown>): TtsWorkerConfig;

export function ttsUpstream(
  config: TtsWorkerConfig,
  input: { text: string; voice?: string },
): { url: string; init: { method: string; headers: Record<string, string>; body: string } };

declare const worker: {
  fetch(request: Request, env: Record<string, unknown>): Promise<Response>;
};

export default worker;
