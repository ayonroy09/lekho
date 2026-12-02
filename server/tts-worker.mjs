/**
 * Text-to-speech proxy for লেখো, so a page can be downloaded as an audio file without the
 * provider key ever reaching the browser.
 *
 *   npx wrangler deploy server/tts-worker.mjs --name lekho-tts \
 *     --var TTS_API_KEY:"<secret>" --var TTS_MODEL:gpt-4o-mini-tts --var TTS_VOICE:alloy
 *
 * Then set NEXT_PUBLIC_TTS_PROXY to the worker URL and rebuild. Accepts POST { text, voice } and
 * answers audio/mpeg.
 */

const DEFAULT_BASE = "https://api.openai.com/v1";
const MAX_CHARS = 4000;

export function readTtsConfig(env) {
  const key = typeof env?.TTS_API_KEY === "string" ? env.TTS_API_KEY.trim() : "";
  return {
    key,
    base: (typeof env?.TTS_BASE_URL === "string" ? env.TTS_BASE_URL : DEFAULT_BASE).replace(/\/+$/, ""),
    model: typeof env?.TTS_MODEL === "string" && env.TTS_MODEL.trim() ? env.TTS_MODEL.trim() : "gpt-4o-mini-tts",
    voice: typeof env?.TTS_VOICE === "string" && env.TTS_VOICE.trim() ? env.TTS_VOICE.trim() : "alloy",
    missing: key ? null : "TTS_API_KEY",
  };
}

export function ttsUpstream(config, { text, voice }) {
  return {
    url: `${config.base}/audio/speech`,
    init: {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.key}` },
      body: JSON.stringify({
        model: config.model,
        voice: voice || config.voice,
        input: text,
        response_format: "mp3",
      }),
    },
  };
}

function cors(env) {
  return {
    "access-control-allow-origin": typeof env?.ALLOW_ORIGIN === "string" && env.ALLOW_ORIGIN ? env.ALLOW_ORIGIN : "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
  };
}

const json = (body, status, env) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...cors(env) },
  });

const worker = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, env);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "bad_json" }, 400, env);
    }

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return json({ error: "empty_text" }, 400, env);
    if (text.length > MAX_CHARS) return json({ error: "too_long", limit: MAX_CHARS }, 413, env);

    const config = readTtsConfig(env);
    if (config.missing) return json({ error: "missing_key", missing: config.missing }, 503, env);

    const upstream = ttsUpstream(config, {
      text,
      voice: typeof body?.voice === "string" ? body.voice : undefined,
    });
    let response;
    try {
      response = await fetch(upstream.url, upstream.init);
    } catch (error) {
      return json({ error: "upstream_unreachable", detail: String(error) }, 502, env);
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => `upstream ${response.status}`);
      return json({ error: "upstream_failed", detail: detail.slice(0, 300) }, 502, env);
    }
    return new Response(response.body, {
      status: 200,
      headers: { "content-type": "audio/mpeg", ...cors(env) },
    });
  },
};

export default worker;
