import test from "node:test";
import assert from "node:assert/strict";

import { handleTelegramUpdate } from "../src/app.js";

function createDependencies() {
  const messages = [];
  const repository = {
    async listActiveServices() {
      return [
        {
          id: 1,
          name: "Диагностика",
          price_from: 2500,
          duration_minutes: 60,
        },
      ];
    },
    async getActiveService() {
      return {
        id: 1,
        name: "Диагностика",
        duration_minutes: 60,
      };
    },
    async getAdminRequest() {
      return null;
    },
    async listCustomerRequests() {
      return [];
    },
    async listActiveRequests() {
      return [];
    },
    async listAdminRequestsPage() {
      return {
        requests: [],
        total: 0,
        page: 1,
        pageSize: 5,
        totalPages: 1,
      };
    },
    async listServiceMasters() {
      return [];
    },
    async listEligibleServiceMasters() {
      return [];
    },
    async listMasterServices() {
      return [
        { id: 1, name: "Диагностика", selected: 1 },
      ];
    },
    async listMasterActiveRequestsForService() {
      return [];
    },
    async setMasterService(db, masterId, serviceId, selected) {
      return { masterId, serviceId, selected };
    },
    async isMasterEligibleForService() {
      return true;
    },
    async createServiceMaster(db, name) {
      return { id: 1, name, is_active: 1 };
    },
    async getServiceMaster() {
      return { id: 7, name: "Алексей", is_active: 1, workDays: null, slotTimes: null };
    },
    async updateServiceMasterSchedule(db, masterId, schedule) {
      return {
        id: masterId,
        name: "Алексей",
        is_active: 1,
        workDays: schedule.workDays,
        slotTimes: schedule.slotTimes,
      };
    },
    async updateServiceMasterTelegramId(db, masterId, telegramUserId) {
      return {
        id: masterId,
        name: "Алексей",
        is_active: 1,
        telegram_user_id: telegramUserId,
        workDays: null,
        slotTimes: null,
      };
    },
    async listMasterAbsences() {
      return [];
    },
    async createMasterAbsence(db, masterId, absenceType, startDate, endDate) {
      return {
        id: 9,
        master_id: masterId,
        absence_type: absenceType,
        start_date: startDate,
        end_date: endDate,
      };
    },
    async deleteMasterAbsence() {
      return true;
    },
    async isMasterAbsentOnDate() {
      return false;
    },
    async listMasterAppointmentsInRange() {
      return [];
    },
    async toggleServiceMaster() {
      return null;
    },
    async assignRequestMaster() {
      return null;
    },
    async listBookedAppointmentTimes() {
      return [];
    },
    async listBookedAppointments() {
      return [];
    },
    async getRequestSchedulingDetails() {
      return { id: 42, scheduled_duration_minutes: 60 };
    },
    async getBusinessSchedule() {
      return {
        workDays: [1, 2, 3, 4, 5, 6],
        slotTimes: ["10:00", "12:00", "14:00", "16:00"],
        horizonDays: 14,
        slotLimit: 12,
        changeNoticeHours: 2,
        postCount: 2,
      };
    },
    async updateBusinessSchedule(db, schedule) {
      return schedule;
    },
    async upsertCustomer() {
      return { id: 7 };
    },
    async createServiceRequest() {
      return 42;
    },
    async getConversationState() {
      return null;
    },
    async setConversationState() {},
    async clearConversationState() {},
    async cancelCustomerAppointment() {
      return null;
    },
    async updateCustomerPhone() {},
    async scheduleServiceRequest() {
      return null;
    },
    async getCustomerScheduledRequest() {
      return null;
    },
    async confirmCustomerAppointment() {
      return null;
    },
    async rescheduleCustomerAppointment() {
      return null;
    },
    async updateServiceRequestStatus() {
      return null;
    },
  };

  return {
    messages,
    repository,
    telegramApi: "https://telegram.test/bot",
    async sendTelegramMessage(api, chatId, text, options) {
      messages.push({ api, chatId, text, options });
      return { ok: true };
    },
    async answerTelegramCallback(api, callbackId, text) {
      messages.push({ api, callbackId, text, callback: true });
      return { ok: true };
    },
    async editTelegramReplyMarkup(
      api,
      chatId,
      messageId,
      replyMarkup
    ) {
      messages.push({
        api,
        chatId,
        messageId,
        replyMarkup,
        edit: true,
      });
      return { ok: true };
    },
    async editTelegramMessageText(api, chatId, messageId, text, options) {
      messages.push({ api, chatId, messageId, text, options, editText: true });
      return { ok: true };
    },
  };
}

function createUpdate(text) {
  return {
    update_id: 1,
    message: {
      chat: { id: 100 },
      from: {
        id: 200,
        first_name: "Иван",
        username: "ivan",
      },
      text,
    },
  };
}

test("/start returns help", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    createUpdate("/start"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "help");
  assert.match(
    dependencies.messages[0].text,
    /ServiceFlow AI/
  );
  assert.equal(
    dependencies.messages[0].options.reply_markup.keyboard[0][0]
      .text,
    "🔧 Услуги"
  );
});

test("/services returns repository services", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    createUpdate("/services"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "services");
  assert.match(
    dependencies.messages[0].text,
    /Диагностика/
  );
});

test("/id returns the sender Telegram ID", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    createUpdate("/id"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "telegram_id");
  assert.match(dependencies.messages[0].text, /200/);
});

