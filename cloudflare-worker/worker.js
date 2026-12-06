/**
 * Cloudflare Worker proxy for Sujal's LinkedIn AI Agent.
 * Stores GEMINI_API_KEY safely in Cloudflare Secrets / Environment Variables.
 */

const ALLOWED_ORIGINS = new Set([
  "https://sujal1147.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:5500",
]);

function corsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://sujal1147.github.io";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET" && url.pathname === "/models") {
      if (!env.GEMINI_API_KEY) {
        return new Response(
          JSON.stringify({ error: { message: "GEMINI_API_KEY is not set." } }),
          { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
        );
      }
      const listResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(env.GEMINI_API_KEY)}`
      );
      const text = await listResp.text();
      return new Response(text, {
        status: listResp.status,
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }

    if (request.method === "GET") {
      return new Response(
        JSON.stringify({ ok: true, hasKey: Boolean(env.GEMINI_API_KEY) }),
        { status: 200, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: { message: "GEMINI_API_KEY is not set in Cloudflare Worker variables." } }),
        { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    const body = await request.json();
    const model = (body.model || "").replace(/^models\//, "");
    if (!model) {
      return new Response(
        JSON.stringify({ error: { message: "Model name is required." } }),
        { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    const upstreamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const upstreamPayload = {
      system_instruction: body.system_instruction,
      contents: body.contents,
      ...(body.generationConfig ? { generationConfig: body.generationConfig } : {}),
    };

    const resp = await fetch(upstreamUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload),
    });

    const text = await resp.text();
    return new Response(text, {
      status: resp.status,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  },
};
