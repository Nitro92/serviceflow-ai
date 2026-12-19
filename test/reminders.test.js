import test from "node:test";
import assert from "node:assert/strict";

import { processAppointmentReminders } from "../src/reminders.js";

function createDependencies(reminders) {
  const sentMessages = [];
  const claims = [];
  const releases = [];
  const repository = {
    async listDueAppointmentReminders() {
      return reminders;
    },
    async claimAppointmentReminder(db, requestId, type, claimedAt) {
      claims.push({ requestId, type, claimedAt });
      return true;
    },
    async releaseAppointmentReminder(db, requestId, type, claimedAt) {
      releases.push({ requestId, type, claimedAt });
    },
  };

  return {
    repository,
    sentMessages,
    claims,
    releases,
    now: () => new Date("2026-12-20T07:00:00.000Z"),
    telegramApi: "https://telegram.test/bot",
    async sendTelegramMessage(api, chatId, text, options) {
      sentMessages.push({ api, chatId, text, options });
    },
  };
}

test("appointment reminders are claimed and sent", async () => {
  const dependencies = createDependencies([
    {
      id: 8,
      scheduled_at: "2026-12-21T07:00:00.000Z",
      customer_telegram_user_id: "200",
      reminder_type: "24h",
    },
    {
      id: 9,
      scheduled_at: "2026-12-20T09:00:00.000Z",
      customer_telegram_user_id: "201",
      reminder_type: "2h",
    },
  ]);

  const result = await processAppointmentReminders(
    { DB: {}, TELEGRAM_BOT_TOKEN: "token" },
    dependencies
  );

  assert.deepEqual(result, { due: 2, sent: 2, skipped: 0, failed: 0 });
  assert.equal(dependencies.claims.length, 2);
  assert.equal(dependencies.sentMessages.length, 2);
  assert.match(dependencies.sentMessages[0].text, /Напоминание о визите/);
  assert.match(dependencies.sentMessages[1].text, /Скоро визит/);
  assert.equal(
    dependencies.sentMessages[0].options.reply_markup.inline_keyboard[0][0]
      .text,
    "✅ Подтвердить визит"
  );
  assert.equal(
    dependencies.sentMessages[0].options.reply_markup.inline_keyboard[0][1]
      .text,
    "🔄 Перенести визит"
  );
  assert.equal(
    dependencies.sentMessages[0].options.reply_markup.inline_keyboard[1][0]
      .text,
    "❌ Отменить визит"
  );
  assert.equal(dependencies.releases.length, 0);
});

test("a confirmed appointment reminder only offers rescheduling", async () => {
  const dependencies = createDependencies([
    {
      id: 8,
      scheduled_at: "2026-12-21T07:00:00.000Z",
      customer_telegram_user_id: "200",
      reminder_type: "24h",
      customer_confirmed_at: "2026-12-19T10:00:00.000Z",
    },
  ]);

  await processAppointmentReminders(
    { DB: {}, TELEGRAM_BOT_TOKEN: "token" },
    dependencies
  );

  const keyboard =
    dependencies.sentMessages[0].options.reply_markup.inline_keyboard;
  assert.equal(keyboard[0].length, 1);
  assert.equal(keyboard[0][0].text, "🔄 Перенести визит");
  assert.equal(keyboard[1][0].text, "❌ Отменить визит");
});

test("an already claimed reminder is skipped", async () => {
  const dependencies = createDependencies([
    {
      id: 8,
      scheduled_at: "2026-12-21T07:00:00.000Z",
      customer_telegram_user_id: "200",
      reminder_type: "24h",
    },
  ]);
  dependencies.repository.claimAppointmentReminder = async () => false;

  const result = await processAppointmentReminders(
    { DB: {}, TELEGRAM_BOT_TOKEN: "token" },
    dependencies
  );

  assert.deepEqual(result, { due: 1, sent: 0, skipped: 1, failed: 0 });
  assert.equal(dependencies.sentMessages.length, 0);
});

test("a failed send releases the claim for retry", async () => {
  const dependencies = createDependencies([
    {
      id: 8,
      scheduled_at: "2026-12-21T07:00:00.000Z",
      customer_telegram_user_id: "200",
      reminder_type: "24h",
    },
  ]);
  dependencies.sendTelegramMessage = async () => {
    throw new Error("Telegram unavailable");
  };
  const originalError = console.error;
  console.error = () => {};

  let result;
  try {
    result = await processAppointmentReminders(
      { DB: {}, TELEGRAM_BOT_TOKEN: "token" },
      dependencies
    );
  } finally {
    console.error = originalError;
  }

  assert.deepEqual(result, { due: 1, sent: 0, skipped: 0, failed: 1 });
  assert.equal(dependencies.releases.length, 1);
  assert.equal(dependencies.releases[0].type, "24h");
});