test("customer can list own requests", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listCustomerRequests = async () => [
    {
      id: 4,
      status: "completed",
      problem_text: "Машина не заводится",
    },
  ];

  const result = await handleTelegramUpdate(
    createUpdate("📋 Мои заявки"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "my_requests");
  assert.match(dependencies.messages[0].text, /#4/);
  assert.match(dependencies.messages[0].text, /Завершена/);
});

test("admin sees active requests as one compact list", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listAdminRequestsPage = async () => ({
    requests: [
      {
        id: 5,
        status: "accepted",
        problem_text: "Стук в подвеске",
        first_name: "Иван",
        username: "ivan",
        phone: "+79991234567",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 5,
    totalPages: 1,
  });
  const update = createUpdate("📥 Активные заявки");
  update.message.chat.id = 999;

  const result = await handleTelegramUpdate(
    update,
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "admin_requests");
  assert.equal(dependencies.messages.length, 1);
  assert.match(dependencies.messages[0].text, /Активные заявки: 1/);
  assert.match(dependencies.messages[0].text, /#5 · ✅ Принята/);
  assert.match(dependencies.messages[0].text, /Стук в подвеске/);
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard[0][0]
      .text,
    "📄 #5"
  );
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard.at(-1)[0]
      .text,
    "🗂 Архив"
  );
});

test("admin sees archive as one compact list", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listAdminRequestsPage = async (db, options) => {
    assert.deepEqual(options, {
      scope: "archive",
      status: "all",
      page: 1,
      pageSize: 5,
    });
    return {
      requests: [
        {
          id: 6,
          status: "completed",
          problem_text: "Замена масла завершена",
          first_name: "Иван",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 5,
      totalPages: 1,
    };
  };
  const update = createUpdate("🗂 Архив");
  update.message.chat.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "archive");
  assert.equal(dependencies.messages.length, 1);
  assert.match(dependencies.messages[0].text, /Архив заявок: 1/);
  assert.match(dependencies.messages[0].text, /#6 · 🏁 Завершена/);
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard[0][0].text,
    "📄 #6"
  );
});

test("admin can filter and paginate request archive", async () => {
  const dependencies = createDependencies();
  let receivedOptions;
  dependencies.repository.listAdminRequestsPage = async (db, options) => {
    receivedOptions = options;
    return {
      requests: [],
      total: 7,
      page: 2,
      pageSize: 5,
      totalPages: 2,
    };
  };
  const update = {
    update_id: 2,
    callback_query: {
      id: "callback-archive-page",
      from: { id: 999 },
      data: "adminreq:archive:cancelled:2",
      message: { chat: { id: 999 }, message_id: 50 },
    },
  };

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.deepEqual(receivedOptions, {
    scope: "archive",
    status: "cancelled",
    page: 2,
    pageSize: 5,
  });
  assert.equal(result.action, "admin_requests_page");
  assert.equal(result.page, 2);
  assert.equal(dependencies.messages.at(-1).editText, true);
  assert.equal(dependencies.messages.at(-1).messageId, 50);
  assert.equal(
    dependencies.messages.at(-1).options.reply_markup.inline_keyboard[2][0]
      .text,
    "⬅️ Назад"
  );
});

test("admin can open an active request from the compact list", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getAdminRequest = async (db, requestId) => ({
    id: requestId,
    status: "accepted",
    problem_text: "Стук в подвеске",
    first_name: "Иван",
    service_name: "Диагностика ходовой",
  });
  const update = {
    update_id: 3,
    callback_query: {
      id: "callback-open-request",
      from: { id: 999 },
      data: "adminreq:view:active:all:1:5",
      message: { chat: { id: 999 }, message_id: 51 },
    },
  };

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "admin_request_opened");
  assert.equal(result.requestId, 5);
  const card = dependencies.messages.find((message) => !message.callback);
  assert.match(card.text, /Заявка #5/);
  assert.equal(
    card.options.reply_markup.inline_keyboard[0][0].text,
    "📅 Назначить визит"
  );
});

test("archived request opens without action buttons", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getAdminRequest = async (db, requestId) => ({
    id: requestId,
    status: "cancelled",
    problem_text: "Тестовая заявка",
    first_name: "Иван",
  });
  const update = {
    update_id: 4,
    callback_query: {
      id: "callback-open-archive",
      from: { id: 999 },
      data: "adminreq:view:archive:cancelled:1:16",
      message: { chat: { id: 999 }, message_id: 52 },
    },
  };

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "admin_request_opened");
  const card = dependencies.messages.find((message) => !message.callback);
  assert.match(card.text, /Отменена/);
  assert.equal(card.options, undefined);
});

test("short request is rejected without database write", async () => {
  const dependencies = createDependencies();
  let created = false;
  dependencies.repository.createServiceRequest =
    async () => {
      created = true;
      return 42;
    };

  const result = await handleTelegramUpdate(
    createUpdate("/request стук"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_invalid");
  assert.equal(created, false);
});

test("valid request is saved and admin is notified", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_confirmation",
    payload: {
      problemText: "Hyundai Equus тянет вправо",
      phone: "+79991234567",
      serviceId: 1,
      serviceName: "Диагностика",
      durationMinutes: 60,
    },
  });
  const result = await handleTelegramUpdate(
    createUpdate("✅ Отправить заявку"),
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "request_created",
    requestId: 42,
  });
  assert.equal(dependencies.messages.length, 2);
  assert.equal(dependencies.messages[0].chatId, 100);
  assert.equal(dependencies.messages[1].chatId, "999");
  assert.match(
    dependencies.messages[1].text,
    /Hyundai Equus/
  );
  assert.equal(
    dependencies.messages[1].options.reply_markup.inline_keyboard[0][0]
      .text,
    "✅ Принять"
  );
});

