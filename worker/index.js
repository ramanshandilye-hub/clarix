// ClariX Worker. Only /api/* reaches this code (see wrangler.jsonc).
// Step W1: GET /api/health and POST /api/analyze in MOCK mode.
// IMPORTANT: this file never logs the user's pasted text.

import { analyzeWithGemini } from "./gemini.js";

const MAX_TEXT_LENGTH = 3000;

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

// Small helper: send a standard error response (Contract A).
function errorResponse(status, error, message) {
  return json({ ok: false, error, message }, status);
}

// Fixed fake answer for the example request (Contract A shape).
// It does not look at the user's text. Real AI comes in step W2.
function mockResult() {
  return {
    ok: true,
    source: "mock",
    items: [
      {
        id: "i1",
        field: "project_type",
        label: "A website",
        category: "confirmed",
        quote: "website",
        reason: "The client clearly asks for a website.",
        question: "",
      },
      {
        id: "i2",
        field: "other",
        label: "Business is a clothing business",
        category: "confirmed",
        quote: "my clothing business",
        reason: "The client names their business type.",
        question: "",
      },
      {
        id: "i3",
        field: "other",
        label: "Design style is 'modern'",
        category: "unclear",
        quote: "modern",
        reason: "Modern means different things to different people.",
        question: "Can you share 2 or 3 websites whose look you like?",
      },
      {
        id: "i4",
        field: "deadline",
        label: "Wants it quickly",
        category: "unclear",
        quote: "quickly",
        reason: "No real date is given.",
        question: "By which date do you need the website live?",
      },
      {
        id: "i5",
        field: "pages",
        label: "Which pages are needed",
        category: "missing",
        quote: "",
        reason: "Pages are not mentioned.",
        question: "Which pages do you need (for example Home, Shop, Contact)?",
      },
      {
        id: "i6",
        field: "features",
        label: "Which features are needed",
        category: "missing",
        quote: "",
        reason: "Features are not mentioned.",
        question: "Do you need online payments, a contact form or login?",
      },
      {
        id: "i7",
        field: "content",
        label: "Who provides text and photos",
        category: "missing",
        quote: "",
        reason: "Content is not mentioned.",
        question: "Will you provide the text and product photos?",
      },
      {
        id: "i8",
        field: "budget",
        label: "Budget",
        category: "missing",
        quote: "",
        reason: "Budget is not mentioned.",
        question: "What is your budget range?",
      },
      {
        id: "i9",
        field: "definition_of_done",
        label: "What counts as finished",
        category: "missing",
        quote: "",
        reason: "No finish line is given.",
        question: "How will we both know the project is complete?",
      },
    ],
  };
}

// Handle POST /api/analyze: check input, then answer.
async function handleAnalyze(request, env) {
  // 1. Body must be valid JSON.
  let body;
  try {
    body = await request.json();
  } catch (err) {
    return errorResponse(400, "bad_input", "Request body must be valid JSON.");
  }

  // 2. 'text' must be a string with 1 to 3000 characters after trimming.
  if (!body || typeof body.text !== "string") {
    return errorResponse(400, "bad_input", "Field 'text' must be a string.");
  }
  const text = body.text.trim();
  if (text.length === 0) {
    return errorResponse(400, "bad_input", "Please paste a client request.");
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return errorResponse(400, "bad_input", "Text is too long (maximum 3000 characters).");
  }

  // 3. Mock mode returns the fixed answer.
  if (env.MOCK_MODE === "true") {
    return json(mockResult());
  }

  // 4. Live mode: ask Gemini (code is in worker/gemini.js).
  const result = await analyzeWithGemini(text, env);
  if (!result.ok) {
    return errorResponse(result.status, result.error, result.message);
  }
  return json({ ok: true, source: "gemini", items: result.items });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Health check: tells us if we are in mock or live mode.
    if (url.pathname === "/api/health" && request.method === "GET") {
      const mode = env.MOCK_MODE === "true" ? "mock" : "live";
      return json({ ok: true, mode });
    }

    // The analyze endpoint accepts POST only.
    if (url.pathname === "/api/analyze") {
      if (request.method !== "POST") {
        return errorResponse(405, "bad_input", "Use POST for /api/analyze.");
      }
      return handleAnalyze(request, env);
    }

    // Any other /api/ path does not exist.
    return errorResponse(404, "bad_input", "Unknown API path.");
  },
};
