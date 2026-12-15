import test from "node:test";
import assert from "node:assert/strict";

import {
  buildHelpText,
  formatAdminRequest,
  formatRequestConfirmation,
  formatServiceList,
  normalizeText,
  parseCommand,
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

  assert.match(
    formatAdminRequest(
      42,
      {
        telegramUserId: 123,
        firstName: "Иван",
        username: "ivan",
      },
      "Стук в подвеске"
    ),
    /@ivan/
  );
});

test("help explains the first working scenario", () => {
  const text = buildHelpText();
  assert.match(text, /\/services/);
  assert.match(text, /\/request/);
});
