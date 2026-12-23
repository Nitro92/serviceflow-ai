import test from "node:test";
import assert from "node:assert/strict";

import {
  buildVisitSlots,
  buildHelpText,
  canCustomerChangeAppointment,
  filterAvailableVisitSlots,
  formatAdminRequest,
  formatAdminRequestList,
  formatAppointmentReminder,
  formatBusinessSchedule,
  formatCustomerRequests,
  formatMasterAssignmentNotification,
  formatMasterScheduleNotification,
  formatMasterStatusNotification,
  formatRequestConfirmation,
  formatScheduleNotification,
  formatServiceList,
  normalizeText,
  parseCommand,
  parseScheduleTimes,
  parseVisitDateTime,
  validateProblemText,
} from "../src/domain.js";

test("master notifications contain the operational details", () => {
  const request = {
    id: 42,
    status: "cancelled",
    customer_name: "Иван",
    service_name: "Диагностика",
    problem_text: "Стук в подвеске",
    scheduled_at: "2026-12-24T07:00:00.000Z",
  };

  assert.match(formatMasterAssignmentNotification(request), /Иван/);
  assert.match(formatMasterAssignmentNotification(request), /Стук в подвеске/);
  assert.match(
    formatMasterScheduleNotification(
      request,
      "2026-12-23T07:00:00.000Z"
    ),
    /Было: 23\.12\.2026 10:00/
  );
  assert.match(
    formatMasterStatusNotification(request, "Клиент заболел"),
    /Причина: Клиент заболел/
  );
});

test("admin request list is compact and truncates long problems", () => {
  const text = formatAdminRequestList(
    [
      {
        id: 16,
        status: "cancelled",
        service_name: "Шиномонтаж",
        first_name: "Vyacheslav",
        problem_text: "Очень длинное описание неисправности ".repeat(4),
      },
    ],
    { scope: "archive", total: 14, page: 1, totalPages: 3 }
  );

  assert.match(text, /Архив заявок: 14/);
  assert.match(text, /Страница 1 из 3/);
  assert.match(text, /#16 · ❌ Отменена/);
  assert.match(text, /Шиномонтаж · Vyacheslav/);
  assert.match(text, /…/);
});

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

test("parseCommand understands Telegram ID command", () => {
  assert.deepEqual(parseCommand("/id"), { type: "telegram_id" });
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

test("appointment reminders distinguish one day and two hours", () => {
  const dayReminder = formatAppointmentReminder(
    42,
    "2026-12-21T07:00:00.000Z",
    "24h"
  );
  const soonReminder = formatAppointmentReminder(
    42,
    "2026-12-21T07:00:00.000Z",
    "2h"
  );

  assert.match(dayReminder, /Напоминание о визите/);
  assert.match(soonReminder, /Скоро визит/);
  assert.match(soonReminder, /21\.12\.2026 10:00/);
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

test("visit slots skip closed weekdays", () => {
  const slots = buildVisitSlots(
    new Date("2026-12-19T15:00:00.000Z"),
    {
      workDays: [1, 2, 3, 4, 5, 6],
      slotTimes: ["10:00"],
      horizonDays: 3,
      slotLimit: 3,
    }
  );

  assert.equal(slots.length, 1);
  assert.equal(slots[0].value, "2026-12-21T07:00:00.000Z");
  assert.match(slots[0].label, /пн/);
});

test("schedule times are validated, normalized, and sorted", () => {
  assert.deepEqual(parseScheduleTimes("17:30 9:00, 13:15 9:00"), {
    ok: true,
    value: ["09:00", "13:15", "17:30"],
  });
  assert.equal(parseScheduleTimes("25:00").ok, false);
});

test("business schedule is displayed in Russian", () => {
  const text = formatBusinessSchedule({
    workDays: [1, 3, 5],
    slotTimes: ["09:00", "15:30"],
    postCount: 2,
  });

  assert.match(text, /Пн, Ср, Пт/);
  assert.match(text, /09:00, 15:30/);
  assert.match(text, /Сервисных постов: 2/);
});

test("a slot stays available while at least one service post is free", () => {
  const slots = [
    { value: "2026-12-21T07:00:00.000Z", label: "пн • 21.12, 10:00" },
  ];
  const booking = {
    id: 1,
    scheduled_at: "2026-12-21T07:00:00.000Z",
    scheduled_end_at: "2026-12-21T08:00:00.000Z",
    service_post: 1,
  };

  assert.equal(
    filterAvailableVisitSlots(slots, [booking], 60, 2).length,
    1
  );
});

test("a slot is hidden when all service posts overlap", () => {
  const slots = [
    { value: "2026-12-21T07:30:00.000Z", label: "пн • 21.12, 10:30" },
  ];
  const bookings = [1, 2].map((post) => ({
    id: post,
    scheduled_at: "2026-12-21T07:00:00.000Z",
    scheduled_end_at: "2026-12-21T08:00:00.000Z",
    service_post: post,
  }));

  assert.equal(
    filterAvailableVisitSlots(slots, bookings, 60, 2).length,
    0
  );
});

test("a slot is hidden when the assigned master is occupied", () => {
  const slots = [
    { value: "2026-12-21T07:30:00.000Z", label: "пн • 21.12, 10:30" },
  ];
  const bookings = [
    {
      id: 1,
      scheduled_at: "2026-12-21T07:00:00.000Z",
      scheduled_end_at: "2026-12-21T08:00:00.000Z",
      service_post: 1,
      assigned_master_id: 7,
    },
  ];

  assert.equal(
    filterAvailableVisitSlots(slots, bookings, 60, 2, null, 7).length,
    0
  );
  assert.equal(
    filterAvailableVisitSlots(slots, bookings, 60, 2, null, 8).length,
    1
  );
});

test("appointment changes respect the configured notice period", () => {
  const now = new Date("2026-12-19T10:00:00.000Z");

  assert.equal(
    canCustomerChangeAppointment("2026-12-19T13:00:00.000Z", now, 2),
    true
  );
  assert.equal(
    canCustomerChangeAppointment("2026-12-19T12:00:00.000Z", now, 2),
    false
  );
  assert.equal(
    canCustomerChangeAppointment("2026-12-19T10:01:00.000Z", now, 0),
    true
  );
});

test("help explains the first working scenario", () => {
  const text = buildHelpText();
  assert.match(text, /\/services/);
  assert.match(text, /\/request/);
});
