/**
 * Translation proxy for লেখো. Deploy this next to the static site so the model key never reaches a
 * browser:
 *
 *   npx wrangler deploy server/translate-worker.mjs --name lekho-translate \
 *     --var TRANSLATE_API_KEY:"$(some secret source)" \
 *     --var TRANSLATE_MODEL:gpt-4o-mini
 *
 * Then set NEXT_PUBLIC_TRANSLATE_PROXY to the worker URL and rebuild the site. The worker accepts
 * POST { text, from, to } and answers { text }.
 *
 * `TRANSLATE_API_KEY`, `TRANSLATE_BASE_URL` (default OpenAI) and `TRANSLATE_MODEL` are read from
 * the worker environment only. Nothing here is bundled into the browser.
 */

const DEFAULT_BASE = "https://api.openai.com/v1";
const MAX_CHARS = 4000;

export function readConfig(env) {
  const key = typeof env?.TRANSLATE_API_KEY === "string" ? env.TRANSLATE_API_KEY.trim() : "";
  const base = (typeof env?.TRANSLATE_BASE_URL === "string" ? env.TRANSLATE_BASE_URL : DEFAULT_BASE).replace(
    /\/+$/,
    "",
  );
  const model =
    typeof env?.TRANSLATE_MODEL === "string" && env.TRANSLATE_MODEL.trim()
      ? env.TRANSLATE_MODEL.trim()
      : "gpt-4o-mini";
  return { key, base, model, missing: key ? null : "TRANSLATE_API_KEY" };
}

const LANGUAGES = { bn: "Bengali", en: "English" };

export function upstreamRequest(config, { text, from = "bn", to = "en", model }) {
  const source = LANGUAGES[from] ?? from;
  const target = LANGUAGES[to] ?? to;
  return {
    url: `${config.base}/chat/completions`,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify({
        model: model || config.model,
        temperature: 0,
        messages: [
          {
            role: "system",
            content:
              `You translate ${source} to ${target} for a document proofing tool. ` +
              "Keep every paragraph, line break, number and punctuation mark in place. " +
              "Do not explain, do not add notes, answer with the translation only.",
          },
          { role: "user", content: text },
        ],
      }),
    },
  };
}

function cors(env) {
  const origin = typeof env?.ALLOW_ORIGIN === "string" && env.ALLOW_ORIGIN ? env.ALLOW_ORIGIN : "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
  };
}

function json(body, status, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...cors(env) },
  });
}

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

    const config = readConfig(env);
    if (config.missing) {
      return json({ error: "missing_key", missing: config.missing }, 503, env);
    }

    const upstream = upstreamRequest(config, {
      text,
      from: body?.from === "en" ? "en" : "bn",
      to: body?.to === "en" ? "en" : "bn",
      model: typeof body?.model === "string" ? body.model : undefined,
    });

    let response;
    try {
      response = await fetch(upstream.url, upstream.init);
    } catch (error) {
      return json({ error: "upstream_unreachable", detail: String(error) }, 502, env);
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = payload?.error?.message ?? `upstream ${response.status}`;
      return json({ error: "upstream_failed", detail }, 502, env);
    }

    const output = payload?.choices?.[0]?.message?.content;
    if (typeof output !== "string" || !output.trim()) {
      return json({ error: "empty_translation" }, 502, env);
    }
    return json({ text: output.trim(), engine: "model", model: payload?.model ?? config.model }, 200, env);
  },
};

export default worker;