test("AI analysis is added to the admin request", async () => {
  const dependencies = createDependencies();
  let analyzedProblem;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_confirmation",
    payload: {
      problemText: "Появился стук в передней подвеске",
      phone: "+79991234567",
      serviceId: 1,
      serviceName: "Диагностика",
      durationMinutes: 60,
    },
  });
  dependencies.analyzeServiceProblem = async ({ problemText }) => {
    analyzedProblem = problemText;
    return {
      category: "suspension",
      urgency: "normal",
      summary: "Стук в передней подвеске.",
      safetyNote: "",
    };
  };

  const result = await handleTelegramUpdate(
    createUpdate("✅ Отправить заявку"),
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
      OPENAI_API_KEY: "secret-key",
    },
    dependencies
  );

  assert.equal(result.action, "request_created");
  assert.equal(
    analyzedProblem,
    "Появился стук в передней подвеске"
  );
  assert.match(dependencies.messages[1].text, /AI-анализ/);
  assert.match(dependencies.messages[1].text, /подвеска и рулевое/);
  assert.match(dependencies.messages[1].text, /Стук в передней подвеске/);
});

test("request still works when AI analysis fails", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_confirmation",
    payload: {
      problemText: "Появился стук в передней подвеске",
      phone: "+79991234567",
      serviceId: 1,
      serviceName: "Диагностика",
      durationMinutes: 60,
    },
  });
  dependencies.analyzeServiceProblem = async () => {
    throw new Error("temporary failure");
  };

  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const result = await handleTelegramUpdate(
      createUpdate("✅ Отправить заявку"),
      {
        DB: {},
        TELEGRAM_BOT_TOKEN: "test",
        ADMIN_CHAT_ID: "999",
        OPENAI_API_KEY: "secret-key",
      },
      dependencies
    );

    assert.equal(result.action, "request_created");
    assert.equal(dependencies.messages.length, 2);
    assert.doesNotMatch(dependencies.messages[1].text, /AI-анализ/);
  } finally {
    console.warn = originalWarn;
  }
});

test("admin can accept a new request", async () => {
  const dependencies = createDependencies();
  dependencies.repository.updateServiceRequestStatus = async () => ({
    id: 42,
    status: "accepted",
    customer_telegram_user_id: "200",
  });

  const result = await handleTelegramUpdate(
    {
      update_id: 2,
      callback_query: {
        id: "callback-1",
        data: "request:42:accepted",
        from: { id: 999 },
        message: {
          message_id: 55,
          chat: { id: 999 },
        },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "request_status_updated",
    requestId: 42,
    status: "accepted",
  });
  assert.equal(dependencies.messages.length, 3);
  assert.match(dependencies.messages[2].text, /принята автосервисом/);
  assert.equal(
    dependencies.messages[1].replyMarkup.inline_keyboard[0][0].text,
    "📅 Назначить визит"
  );
  assert.equal(
    dependencies.messages[1].replyMarkup.inline_keyboard[1][0].text,
    "👨‍🔧 Назначить мастера"
  );
  assert.equal(
    dependencies.messages[1].replyMarkup.inline_keyboard[2][0].text,
    "🔧 В работу"
  );
});

test("admin sees free appointment slots", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-18T06:00:00.000Z");
  dependencies.repository.listBookedAppointments = async () => [
    {
      id: 90,
      scheduled_at: "2026-12-18T09:00:00.000Z",
      scheduled_end_at: "2026-12-18T10:00:00.000Z",
      service_post: 1,
    },
    {
      id: 91,
      scheduled_at: "2026-12-18T09:00:00.000Z",
      scheduled_end_at: "2026-12-18T10:00:00.000Z",
      service_post: 2,
    },
  ];

  const result = await handleTelegramUpdate(
    {
      update_id: 4,
      callback_query: {
        id: "callback-schedule",
        data: "request:42:schedule",
        from: { id: 999 },
        message: {
          message_id: 57,
          chat: { id: 999 },
        },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "appointment_slots_shown",
    requestId: 42,
    slots: 11,
  });
  const keyboard =
    dependencies.messages[1].options.reply_markup.inline_keyboard;
  assert.match(dependencies.messages[1].text, /Свободное время/);
  assert.equal(
    keyboard.flat().some((button) =>
      button.callback_data.includes(":slot:")
    ),
    true
  );
  assert.equal(
    keyboard.flat().some(
      (button) =>
        button.callback_data === "request:42:slot:29959740"
    ),
    false
  );
  assert.equal(
    keyboard.at(-1)[0].text,
    "✍️ Другая дата и время"
  );
});

test("master absence removes that date from appointment slots", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-18T06:00:00.000Z");
  dependencies.repository.getRequestSchedulingDetails = async () => ({
    id: 42,
    duration_minutes: 60,
    assigned_master_id: 7,
    workDays: [1, 2, 3, 4, 5, 6],
    slotTimes: ["10:00", "12:00", "14:00", "16:00"],
  });
  dependencies.repository.listMasterAbsences = async () => [{
    id: 9,
    master_id: 7,
    absence_type: "day_off",
    start_date: "2026-12-19",
    end_date: "2026-12-19",
  }];

  await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-absence-slots",
        data: "request:42:schedule",
        from: { id: 999 },
        message: { message_id: 58, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  const buttons = dependencies.messages[1].options.reply_markup.inline_keyboard.flat();
  assert.equal(buttons.some((button) => /19\.12/.test(button.text)), false);
  assert.equal(buttons.some((button) => /21\.12/.test(button.text)), true);
});

test("admin can open business schedule", async () => {
  const dependencies = createDependencies();
  const update = createUpdate("⚙️ Расписание");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "business_schedule");
  assert.match(dependencies.messages[0].text, /Пн, Вт, Ср, Чт, Пт, Сб/);
  const keyboard =
    dependencies.messages[0].options.reply_markup.inline_keyboard;
  assert.equal(keyboard[1][2].text, "▫️ Вс");
  assert.equal(keyboard[2][0].text, "🕐 Изменить время приёма");
  assert.equal(keyboard[3][0].text, "⏳ Изменение записи: 2 ч");
  assert.equal(keyboard[4][0].text, "🚘 Сервисных постов: 2");
});

