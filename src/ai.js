const CATEGORIES = Object.freeze([
  "diagnostics",
  "engine",
  "transmission",
  "suspension",
  "brakes",
  "electrics",
  "climate",
  "maintenance",
  "tires",
  "body",
  "other",
]);

const URGENCY_LEVELS = Object.freeze(["low", "normal", "high"]);

function extractOutputText(response) {
  for (const item of response?.output || []) {
    if (item?.type !== "message") continue;

    for (const content of item.content || []) {
      if (content?.type === "output_text" && content.text) {
        return content.text;
      }
    }
  }

  return null;
}

function validateAnalysis(value) {
  if (!value || typeof value !== "object") {
    throw new Error("OpenAI returned an invalid analysis");
  }

  if (!CATEGORIES.includes(value.category)) {
    throw new Error("OpenAI returned an unknown category");
  }

  if (!URGENCY_LEVELS.includes(value.urgency)) {
    throw new Error("OpenAI returned an unknown urgency");
  }

  const summary = String(value.summary || "").trim();
  const safetyNote = String(value.safety_note || "").trim();

  if (!summary || summary.length > 300 || safetyNote.length > 300) {
    throw new Error("OpenAI returned an invalid text field");
  }

  return {
    category: value.category,
    urgency: value.urgency,
    summary,
    safetyNote,
  };
}

export async function analyzeServiceProblem({
  apiKey,
  problemText,
  model = "gpt-5.6-luna",
  fetchImpl = fetch,
  timeoutMs = 10000,
}) {
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        store: false,
        reasoning: { effort: "none" },
        input: [
          {
            role: "developer",
            content: [
              {
                type: "input_text",
                text: [
                  "Ты помощник администратора автосервиса.",
                  "Кратко классифицируй обращение на русском языке.",
                  "Не ставь диагноз, не обещай результат ремонта и не выдумывай факты.",
                  "Высокую срочность ставь только при явном риске безопасной эксплуатации.",
                  "safety_note оставь пустым, если явного риска нет.",
                ].join(" "),
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: String(problemText || ""),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "service_problem_analysis",
            strict: true,
            schema: {
              type: "object",
              properties: {
                category: {
                  type: "string",
                  enum: CATEGORIES,
                },
                urgency: {
                  type: "string",
                  enum: URGENCY_LEVELS,
                },
                summary: { type: "string" },
                safety_note: { type: "string" },
              },
              required: [
                "category",
                "urgency",
                "summary",
                "safety_note",
              ],
              additionalProperties: false,
            },
          },
        },
        max_output_tokens: 500,
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`OpenAI request failed: ${response.status}`);
  }

  const result = await response.json();
  const outputText = extractOutputText(result);

  if (!outputText) {
    throw new Error("OpenAI response did not contain text");
  }

  let analysis;
  try {
    analysis = JSON.parse(outputText);
  } catch {
    throw new Error("OpenAI returned invalid JSON");
  }

  return validateAnalysis(analysis);
}
