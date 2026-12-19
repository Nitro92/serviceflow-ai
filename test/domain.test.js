import test from "node:test";
import assert from "node:assert/strict";

import {
  buildVisitSlots,
  buildHelpText,
  formatAdminRequest,
  formatCustomerRequests,
  formatRequestConfirmation,
  formatScheduleNotification,
  formatServiceList,
  normalizeText,
  parseCommand,
  parseVisitDateTime,
  validateProblemText,
} from "../src/domain.js";

test("normalizeText trims and collapses spaces", () => {
  assert.equal(
    normalizeText("  появился   стук\nспереди "),
    "появился стук спереди"
  );
});

test("parseCommand understands bot username suffix", () => {
  assert.deepEqual(
    parseCommand("/services@ServiceFlowBot"),
    { type: "services" }
  );
});

test("parseCommand extracts request description", () => {
  assert.deepEqual(
    parseCommand(
      "/request Hyundai Equus тянет вправо"
    ),
    {
      type: "request",
      problemText: "Hyundai Equus тянет вправо",
    }
  );
});

test("parseCommand keeps ordinary text as a message", () => {
  assert.deepEqual(
    parseCommand("Хочу записаться на диагностику"),
    {
      type: "message",
      text: "Хочу записаться на диагностику",
    }
  );
});

test("validateProblemText rejects a short description", () => {
  const result = validateProblemText("стук");
  assert.equal(result.ok, false);
  assert.match(result.message, /минимум 10/);
});

test("validateProblemText accepts a useful description", () => {
  assert.deepEqual(
    validateProblemText(
      "Появился стук в передней подвеске"
    ),
    {
      ok: true,
      value: "Появился стук в передней подвеске",
    }
  );
});

test("formatServiceList uses only supplied prices", () => {
  const text = formatServiceList([
    {
      name: "Диагностика ходовой",
      price_from: 2000,
    },
    {
      name: "Сложный ремонт",
      price_from: null,
    },
  ]);

  assert.match(text, /2\s?000 ₽/);
  assert.match(text, /цена по запросу/);
  assert.match(text, /не являются офертой/);
});

test("request messages include identifiers", () => {
  assert.match(
    formatRequestConfirmation(42),
    /#42/
  );

  const adminText = formatAdminRequest(
      42,
      {
        telegramUserId: 123,
        firstName: "Иван",
        username: "ivan",
      },
      "Стук в подвеске"
    );

  assert.match(adminText, /@ivan/);
  assert.match(adminText, /Логин в Telegram/);
  assert.match(adminText, /ID в Telegram/);
  assert.doesNotMatch(adminText, /Username/);
});

test("admin request clearly labels AI analysis as non-diagnostic", () => {
  const text = formatAdminRequest(
    42,
    {
      telegramUserId: 123,
      firstName: "Иван",
      username: "ivan",
    },
    "При торможении машину уводит вправо",
    {
      category: "brakes",
      urgency: "high",
      summary: "Автомобиль уводит вправо при торможении.",
      safetyNote: "Нужна проверка до дальнейшей эксплуатации.",
    }
  );

  assert.match(text, /не является диагнозом/);
  assert.match(text, /тормозная система/);
  assert.match(text, /Срочность: высокая/);
  assert.match(text, /Нужна проверка/);
});

test("new request status is displayed in Russian", () => {
  const text = formatCustomerRequests([
    { id: 1, status: "new", problem_text: "Стук в подвеске" },
  ]);

  assert.match(text, /Новая/);
  assert.doesNotMatch(text, /NEW/);
});

test("visit date is parsed as Moscow time", () => {
  assert.deepEqual(
    parseVisitDateTime(
      "18.12.2026 10:30",
      new Date("2026-12-17T08:00:00.000Z")
    ),
    {
      ok: true,
      value: "2026-12-18T07:30:00.000Z",
    }
  );
});

test("past and impossible visit dates are rejected", () => {
  const now = new Date("2026-12-17T08:00:00.000Z");
  assert.equal(parseVisitDateTime("16.12.2026 10:30", now).ok, false);
  assert.equal(parseVisitDateTime("31.02.2027 10:30", now).ok, false);
});

test("schedule notification includes Moscow date and request", () => {
  const text = formatScheduleNotification(
    42,
    "2026-12-18T07:30:00.000Z"
  );

  assert.match(text, /#42/);
  assert.match(text, /18\.12\.2026 10:30/);
  assert.match(text, /МСК/);
});

test("visit slots use Moscow business hours and skip near time", () => {
  const slots = buildVisitSlots(
    new Date("2026-12-18T08:30:00.000Z"),
    { days: 2, limit: 6 }
  );

  assert.equal(slots.length, 6);
  assert.equal(slots[0].value, "2026-12-18T11:00:00.000Z");
  assert.match(slots[0].label, /14:00/);
  assert.equal(slots[1].value, "2026-12-18T13:00:00.000Z");
});

test("help explains the first working scenario", () => {
  const text = buildHelpText();
  assert.match(text, /\/services/);
  assert.match(text, /\/request/);
});