test("admin can open master directory", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listServiceMasters = async () => [
    { id: 7, name: "Алексей", is_active: 1 },
  ];
  const update = createUpdate("👨‍🔧 Мастера");
  update.message.chat.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "masters");
  assert.match(dependencies.messages[0].text, /Алексей/);
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard[0][0]
      .callback_data,
    "master:7:settings"
  );
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard[0][1]
      .callback_data,
    "master:7:toggle"
  );
});

test("admin can open a master schedule inherited from the business", async () => {
  const dependencies = createDependencies();

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-settings",
        data: "master:7:settings",
        from: { id: 999 },
        message: { message_id: 13, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_settings");
  assert.match(dependencies.messages[1].text, /общий автосервиса/);
  assert.match(dependencies.messages[1].text, /10:00, 12:00, 14:00, 16:00/);
  assert.match(dependencies.messages[1].text, /Уведомления: ▫️ не подключены/);
  const buttons = dependencies.messages[1].options.reply_markup.inline_keyboard.flat();
  assert.equal(
    buttons.some((button) => button.callback_data === "master:7:services"),
    true
  );
  assert.equal(
    buttons.some((button) => button.callback_data === "master:7:telegram"),
    true
  );
});

test("admin can start Telegram setup for a master", async () => {
  const dependencies = createDependencies();
  let state;
  dependencies.repository.setConversationState = async (...args) => {
    state = args;
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-telegram",
        data: "master:7:telegram",
        from: { id: 999 },
        message: { message_id: 17, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_telegram_started");
  assert.equal(state[2], "awaiting_master_telegram_id");
  assert.deepEqual(state[3], { masterId: 7 });
  assert.match(dependencies.messages.at(-1).text, /нажать Start/);
});

test("admin connects a master Telegram ID and sends a test message", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_master_telegram_id",
    payload: { masterId: 7 },
  });
  let savedId;
  dependencies.repository.updateServiceMasterTelegramId = async (
    db,
    masterId,
    telegramUserId
  ) => {
    savedId = telegramUserId;
    return {
      id: masterId,
      name: "Алексей",
      is_active: 1,
      telegram_user_id: telegramUserId,
      workDays: null,
      slotTimes: null,
    };
  };
  const update = createUpdate("7777777");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_telegram_updated");
  assert.equal(savedId, "7777777");
  assert.equal(
    dependencies.messages.some(
      (message) => message.chatId === "7777777" && /Уведомления/.test(message.text)
    ),
    true
  );
  assert.equal(result.delivered, true);
});

test("admin can open and update a master's services", async () => {
  const dependencies = createDependencies();
  let services = [
    { id: 1, name: "Компьютерная диагностика", selected: 1 },
    { id: 2, name: "Шиномонтаж", selected: 0 },
  ];
  dependencies.repository.listMasterServices = async () => services;
  dependencies.repository.setMasterService = async (
    db,
    masterId,
    serviceId,
    selected
  ) => {
    services = services.map((service) =>
      Number(service.id) === serviceId
        ? { ...service, selected: selected ? 1 : 0 }
        : service
    );
    return { masterId, serviceId, selected };
  };

  const opened = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-services",
        data: "master:7:services",
        from: { id: 999 },
        message: { message_id: 14, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );
  assert.equal(opened.action, "master_services");
  assert.match(dependencies.messages[1].text, /1 из 2/);
  assert.equal(
    dependencies.messages[1].options.reply_markup.inline_keyboard[1][0]
      .callback_data,
    "master:7:service:2:add"
  );

  const updated = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-service-add",
        data: "master:7:service:2:add",
        from: { id: 999 },
        message: { message_id: 15, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );
  assert.equal(updated.action, "master_service_updated");
  assert.equal(updated.selected, true);
  assert.match(dependencies.messages.at(-1).text, /2 из 2/);
});

