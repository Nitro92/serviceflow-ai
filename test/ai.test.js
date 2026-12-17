import test from "node:test";
import assert from "node:assert/strict";

import { analyzeServiceProblem } from "../src/ai.js";

test("AI analysis uses structured output without customer contacts", async () => {
  let captured;
  const analysis = await analyzeServiceProblem({
    apiKey: "secret-key",
    model: "test-model",
    problemText: "При торможении машину уводит вправо",
    fetchImpl: async (url, options) => {
      captured = {
        url,
        headers: options.headers,
        body: JSON.parse(options.body),
      };

      return new Response(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    category: "brakes",
                    urgency: "high",
                    summary: "Автомобиль уводит вправо при торможении.",
                    safety_note:
                      "До проверки тормозной системы эксплуатация может быть небезопасна.",
                  }),
                },
              ],
            },
          ],
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        }
      );
    },
  });

  assert.equal(captured.url, "https://api.openai.com/v1/responses");
  assert.equal(captured.body.model, "test-model");
  assert.equal(captured.body.store, false);
  assert.deepEqual(captured.body.reasoning, { effort: "none" });
  assert.equal(captured.body.max_output_tokens, 500);
  assert.equal(
    captured.body.text.format.name,
    "service_problem_analysis"
  );
  assert.match(
    JSON.stringify(captured.body.input),
    /машину уводит вправо/
  );
  assert.doesNotMatch(JSON.stringify(captured.body.input), /phone|telegram/i);
  assert.deepEqual(analysis, {
    category: "brakes",
    urgency: "high",
    summary: "Автомобиль уводит вправо при торможении.",
    safetyNote:
      "До проверки тормозной системы эксплуатация может быть небезопасна.",
  });
});

test("AI analysis uses the available cost-efficient model by default", async () => {
  let capturedModel;
  await analyzeServiceProblem({
    apiKey: "secret-key",
    problemText: "Появился стук в передней подвеске",
    fetchImpl: async (url, options) => {
      capturedModel = JSON.parse(options.body).model;
      return new Response(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    category: "suspension",
                    urgency: "normal",
                    summary: "Стук в передней подвеске.",
                    safety_note: "",
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  assert.equal(capturedModel, "gpt-5.6-luna");
});

test("AI analysis is disabled when the key is missing", async () => {
  let called = false;
  const result = await analyzeServiceProblem({
    problemText: "Появился стук",
    fetchImpl: async () => {
      called = true;
    },
  });

  assert.equal(result, null);
  assert.equal(called, false);
});

test("AI analysis rejects an unsuccessful API response", async () => {
  await assert.rejects(
    analyzeServiceProblem({
      apiKey: "secret-key",
      problemText: "Появился стук в подвеске",
      fetchImpl: async () => new Response("error", { status: 429 }),
    }),
    /failed: 429/
  );
});
