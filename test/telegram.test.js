import test from "node:test";
import assert from "node:assert/strict";

import { setTelegramWebhook } from "../src/telegram.js";

test("setTelegramWebhook sends a protected permanent URL", async () => {
  const originalFetch = globalThis.fetch;
  let captured;

  globalThis.fetch = async (url, options) => {
    captured = {
      url,
      body: JSON.parse(options.body),
    };
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await setTelegramWebhook(
      "https://api.telegram.test/bot",
      "https://serviceflow.example/telegram",
      "secret"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(
    captured.url,
    "https://api.telegram.test/bot/setWebhook"
  );
  assert.deepEqual(captured.body, {
    url: "https://serviceflow.example/telegram",
    secret_token: "secret",
    allowed_updates: ["message", "callback_query"],
  });
});

test("setTelegramWebhook rejects a Telegram API failure", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  try {
    await assert.rejects(
      setTelegramWebhook(
        "https://api.telegram.test/bot",
        "https://serviceflow.example/telegram",
        "secret"
      ),
      /rejected webhook/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