test("admin cannot remove a service while the master has active requests", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listMasterActiveRequestsForService = async () => [
    { id: 42, scheduled_at: "2026-12-24T07:00:00.000Z" },
  ];
  let changed = false;
  dependencies.repository.setMasterService = async () => {
    changed = true;
    return null;
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-service-remove",
        data: "master:7:service:1:remove",
        from: { id: 999 },
        message: { message_id: 15, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_service_in_use");
  assert.equal(changed, false);
  assert.match(dependencies.messages.at(-1).text, /#42/);
});

test("admin sees only masters eligible for the request service", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getRequestSchedulingDetails = async () => ({
    id: 42,
    service_id: 1,
    service_name: "Компьютерная диагностика",
    scheduled_duration_minutes: 60,
  });
  dependencies.repository.listEligibleServiceMasters = async () => [
    { id: 7, name: "Алексей", is_active: 1 },
  ];

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-request-master",
        data: "request:42:master",
        from: { id: 999 },
        message: { message_id: 15, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "request_master_selection");
  assert.equal(
    dependencies.messages[1].options.reply_markup.inline_keyboard[0][0]
      .callback_data,
    "request:42:master:7"
  );
});

test("stale master button cannot assign an ineligible master", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getRequestSchedulingDetails = async () => ({
    id: 42,
    service_id: 2,
    service_name: "Шиномонтаж",
    scheduled_duration_minutes: 60,
  });
  dependencies.repository.isMasterEligibleForService = async () => false;
  let assigned = false;
  dependencies.repository.assignRequestMaster = async () => {
    assigned = true;
    return null;
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-stale-master",
        data: "request:42:master:7",
        from: { id: 999 },
        message: { message_id: 15, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "request_master_service_rejected");
  assert.equal(assigned, false);
});

test("admin can disable a working day for one master", async () => {
  const dependencies = createDependencies();
  let savedSchedule;
  dependencies.repository.updateServiceMasterSchedule = async (
    db,
    masterId,
    schedule
  ) => {
    savedSchedule = schedule;
    return { id: masterId, name: "Алексей", is_active: 1, ...schedule };
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-day",
        data: "master:7:day:6",
        from: { id: 999 },
        message: { message_id: 14, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_schedule_day_updated");
  assert.deepEqual(savedSchedule.workDays, [1, 2, 3, 4, 5]);
  assert.match(dependencies.messages[1].text, /индивидуальный/);
});

test("admin can set personal appointment times for a master", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_master_schedule_times",
    payload: { masterId: 7 },
  });
  let savedSchedule;
  dependencies.repository.updateServiceMasterSchedule = async (
    db,
    masterId,
    schedule
  ) => {
    savedSchedule = schedule;
    return { id: masterId, name: "Алексей", is_active: 1, ...schedule };
  };
  const update = createUpdate("09:00 13:00 17:00");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_schedule_times_updated");
  assert.deepEqual(savedSchedule.slotTimes, ["09:00", "13:00", "17:00"]);
  assert.match(dependencies.messages[1].text, /09:00, 13:00, 17:00/);
});

test("admin can view future master absences", async () => {
  const dependencies = createDependencies();
  dependencies.repository.listMasterAbsences = async () => [{
    id: 9,
    master_id: 7,
    absence_type: "vacation",
    start_date: "2026-12-25",
    end_date: "2026-12-31",
  }];

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-absences",
        data: "master:7:absences",
        from: { id: 999 },
        message: { message_id: 16, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_absences");
  assert.match(dependencies.messages[1].text, /Отпуск: 25\.12\.2026–31\.12\.2026/);
  assert.match(
    dependencies.messages[1].options.reply_markup.inline_keyboard[0][0].callback_data,
    /absence_delete:9$/
  );
});

test("admin can add a dated master absence", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-22T08:00:00.000Z");
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_master_absence_dates",
    payload: { masterId: 7, absenceType: "vacation" },
  });
  let savedAbsence;
  dependencies.repository.createMasterAbsence = async (
    db,
    masterId,
    absenceType,
    startDate,
    endDate
  ) => {
    savedAbsence = { masterId, absenceType, startDate, endDate };
    return {
      id: 9,
      master_id: masterId,
      absence_type: absenceType,
      start_date: startDate,
      end_date: endDate,
    };
  };
  const update = createUpdate("25.12.2026–31.12.2026");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "master_absence_created");
  assert.deepEqual(savedAbsence, {
    masterId: 7,
    absenceType: "vacation",
    startDate: "2026-12-25",
    endDate: "2026-12-31",
  });
  assert.match(dependencies.messages[0].text, /25\.12\.2026–31\.12\.2026/);
});

test("admin can assign a master to a request", async () => {
  const dependencies = createDependencies();
  dependencies.repository.assignRequestMaster = async () => ({
    id: 42,
    assigned_master_id: 7,
    master_name: "Алексей",
    master_telegram_user_id: "7777777",
    customer_name: "Иван",
    service_name: "Диагностика",
    problem_text: "Стук в подвеске",
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-master-assign",
        data: "request:42:master:7",
        from: { id: 999 },
        message: { message_id: 12, chat: { id: 999 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "request_master_assigned");
  assert.equal(
    dependencies.messages.some(
      (message) => message.chatId === 999 && /Алексей/.test(message.text)
    ),
    true
  );
  assert.equal(dependencies.messages.at(-1).chatId, "7777777");
  assert.match(dependencies.messages.at(-1).text, /назначена заявка #42/);
});

test("admin can update appointment change notice", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_business_change_notice",
    payload: {},
  });
  let savedSchedule;
  dependencies.repository.updateBusinessSchedule = async (db, schedule) => {
    savedSchedule = schedule;
    return schedule;
  };
  const update = createUpdate("4");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "business_change_notice_updated");
  assert.equal(savedSchedule.changeNoticeHours, 4);
  assert.match(dependencies.messages[1].text, /не позднее чем за 4 ч/);
});

test("admin can update service post count", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_business_post_count",
    payload: {},
  });
  let savedSchedule;
  dependencies.repository.updateBusinessSchedule = async (db, schedule) => {
    savedSchedule = schedule;
    return schedule;
  };
  const update = createUpdate("3");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "business_post_count_updated");
  assert.equal(savedSchedule.postCount, 3);
  assert.match(dependencies.messages[1].text, /Сервисных постов: 3/);
});

test("admin can toggle a working day", async () => {
  const dependencies = createDependencies();
  let savedSchedule;
  dependencies.repository.updateBusinessSchedule = async (db, schedule) => {
    savedSchedule = schedule;
    return schedule;
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-schedule-day",
        data: "business_schedule:day:7",
        from: { id: 999 },
        message: { message_id: 70, chat: { id: 999 } },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "business_schedule_day_updated");
  assert.deepEqual(savedSchedule.workDays, [1, 2, 3, 4, 5, 6, 7]);
  assert.match(dependencies.messages[1].text, /Вс/);
});

