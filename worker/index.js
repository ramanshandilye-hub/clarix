// ClariX Worker (skeleton). Only /api/* reaches this code (see wrangler.jsonc).

// Small helper: send a JSON response that is never cached.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Health check: tells us if we are in mock or live mode.
    if (url.pathname === "/api/health" && request.method === "GET") {
      const mode = env.MOCK_MODE === "true" ? "mock" : "live";
      return json({ ok: true, mode });
    }

    // Any other /api/ path is not built yet.
    return json({ ok: false, error: "not_found", message: "Unknown API path." }, 404);
  },
};