test("admin can update appointment times", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_business_schedule_times",
    payload: {},
  });
  let savedSchedule;
  dependencies.repository.updateBusinessSchedule = async (db, schedule) => {
    savedSchedule = schedule;
    return schedule;
  };
  const update = createUpdate("09:30 13:00 17:30");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "business_schedule_times_updated");
  assert.deepEqual(savedSchedule.slotTimes, ["09:30", "13:00", "17:30"]);
  assert.equal(dependencies.messages.length, 2);
  assert.match(dependencies.messages[0].text, /обновлено/);
  assert.match(dependencies.messages[1].text, /09:30, 13:00, 17:30/);
  assert.equal(
    dependencies.messages[1].options.reply_markup.inline_keyboard[2][0].text,
    "🕐 Изменить время приёма"
  );
});

test("admin can switch to custom appointment time", async () => {
  const dependencies = createDependencies();
  let savedState;
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload,
    ttlMinutes
  ) => {
    savedState = { telegramUserId, step, payload, ttlMinutes };
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-custom-schedule",
        data: "request:42:custom_schedule",
        from: { id: 999 },
        message: { message_id: 58, chat: { id: 999 } },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "custom_schedule_started");
  assert.deepEqual(savedState, {
    telegramUserId: 999,
    step: "awaiting_schedule_datetime",
    payload: { requestId: 42 },
    ttlMinutes: 15,
  });
  assert.match(dependencies.messages[1].text, /дату и время/);
});

test("admin selects a free slot and customer is notified", async () => {
  const dependencies = createDependencies();
  const epochMinutes = Math.floor(
    new Date("2026-12-19T07:00:00.000Z").getTime() / 60_000
  );
  dependencies.repository.scheduleServiceRequest = async (
    db,
    requestId,
    scheduledAt
  ) => ({
    id: requestId,
    scheduled_at: scheduledAt,
    customer_telegram_user_id: "200",
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-slot",
        data: `request:42:slot:${epochMinutes}`,
        from: { id: 999 },
        message: { message_id: 59, chat: { id: 999 } },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "request_scheduled_from_slot");
  assert.equal(result.scheduledAt, "2026-12-19T07:00:00.000Z");
  assert.equal(dependencies.messages.length, 4);
  assert.equal(dependencies.messages[3].chatId, "200");
  assert.match(dependencies.messages[3].text, /19\.12\.2026 10:00/);
});

test("occupied slot selection is rejected", async () => {
  const dependencies = createDependencies();
  dependencies.repository.scheduleServiceRequest = async () => null;

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-busy-slot",
        data: "request:42:slot:29975040",
        from: { id: 999 },
        message: { message_id: 60, chat: { id: 999 } },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "appointment_slot_rejected");
  assert.match(dependencies.messages[0].text, /уже занято/);
});

test("admin schedules a visit and customer is notified", async () => {
  const dependencies = createDependencies();
  let savedSchedule;
  let cleared = false;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_schedule_datetime",
    payload: { requestId: 42 },
  });
  dependencies.repository.scheduleServiceRequest = async (
    db,
    requestId,
    scheduledAt
  ) => {
    savedSchedule = { requestId, scheduledAt };
    return {
      id: requestId,
      scheduled_at: scheduledAt,
      customer_telegram_user_id: "200",
    };
  };
  dependencies.repository.clearConversationState = async () => {
    cleared = true;
  };
  dependencies.now = () => new Date("2026-12-17T08:00:00.000Z");
  const update = createUpdate("18.12.2026 10:30");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.deepEqual(savedSchedule, {
    requestId: 42,
    scheduledAt: "2026-12-18T07:30:00.000Z",
  });
  assert.equal(cleared, true);
  assert.equal(result.action, "request_scheduled");
  assert.equal(dependencies.messages.length, 2);
  assert.equal(dependencies.messages[1].chatId, "200");
  assert.match(dependencies.messages[1].text, /18\.12\.2026 10:30/);
});

test("invalid visit date keeps scheduling active", async () => {
  const dependencies = createDependencies();
  let scheduled = false;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_schedule_datetime",
    payload: { requestId: 42 },
  });
  dependencies.repository.scheduleServiceRequest = async () => {
    scheduled = true;
  };
  dependencies.now = () => new Date("2026-12-17T08:00:00.000Z");
  const update = createUpdate("31.02.2027 10:30");
  update.message.chat.id = 999;
  update.message.from.id = 999;

  const result = await handleTelegramUpdate(
    update,
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "schedule_datetime_invalid");
  assert.equal(scheduled, false);
  assert.match(dependencies.messages[0].text, /не существует/);
});

test("non-admin callback is denied", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    {
      update_id: 3,
      callback_query: {
        id: "callback-2",
        data: "request:42:accepted",
        from: { id: 200 },
        message: {
          message_id: 56,
          chat: { id: 200 },
        },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "admin_action_denied");
});

test("customer can confirm a scheduled visit", async () => {
  const dependencies = createDependencies();
  dependencies.repository.confirmCustomerAppointment = async () => ({
    id: 42,
    scheduled_at: "2026-12-21T07:00:00.000Z",
    first_name: "Иван",
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-confirm-visit",
        data: "appointment:42:confirm",
        from: { id: 200 },
        message: { message_id: 71, chat: { id: 200 } },
      },
    },
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "appointment_confirmed",
    requestId: 42,
  });
  assert.equal(dependencies.messages.length, 4);
  assert.match(dependencies.messages[2].text, /подтвердили визит/);
  assert.equal(dependencies.messages[3].chatId, "999");
  assert.match(dependencies.messages[3].text, /Клиент подтвердил/);
  assert.equal(
    dependencies.messages[1].replyMarkup.inline_keyboard[0][0].text,
    "🔄 Перенести визит"
  );
});

test("customer sees only free slots when rescheduling", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-18T06:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-18T10:00:00.000Z",
    scheduled_duration_minutes: 60,
  });
  dependencies.repository.listBookedAppointments = async () => [
    {
      id: 90,
      scheduled_at: "2026-12-18T09:00:00.000Z",
      scheduled_end_at: "2026-12-18T10:00:00.000Z",
      service_post: 1,
    },
    {
      id: 91,
      scheduled_at: "2026-12-18T09:00:00.000Z",
      scheduled_end_at: "2026-12-18T10:00:00.000Z",
      service_post: 2,
    },
  ];

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-reschedule-visit",
        data: "appointment:42:reschedule",
        from: { id: 200 },
        message: { message_id: 72, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_reschedule_slots_shown");
  const keyboard =
    dependencies.messages[1].options.reply_markup.inline_keyboard.flat();
  assert.equal(
    keyboard.some((button) =>
      button.callback_data.startsWith("appointment:42:slot:")
    ),
    true
  );
  assert.equal(
    keyboard.some(
      (button) =>
        button.callback_data === "appointment:42:slot:29959740"
    ),
    false
  );
});

test("customer cannot reschedule inside the notice period", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-18T06:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-18T07:30:00.000Z",
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-reschedule-too-late",
        data: "appointment:42:reschedule",
        from: { id: 200 },
        message: { message_id: 72, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_reschedule_too_late");
  assert.match(dependencies.messages[1].text, /свяжитесь с администратором/);
});

test("customer can move a visit to a free slot", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-19T10:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-21T07:00:00.000Z",
    assigned_master_id: null,
  });
  const epochMinutes = Math.floor(
    new Date("2026-12-22T08:00:00.000Z").getTime() / 60_000
  );
  dependencies.repository.rescheduleCustomerAppointment = async (
    db,
    requestId,
    telegramUserId,
    scheduledAt
  ) => ({
    id: requestId,
    previous_scheduled_at: "2026-12-21T07:00:00.000Z",
    scheduled_at: scheduledAt,
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-new-slot",
        data: `appointment:42:slot:${epochMinutes}`,
        from: { id: 200 },
        message: { message_id: 73, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "appointment_rescheduled",
    requestId: 42,
    scheduledAt: "2026-12-22T08:00:00.000Z",
  });
  assert.match(dependencies.messages[2].text, /Визит перенесён/);
  assert.equal(
    dependencies.messages[2].options.reply_markup.inline_keyboard[0][0].text,
    "✅ Подтвердить визит"
  );
  assert.equal(dependencies.messages[3].chatId, "999");
  assert.match(dependencies.messages[3].text, /Клиент перенёс визит/);
});

test("customer appointment action is rejected when ownership does not match", async () => {
  const dependencies = createDependencies();

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-foreign-visit",
        data: "appointment:42:confirm",
        from: { id: 201 },
        message: { message_id: 74, chat: { id: 201 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_confirmation_rejected");
  assert.equal(dependencies.messages.length, 1);
  assert.match(dependencies.messages[0].text, /запись изменилась/);
});

test("customer can start appointment cancellation", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-20T07:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-21T07:00:00.000Z",
  });
  let savedState;
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload,
    ttlMinutes
  ) => {
    savedState = { telegramUserId, step, payload, ttlMinutes };
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-cancel-visit",
        data: "appointment:42:cancel",
        from: { id: 200 },
        message: { message_id: 75, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_cancel_reason_started");
  assert.deepEqual(savedState, {
    telegramUserId: 200,
    step: "awaiting_appointment_cancel_reason",
    payload: { requestId: 42 },
    ttlMinutes: 15,
  });
  assert.match(dependencies.messages[1].text, /причину отмены/);
});

test("customer cannot cancel inside the notice period", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-19T10:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-19T11:00:00.000Z",
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-cancel-too-late",
        data: "appointment:42:cancel",
        from: { id: 200 },
        message: { message_id: 75, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_cancel_too_late");
  assert.match(dependencies.messages[1].text, /свяжитесь с администратором/);
});

test("customer cancellation reason requires final confirmation", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_appointment_cancel_reason",
    payload: { requestId: 42 },
  });
  let savedState;
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload
  ) => {
    savedState = { telegramUserId, step, payload };
  };

  const result = await handleTelegramUpdate(
    createUpdate("Планы изменились"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_cancel_confirmation_requested");
  assert.deepEqual(savedState, {
    telegramUserId: 200,
    step: "awaiting_appointment_cancel_confirmation",
    payload: { requestId: 42, reason: "Планы изменились" },
  });
  const keyboard =
    dependencies.messages[0].options.reply_markup.inline_keyboard;
  assert.equal(keyboard[0][0].text, "✅ Да, отменить визит");
  assert.equal(keyboard[1][0].text, "↩️ Нет, оставить запись");
});

test("customer confirms cancellation and admin is notified", async () => {
  const dependencies = createDependencies();
  dependencies.now = () => new Date("2026-12-19T10:00:00.000Z");
  dependencies.repository.getCustomerScheduledRequest = async () => ({
    id: 42,
    scheduled_at: "2026-12-21T07:00:00.000Z",
  });
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_appointment_cancel_confirmation",
    payload: { requestId: 42, reason: "Планы изменились" },
  });
  dependencies.repository.cancelCustomerAppointment = async () => ({
    id: 42,
    scheduled_at: "2026-12-21T07:00:00.000Z",
    customer_cancel_reason: "Планы изменились",
    first_name: "Иван",
  });
  let cleared = false;
  dependencies.repository.clearConversationState = async () => {
    cleared = true;
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-confirm-cancel",
        data: "appointment:42:cancel_confirm",
        from: { id: 200 },
        message: { message_id: 76, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.deepEqual(result, {
    handled: true,
    action: "appointment_cancelled",
    requestId: 42,
  });
  assert.equal(cleared, true);
  assert.match(dependencies.messages[2].text, /время снова свободно/i);
  assert.equal(dependencies.messages[3].chatId, "999");
  assert.match(dependencies.messages[3].text, /Планы изменились/);
  assert.match(dependencies.messages[3].text, /21\.12\.2026 10:00/);
});

test("customer can keep the appointment at final cancellation step", async () => {
  const dependencies = createDependencies();
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_appointment_cancel_confirmation",
    payload: { requestId: 42, reason: "Планы изменились" },
  });

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-keep-visit",
        data: "appointment:42:cancel_keep",
        from: { id: 200 },
        message: { message_id: 77, chat: { id: 200 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test", ADMIN_CHAT_ID: "999" },
    dependencies
  );

  assert.equal(result.action, "appointment_cancel_kept");
  assert.match(dependencies.messages[2].text, /оставлен без изменений/);
});

test("request button starts a guided request", async () => {
  const dependencies = createDependencies();
  let savedState;
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step
  ) => {
    savedState = { telegramUserId, step };
  };

  const result = await handleTelegramUpdate(
    createUpdate("📝 Оставить заявку"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_service_selection");
  assert.deepEqual(savedState, {
    telegramUserId: 200,
    step: "awaiting_request_service",
  });
  assert.match(dependencies.messages[0].text, /Выберите услугу/);
  assert.equal(
    dependencies.messages[0].options.reply_markup.inline_keyboard[0][0]
      .callback_data,
    "new_request:service:1"
  );
});

test("selected service is saved before problem description", async () => {
  const dependencies = createDependencies();
  let savedState;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_request_service",
  });
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload
  ) => {
    savedState = { telegramUserId, step, payload };
  };

  const result = await handleTelegramUpdate(
    {
      callback_query: {
        id: "callback-service",
        data: "new_request:service:1",
        from: { id: 200 },
        message: { message_id: 80, chat: { id: 100 } },
      },
    },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_service_saved");
  assert.deepEqual(savedState, {
    telegramUserId: 200,
    step: "awaiting_problem",
    payload: {
      serviceId: 1,
      serviceName: "Диагностика",
      durationMinutes: 60,
    },
  });
  assert.match(dependencies.messages.at(-1).text, /Опишите проблему/);
});

test("ordinary text advances a guided request to phone", async () => {
  const dependencies = createDependencies();
  let savedState;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_problem",
  });
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload
  ) => {
    savedState = { telegramUserId, step, payload };
  };

  const result = await handleTelegramUpdate(
    createUpdate("Появился стук в передней подвеске"),
    {
      DB: {},
      TELEGRAM_BOT_TOKEN: "test",
      ADMIN_CHAT_ID: "999",
    },
    dependencies
  );

  assert.equal(result.action, "request_problem_saved");
  assert.deepEqual(savedState, {
    telegramUserId: 200,
    step: "awaiting_phone",
    payload: {
      problemText: "Появился стук в передней подвеске",
    },
  });
  assert.match(dependencies.messages[0].text, /телефон/i);
});

test("phone advances guided request to confirmation", async () => {
  const dependencies = createDependencies();
  let savedState;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_phone",
    payload: { problemText: "Появился стук в передней подвеске" },
  });
  dependencies.repository.setConversationState = async (
    db,
    telegramUserId,
    step,
    payload
  ) => {
    savedState = { telegramUserId, step, payload };
  };

  const result = await handleTelegramUpdate(
    createUpdate("+7 999 123-45-67"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_preview");
  assert.equal(savedState.step, "awaiting_confirmation");
  assert.equal(savedState.payload.phone, "+79991234567");
  assert.match(dependencies.messages[0].text, /Проверьте заявку/);
});

test("confirmation creates request and saves phone", async () => {
  const dependencies = createDependencies();
  let savedPhone;
  dependencies.repository.getConversationState = async () => ({
    step: "awaiting_confirmation",
    payload: {
      problemText: "Появился стук в передней подвеске",
      phone: "+79991234567",
    },
  });
  dependencies.repository.updateCustomerPhone = async (
    db,
    customerId,
    phone
  ) => {
    savedPhone = { customerId, phone };
  };

  const result = await handleTelegramUpdate(
    createUpdate("✅ Отправить заявку"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_created");
  assert.deepEqual(savedPhone, {
    customerId: 7,
    phone: "+79991234567",
  });
});

test("cancel button clears a guided request", async () => {
  const dependencies = createDependencies();
  let cleared = false;
  dependencies.repository.clearConversationState = async () => {
    cleared = true;
  };

  const result = await handleTelegramUpdate(
    createUpdate("❌ Отмена"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "request_cancelled");
  assert.equal(cleared, true);
  assert.match(dependencies.messages[0].text, /отменено/);
});

test("non-message update is ignored", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    { update_id: 1 },
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.deepEqual(result, { handled: false });
  assert.equal(dependencies.messages.length, 0);
});

test("fallback sends only one message", async () => {
  const dependencies = createDependencies();
  const result = await handleTelegramUpdate(
    createUpdate("Обычный текст вне сценария"),
    { DB: {}, TELEGRAM_BOT_TOKEN: "test" },
    dependencies
  );

  assert.equal(result.action, "fallback");
  assert.equal(dependencies.messages.length, 1);
});
