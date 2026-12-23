import {
  buildVisitSlots,
  filterAvailableVisitSlots,
  appointmentActionMenu,
  canCustomerChangeAppointment,
  buildHelpText,
  formatBusinessSchedule,
  formatAdminRequest,
  formatAdminRequestList,
  formatActiveRequest,
  formatCustomerRequests,
  formatMasterAssignmentNotification,
  formatMasterScheduleNotification,
  formatMasterStatusNotification,
  formatRequestPreview,
  formatRequestConfirmation,
  formatScheduleNotification,
  formatServiceList,
  formatStatusNotification,
  formatVisitDateTime,
  parseCommand,
  parseScheduleTimes,
  parseVisitDateTime,
  validateProblemText,
  validatePhone,
} from "./domain.js";
import { analyzeServiceProblem } from "./ai.js";
import {
  clearConversationState,
  assignRequestMaster,
  cancelCustomerAppointment,
  confirmCustomerAppointment,
  createMasterAbsence,
  createServiceRequest,
  createServiceMaster,
  deleteMasterAbsence,
  getActiveService,
  getAdminRequest,
  getBusinessSchedule,
  getConversationState,
  getCustomerScheduledRequest,
  getServiceMaster,
  getRequestSchedulingDetails,
  isMasterAbsentOnDate,
  isMasterEligibleForService,
  listAdminRequestsPage,
  listActiveRequests,
  listActiveServices,
  listCustomerRequests,
  listBookedAppointments,
  listEligibleServiceMasters,
  listMasterAbsences,
  listMasterActiveRequestsForService,
  listMasterAppointmentsInRange,
  listMasterServices,
  listServiceMasters,
  scheduleServiceRequest,
  rescheduleCustomerAppointment,
  setConversationState,
  setMasterService,
  toggleServiceMaster,
  updateServiceMasterSchedule,
  updateServiceMasterTelegramId,
  updateBusinessSchedule,
  updateCustomerPhone,
  updateServiceRequestStatus,
  upsertCustomer,
} from "./repository.js";
import {
  answerTelegramCallback,
  editTelegramMessageText,
  editTelegramReplyMarkup,
  sendTelegramMessage,
} from "./telegram.js";

const defaultRepository = {
  clearConversationState,
  assignRequestMaster,
  cancelCustomerAppointment,
  confirmCustomerAppointment,
  createMasterAbsence,
  createServiceRequest,
  createServiceMaster,
  deleteMasterAbsence,
  getActiveService,
  getAdminRequest,
  getBusinessSchedule,
  getConversationState,
  getCustomerScheduledRequest,
  getServiceMaster,
  getRequestSchedulingDetails,
  isMasterAbsentOnDate,
  isMasterEligibleForService,
  listAdminRequestsPage,
  listActiveRequests,
  listActiveServices,
  listCustomerRequests,
  listBookedAppointments,
  listEligibleServiceMasters,
  listMasterAbsences,
  listMasterActiveRequestsForService,
  listMasterAppointmentsInRange,
  listMasterServices,
  listServiceMasters,
  scheduleServiceRequest,
  rescheduleCustomerAppointment,
  setConversationState,
  setMasterService,
  toggleServiceMaster,
  updateServiceMasterSchedule,
  updateServiceMasterTelegramId,
  updateBusinessSchedule,
  updateCustomerPhone,
  updateServiceRequestStatus,
  upsertCustomer,
};

const BUTTONS = Object.freeze({
  services: "🔧 Услуги",
  request: "📝 Оставить заявку",
  help: "ℹ️ Помощь",
  cancel: "❌ Отмена",
  sharePhone: "📱 Поделиться телефоном",
  confirm: "✅ Отправить заявку",
  myRequests: "📋 Мои заявки",
  adminRequests: "📥 Активные заявки",
  archive: "🗂 Архив",
  businessSchedule: "⚙️ Расписание",
  masters: "👨‍🔧 Мастера",
});

function businessChangeNoticeHours(schedule) {
  return Number.isInteger(schedule?.changeNoticeHours)
    ? schedule.changeNoticeHours
    : 2;
}

function mainMenu(chatId, adminChatId) {
  const keyboard = [
    [
      { text: BUTTONS.services },
      { text: BUTTONS.request },
    ],
    [{ text: BUTTONS.myRequests }, { text: BUTTONS.help }],
  ];

  if (
    adminChatId &&
    String(chatId) === String(adminChatId)
  ) {
    keyboard.push([
      { text: BUTTONS.adminRequests },
      { text: BUTTONS.businessSchedule },
    ]);
    keyboard.push([
      { text: BUTTONS.masters },
      { text: BUTTONS.archive },
    ]);
  }

  return {
    reply_markup: {
      keyboard,
      resize_keyboard: true,
      input_field_placeholder: "Выберите действие",
    },
  };
}

const cancelMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "Опишите проблему",
  },
};

const phoneMenu = {
  reply_markup: {
    keyboard: [
      [{ text: BUTTONS.sharePhone, request_contact: true }],
      [{ text: BUTTONS.cancel }],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "+7 999 123-45-67",
  },
};

const confirmationMenu = {
  reply_markup: {
    keyboard: [
      [{ text: BUTTONS.confirm }],
      [{ text: BUTTONS.cancel }],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "Подтвердите заявку",
  },
};

const scheduleMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "18.12.2026 10:30",
  },
};

const scheduleTimesMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "10:00 12:00 14:00 16:00",
  },
};

const changeNoticeMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "2",
  },
};

const postCountMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "2",
  },
};

const masterNameMenu = {
  reply_markup: {
    keyboard: [[{ text: BUTTONS.cancel }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "Имя мастера",
  },
};

function masterDirectoryMenu(masters) {
  return {
    inline_keyboard: [
      ...masters.map((master) => [
        {
          text: `⚙️ ${master.name}`,
          callback_data: `master:${master.id}:settings`,
        },
        {
          text: Number(master.is_active) === 1 ? "✅ Работает" : "▫️ Выключен",
          callback_data: `master:${master.id}:toggle`,
        },
      ]),
      [{ text: "➕ Добавить мастера", callback_data: "master:add" }],
    ],
  };
}

function requestMasterMenu(requestId, masters) {
  return {
    inline_keyboard: masters.map((master) => [
      {
        text: `👨‍🔧 ${master.name}`,
        callback_data: `request:${requestId}:master:${master.id}`,
      },
    ]),
  };
}

function masterServicesMenu(masterId, services) {
  return {
    inline_keyboard: [
      ...services.map((service) => {
        const selected = Number(service.selected) === 1;
        return [{
          text: `${selected ? "✅" : "▫️"} ${service.name}`,
          callback_data:
            `master:${masterId}:service:${service.id}:${selected ? "remove" : "add"}`,
        }];
      }),
      [{ text: "↩️ К настройкам мастера", callback_data: `master:${masterId}:settings` }],
    ],
  };
}

function formatMasterServices(master, services) {
  const selected = services.filter((service) => Number(service.selected) === 1);
  return [
    `🔧 Специализация мастера ${master.name}`,
    "",
    selected.length
      ? `Выполняет услуг: ${selected.length} из ${services.length}.`
      : "⚠️ Мастер пока не выполняет ни одной услуги.",
    "",
    "Нажмите на услугу, чтобы включить или выключить её.",
    "Мастер будет доступен для назначения только по отмеченным услугам.",
  ].join("\n");
}

function formatMasterDirectory(masters) {
  if (!masters.length) {
    return "👨‍🔧 Мастера пока не добавлены.";
  }
  return [
    "👨‍🔧 Мастера автосервиса",
    "",
    ...masters.map(
      (master) =>
        `${Number(master.is_active) === 1 ? "✅" : "▫️"} ${master.name}`
    ),
    "",
    "⚙️ — личное расписание. Вторая кнопка включает или выключает мастера.",
  ].join("\n");
}

function parseStoredArray(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function effectiveMasterSchedule(master, businessSchedule) {
  const masterWorkDays = master?.workDays ||
    parseStoredArray(master?.master_work_days_json);
  const masterSlotTimes = master?.slotTimes ||
    parseStoredArray(master?.master_slot_times_json);
  return {
    ...businessSchedule,
    workDays: masterWorkDays || businessSchedule.workDays,
    slotTimes: masterSlotTimes || businessSchedule.slotTimes,
  };
}

function scheduleAllowsDateTime(scheduledAt, schedule) {
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return false;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Moscow",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  const weekday = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  }[parts.weekday];
  const time = `${parts.hour}:${parts.minute}`;
  return schedule.workDays.includes(weekday) && schedule.slotTimes.includes(time);
}

function moscowDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Moscow",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function parseLocalDate(day, month, year) {
  const numericDay = Number(day);
  const numericMonth = Number(month);
  const numericYear = Number(year);
  const date = new Date(Date.UTC(numericYear, numericMonth - 1, numericDay));
  if (
    date.getUTCFullYear() !== numericYear ||
    date.getUTCMonth() !== numericMonth - 1 ||
    date.getUTCDate() !== numericDay
  ) {
    return null;
  }
  return `${String(numericYear).padStart(4, "0")}-${String(numericMonth).padStart(2, "0")}-${String(numericDay).padStart(2, "0")}`;
}

function parseMasterAbsenceDates(text, currentTime = new Date()) {
  const match = String(text || "").trim().match(
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s*[-–—]\s*(\d{1,2})\.(\d{1,2})\.(\d{4}))?$/
  );
  if (!match) {
    return {
      ok: false,
      message: "Введите одну дату или период: 25.12.2026 либо 25.12.2026–31.12.2026.",
    };
  }
  const startDate = parseLocalDate(match[1], match[2], match[3]);
  const endDate = match[4]
    ? parseLocalDate(match[4], match[5], match[6])
    : startDate;
  if (!startDate || !endDate) {
    return { ok: false, message: "Такой даты не существует." };
  }
  if (endDate < startDate) {
    return { ok: false, message: "Конец периода не может быть раньше начала." };
  }
  const today = moscowDateKey(currentTime);
  if (endDate < today) {
    return { ok: false, message: "Нельзя добавить отсутствие, которое уже закончилось." };
  }
  const durationDays = Math.round(
    (new Date(`${endDate}T00:00:00Z`) - new Date(`${startDate}T00:00:00Z`)) /
      86_400_000
  );
  if (durationDays > 366) {
    return { ok: false, message: "Период отсутствия не должен превышать 366 дней." };
  }
  return { ok: true, startDate, endDate };
}

function formatLocalDate(value) {
  const [year, month, day] = String(value).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
}

function absenceTypeLabel(type) {
  return {
    day_off: "🚫 Выходной",
    vacation: "🏖 Отпуск",
    sick: "🤒 Больничный",
  }[type] || "🚫 Отсутствие";
}

function dateRangeLabel(absence) {
  const start = formatLocalDate(absence.start_date);
  const end = formatLocalDate(absence.end_date);
  return start === end ? start : `${start}–${end}`;
}

function filterSlotsByMasterAbsences(slots, absences = []) {
  return slots.filter((slot) => {
    const date = moscowDateKey(slot.value);
    return !absences.some(
      (absence) => absence.start_date <= date && absence.end_date >= date
    );
  });
}

function formatMasterAbsences(master, absences) {
  if (!absences.length) {
    return `📆 Отсутствия мастера ${master.name}\n\nБудущих выходных, отпусков и больничных нет.`;
  }
  return [
    `📆 Отсутствия мастера ${master.name}`,
    "",
    ...absences.map(
      (absence) => `${absenceTypeLabel(absence.absence_type)}: ${dateRangeLabel(absence)}`
    ),
  ].join("\n");
}

function masterAbsencesMenu(masterId, absences) {
  return {
    inline_keyboard: [
      ...absences.map((absence) => [{
        text: `🗑 ${absenceTypeLabel(absence.absence_type)} · ${dateRangeLabel(absence)}`,
        callback_data: `master:${masterId}:absence_delete:${absence.id}`,
      }]),
      [{
        text: "➕ Добавить отсутствие",
        callback_data: `master:${masterId}:absence_add`,
      }],
      [{
        text: "↩️ К графику мастера",
        callback_data: `master:${masterId}:settings`,
      }],
    ],
  };
}

function masterAbsenceTypeMenu(masterId) {
  return {
    inline_keyboard: [
      [{ text: "🚫 Выходной", callback_data: `master:${masterId}:absence_type:day_off` }],
      [{ text: "🏖 Отпуск", callback_data: `master:${masterId}:absence_type:vacation` }],
      [{ text: "🤒 Больничный", callback_data: `master:${masterId}:absence_type:sick` }],
      [{ text: "❌ Отмена", callback_data: `master:${masterId}:absences` }],
    ],
  };
}

function formatMasterSchedule(master, businessSchedule) {
  const schedule = effectiveMasterSchedule(master, businessSchedule);
  const labels = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  return [
    `👨‍🔧 Мастер: ${master.name}`,
    `Статус: ${Number(master.is_active) === 1 ? "✅ работает" : "▫️ выключен"}`,
    `Уведомления: ${master.telegram_user_id ? `✅ подключены · ID ${master.telegram_user_id}` : "▫️ не подключены"}`,
    `График: ${master.workDays || master.slotTimes ? "индивидуальный" : "общий автосервиса"}`,
    `Рабочие дни: ${schedule.workDays.map((day) => labels[day - 1]).join(", ")}`,
    `Время приёма: ${schedule.slotTimes.join(", ")}`,
  ].join("\n");
}

function masterScheduleMenu(master, businessSchedule) {
  const schedule = effectiveMasterSchedule(master, businessSchedule);
  const activeDays = new Set(schedule.workDays);
  const labels = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const days = labels.map((label, index) => ({
    text: `${activeDays.has(index + 1) ? "✅" : "▫️"} ${label}`,
    callback_data: `master:${master.id}:day:${index + 1}`,
  }));
  return {
    inline_keyboard: [
      days.slice(0, 4),
      days.slice(4),
      [{
        text: "🕐 Изменить время приёма",
        callback_data: `master:${master.id}:times`,
      }],
      [{
        text: "📆 Выходные, отпуск, больничный",
        callback_data: `master:${master.id}:absences`,
      }],
      [{
        text: "🔧 Специализация",
        callback_data: `master:${master.id}:services`,
      }],
      [{
        text: "📲 Telegram-уведомления",
        callback_data: `master:${master.id}:telegram`,
      }],
      [{
        text: "↩️ Использовать общее расписание",
        callback_data: `master:${master.id}:reset_schedule`,
      }],
    ],
  };
}

function serviceSelectionMenu(services) {
  return {
    inline_keyboard: [
      ...services.map((service) => [
        {
          text: `${service.name} · ${service.duration_minutes || 60} мин.`,
          callback_data: `new_request:service:${service.id}`,
        },
      ]),
      [
        {
          text: "❓ Другое / не знаю",
          callback_data: "new_request:service:0",
        },
      ],
    ],
  };
}

function businessScheduleMenu(schedule) {
  const activeDays = new Set(schedule.workDays);
  const changeNoticeHours = businessChangeNoticeHours(schedule);
  const dayLabels = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const dayButtons = dayLabels.map((label, index) => {
    const day = index + 1;
    return {
      text: `${activeDays.has(day) ? "✅" : "▫️"} ${label}`,
      callback_data: `business_schedule:day:${day}`,
    };
  });

  return {
    inline_keyboard: [
      dayButtons.slice(0, 4),
      dayButtons.slice(4),
      [
        {
          text: "🕐 Изменить время приёма",
          callback_data: "business_schedule:times",
        },
      ],
      [
        {
          text: `⏳ Изменение записи: ${changeNoticeHours} ч`,
          callback_data: "business_schedule:change_notice",
        },
      ],
      [
        {
          text: `🚘 Сервисных постов: ${schedule.postCount || 2}`,
          callback_data: "business_schedule:post_count",
        },
      ],
    ],
  };
}

function adminStatusMenu(requestId, status = "new") {
  const actions = {
    new: [
      [
        { text: "✅ Принять", callback_data: `request:${requestId}:accepted` },
        { text: "❌ Отклонить", callback_data: `request:${requestId}:cancelled` },
      ],
    ],
    accepted: [
      [{ text: "📅 Назначить визит", callback_data: `request:${requestId}:schedule` }],
      [{ text: "👨‍🔧 Назначить мастера", callback_data: `request:${requestId}:master` }],
      [{ text: "🔧 В работу", callback_data: `request:${requestId}:in_progress` }],
      [{ text: "❌ Отклонить", callback_data: `request:${requestId}:cancelled` }],
    ],
    in_progress: [
      [{ text: "👨‍🔧 Сменить мастера", callback_data: `request:${requestId}:master` }],
      [{ text: "🏁 Завершить", callback_data: `request:${requestId}:completed` }],
      [{ text: "❌ Отменить", callback_data: `request:${requestId}:cancelled` }],
    ],
  };

  return { inline_keyboard: actions[status] || [] };
}


const ADMIN_REQUEST_PAGE_SIZE = 5;

function adminRequestBrowserMenu(
  scope,
  status,
  page,
  totalPages,
  requests = []
) {
  const activeFilters = [
    { key: "all", text: "Все" },
    { key: "new", text: "Новые" },
    { key: "accepted", text: "Принятые" },
    { key: "in_progress", text: "В работе" },
  ];
  const archiveFilters = [
    { key: "all", text: "Все" },
    { key: "completed", text: "Завершённые" },
    { key: "cancelled", text: "Отклонённые" },
  ];
  const filters = scope === "archive" ? archiveFilters : activeFilters;
  const rows = [];

  for (let index = 0; index < requests.length; index += 2) {
    rows.push(
      requests.slice(index, index + 2).map((request) => ({
        text: `📄 #${request.id}`,
        callback_data: `adminreq:view:${scope}:${status}:${page}:${request.id}`,
      }))
    );
  }

  for (let index = 0; index < filters.length; index += 2) {
    rows.push(
      filters.slice(index, index + 2).map((filter) => ({
        text: `${filter.key === status ? "✅ " : ""}${filter.text}`,
        callback_data: `adminreq:${scope}:${filter.key}:1`,
      }))
    );
  }

  const navigation = [];
  if (page > 1) {
    navigation.push({
      text: "⬅️ Назад",
      callback_data: `adminreq:${scope}:${status}:${page - 1}`,
    });
  }
  if (page < totalPages) {
    navigation.push({
      text: "Вперёд ➡️",
      callback_data: `adminreq:${scope}:${status}:${page + 1}`,
    });
  }
  if (navigation.length) rows.push(navigation);

  rows.push([
    {
      text: scope === "archive" ? "📥 Активные" : "🗂 Архив",
      callback_data:
        scope === "archive"
          ? "adminreq:active:all:1"
          : "adminreq:archive:all:1",
    },
  ]);

  return { inline_keyboard: rows };
}

function appointmentSlotMenu(requestId, slots) {
  const rows = [];
  for (let index = 0; index < slots.length; index += 2) {
    rows.push(
      slots.slice(index, index + 2).map((slot) => ({
        text: slot.label,
        callback_data: `request:${requestId}:slot:${Math.floor(
          new Date(slot.value).getTime() / 60_000
        )}`,
      }))
    );
  }

  rows.push([
    {
      text: "✍️ Другая дата и время",
      callback_data: `request:${requestId}:custom_schedule`,
    },
  ]);
  return { inline_keyboard: rows };
}

function customerRescheduleSlotMenu(requestId, slots) {
  const rows = [];
  for (let index = 0; index < slots.length; index += 2) {
    rows.push(
      slots.slice(index, index + 2).map((slot) => ({
        text: slot.label,
        callback_data: `appointment:${requestId}:slot:${Math.floor(
          new Date(slot.value).getTime() / 60_000
        )}`,
      }))
    );
  }
  return { inline_keyboard: rows };
}

function appointmentCancellationConfirmationMenu(requestId) {
  return {
    inline_keyboard: [
      [
        {
          text: "✅ Да, отменить визит",
          callback_data: `appointment:${requestId}:cancel_confirm`,
        },
      ],
      [
        {
          text: "↩️ Нет, оставить запись",
          callback_data: `appointment:${requestId}:cancel_keep`,
        },
      ],
    ],
  };
}

export async function handleTelegramUpdate(
  update,
  env,
  dependencies = {}
) {
  const callback = update?.callback_query;
  const repository =
    dependencies.repository || defaultRepository;
  const send =
    dependencies.sendTelegramMessage || sendTelegramMessage;
  const answerCallback =
    dependencies.answerTelegramCallback || answerTelegramCallback;
  const editReplyMarkup =
    dependencies.editTelegramReplyMarkup || editTelegramReplyMarkup;
  const editMessageText =
    dependencies.editTelegramMessageText || editTelegramMessageText;
  const telegramApi =
    dependencies.telegramApi ||
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
  const analyze =
    dependencies.analyzeServiceProblem || analyzeServiceProblem;
  const now = dependencies.now || (() => new Date());
  const notifyMaster = async (telegramUserId, text) => {
    if (!telegramUserId) return false;
    try {
      await send(telegramApi, telegramUserId, text);
      return true;
    } catch (error) {
      console.warn(
        "Master notification unavailable:",
        error instanceof Error ? error.message : "unknown error"
      );
      return false;
    }
  };
  const showAdminRequests = async (
    chatId,
    scope = "active",
    status = "all",
    page = 1,
    messageId = null
  ) => {
    const result = await repository.listAdminRequestsPage(env.DB, {
      scope,
      status,
      page,
      pageSize: ADMIN_REQUEST_PAGE_SIZE,
    });
    const text = formatAdminRequestList(result.requests, {
      scope,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
    });
    const options = {
      reply_markup: adminRequestBrowserMenu(
        scope,
        status,
        result.page,
        result.totalPages,
        result.requests
      ),
    };

    if (messageId) {
      await editMessageText(telegramApi, chatId, messageId, text, options);
    } else {
      await send(telegramApi, chatId, text, options);
    }

    return result;
  };

  if (callback) {
    const callbackChatId = callback.message?.chat?.id;
    const callbackData = String(callback.data || "");
    const statusMatch = callbackData.match(
      /^request:(\d+):(accepted|in_progress|completed|cancelled)$/
    );
    const scheduleMatch = callbackData.match(
      /^request:(\d+):schedule$/
    );
    const customScheduleMatch = callbackData.match(
      /^request:(\d+):custom_schedule$/
    );
    const slotMatch = callbackData.match(
      /^request:(\d+):slot:(\d+)$/
    );
    const businessDayMatch = callbackData.match(
      /^business_schedule:day:([1-7])$/
    );
    const businessTimesMatch = callbackData.match(
      /^business_schedule:times$/
    );
    const businessChangeNoticeMatch = callbackData.match(
      /^business_schedule:change_notice$/
    );
    const businessPostCountMatch = callbackData.match(
      /^business_schedule:post_count$/
    );
    const masterAddMatch = callbackData.match(/^master:add$/);
    const masterToggleMatch = callbackData.match(/^master:(\d+):toggle$/);
    const masterSettingsMatch = callbackData.match(/^master:(\d+):settings$/);
    const masterDayMatch = callbackData.match(/^master:(\d+):day:([1-7])$/);
    const masterTimesMatch = callbackData.match(/^master:(\d+):times$/);
    const masterTelegramMatch = callbackData.match(/^master:(\d+):telegram$/);
    const masterResetScheduleMatch = callbackData.match(
      /^master:(\d+):reset_schedule$/
    );
    const masterAbsencesMatch = callbackData.match(
      /^master:(\d+):absences$/
    );
    const masterAbsenceAddMatch = callbackData.match(
      /^master:(\d+):absence_add$/
    );
    const masterAbsenceTypeMatch = callbackData.match(
      /^master:(\d+):absence_type:(day_off|vacation|sick)$/
    );
    const masterAbsenceDeleteMatch = callbackData.match(
      /^master:(\d+):absence_delete:(\d+)$/
    );
    const masterServicesMatch = callbackData.match(
      /^master:(\d+):services$/
    );
    const masterServiceToggleMatch = callbackData.match(
      /^master:(\d+):service:(\d+):(add|remove)$/
    );
    const requestMasterMatch = callbackData.match(
      /^request:(\d+):master$/
    );
    const requestMasterAssignMatch = callbackData.match(
      /^request:(\d+):master:(\d+)$/
    );
    const newRequestServiceMatch = callbackData.match(
      /^new_request:service:(\d+)$/
    );
    const appointmentConfirmMatch = callbackData.match(
      /^appointment:(\d+):confirm$/
    );
    const appointmentRescheduleMatch = callbackData.match(
      /^appointment:(\d+):reschedule$/
    );
    const appointmentSlotMatch = callbackData.match(
      /^appointment:(\d+):slot:(\d+)$/
    );
    const appointmentCancelMatch = callbackData.match(
      /^appointment:(\d+):cancel$/
    );
    const appointmentCancelConfirmMatch = callbackData.match(
      /^appointment:(\d+):cancel_confirm$/
    );
    const appointmentCancelKeepMatch = callbackData.match(
      /^appointment:(\d+):cancel_keep$/
    );
    const adminRequestPageMatch = callbackData.match(
      /^adminreq:(active|archive):(all|new|accepted|in_progress|completed|cancelled):(\d+)$/
    );
    const adminRequestViewMatch = callbackData.match(
      /^adminreq:view:(active|archive):(all|new|accepted|in_progress|completed|cancelled):(\d+):(\d+)$/
    );

    if (newRequestServiceMatch) {
      const state = await repository.getConversationState(
        env.DB,
        callback.from?.id
      );
      if (state?.step !== "awaiting_request_service") {
        await answerCallback(telegramApi, callback.id, "Выбор устарел");
        return { handled: true, action: "request_service_rejected" };
      }

      const serviceId = Number(newRequestServiceMatch[1]);
      const selectedService = serviceId === 0
        ? { id: null, name: "Другое / не знаю", duration_minutes: 60 }
        : await repository.getActiveService(env.DB, serviceId);
      if (!selectedService) {
        await answerCallback(telegramApi, callback.id, "Услуга недоступна");
        return { handled: true, action: "request_service_rejected" };
      }

      const servicePayload = {
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        durationMinutes: Number(selectedService.duration_minutes) || 60,
      };
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      await answerCallback(telegramApi, callback.id, "Услуга выбрана");

      if (state.payload?.problemText) {
        await repository.setConversationState(
          env.DB,
          callback.from?.id,
          "awaiting_phone",
          { ...state.payload, ...servicePayload }
        );
        await send(
          telegramApi,
          callbackChatId,
          [`🔧 ${selectedService.name}`, "Укажите телефон для связи."].join("\n"),
          phoneMenu
        );
        return { handled: true, action: "request_service_saved" };
      }

      await repository.setConversationState(
        env.DB,
        callback.from?.id,
        "awaiting_problem",
        servicePayload
      );
      await send(
        telegramApi,
        callbackChatId,
        [
          `🔧 Выбрано: ${selectedService.name}`,
          "Опишите проблему с автомобилем одним сообщением.",
          "Например: Hyundai Equus тянет вправо и появился стук.",
        ].join("\n"),
        cancelMenu
      );
      return { handled: true, action: "request_service_saved" };
    }

    if (appointmentCancelMatch) {
      const requestId = Number(appointmentCancelMatch[1]);
      const serviceRequest =
        await repository.getCustomerScheduledRequest(
          env.DB,
          requestId,
          callback.from?.id
        );

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Запись недоступна для отмены"
        );
        return { handled: true, action: "appointment_cancel_rejected" };
      }


      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const changeNoticeHours = businessChangeNoticeHours(businessSchedule);
      if (
        !canCustomerChangeAppointment(
          serviceRequest.scheduled_at,
          now(),
          changeNoticeHours
        )
      ) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Слишком поздно для отмены"
        );
        await send(
          telegramApi,
          callbackChatId,
          `До визита осталось меньше ${changeNoticeHours} ч. Для отмены свяжитесь с администратором.`
        );
        return { handled: true, action: "appointment_cancel_too_late", requestId };
      }

      await repository.setConversationState(
        env.DB,
        callback.from?.id,
        "awaiting_appointment_cancel_reason",
        { requestId },
        15
      );
      await answerCallback(telegramApi, callback.id, "Укажите причину");
      await send(
        telegramApi,
        callbackChatId,
        [
          `❌ Отмена визита по заявке #${requestId}`,
          "Кратко напишите причину отмены одним сообщением.",
        ].join("\n"),
        cancelMenu
      );
      return { handled: true, action: "appointment_cancel_reason_started", requestId };
    }

    if (appointmentCancelKeepMatch) {
      const requestId = Number(appointmentCancelKeepMatch[1]);
      const state = await repository.getConversationState(
        env.DB,
        callback.from?.id
      );
      if (
        state?.step !== "awaiting_appointment_cancel_confirmation" ||
        Number(state.payload?.requestId) !== requestId
      ) {
        await answerCallback(telegramApi, callback.id, "Действие устарело");
        return { handled: true, action: "appointment_cancel_keep_rejected" };
      }

      await repository.clearConversationState(env.DB, callback.from?.id);
      await answerCallback(telegramApi, callback.id, "Запись сохранена");
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      await send(
        telegramApi,
        callbackChatId,
        `↩️ Визит по заявке #${requestId} оставлен без изменений.`
      );
      return { handled: true, action: "appointment_cancel_kept", requestId };
    }

    if (appointmentCancelConfirmMatch) {
      const requestId = Number(appointmentCancelConfirmMatch[1]);
      const state = await repository.getConversationState(
        env.DB,
        callback.from?.id
      );
      if (
        state?.step !== "awaiting_appointment_cancel_confirmation" ||
        Number(state.payload?.requestId) !== requestId
      ) {
        await answerCallback(telegramApi, callback.id, "Действие устарело");
        return { handled: true, action: "appointment_cancel_confirmation_rejected" };
      }

      const currentRequest = await repository.getCustomerScheduledRequest(
        env.DB,
        requestId,
        callback.from?.id
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const changeNoticeHours = businessChangeNoticeHours(businessSchedule);
      const currentTime = now();
      const changeDeadline = new Date(
        currentTime.getTime() +
          changeNoticeHours * 60 * 60_000
      ).toISOString();
      const changeAllowed = currentRequest && canCustomerChangeAppointment(
        currentRequest.scheduled_at,
        currentTime,
        changeNoticeHours
      );
      const serviceRequest = changeAllowed
        ? await repository.cancelCustomerAppointment(
        env.DB,
        requestId,
        callback.from?.id,
        state.payload.reason,
        changeDeadline
      )
        : null;
      await repository.clearConversationState(env.DB, callback.from?.id);

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Запись уже изменилась"
        );
        return { handled: true, action: "appointment_cancel_confirmation_rejected" };
      }

      await answerCallback(telegramApi, callback.id, "Визит отменён");
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      await send(
        telegramApi,
        callbackChatId,
        `✅ Визит по заявке #${requestId} отменён. Время снова свободно.`,
        mainMenu(callbackChatId, env.ADMIN_CHAT_ID)
      );
      if (env.ADMIN_CHAT_ID) {
        await send(
          telegramApi,
          env.ADMIN_CHAT_ID,
          [
            `❌ Клиент отменил визит по заявке #${requestId}`,
            `Клиент: ${serviceRequest.first_name || "не указан"}`,
            `Время: ${formatVisitDateTime(serviceRequest.scheduled_at)} (МСК)`,
            `Причина: ${serviceRequest.customer_cancel_reason}`,
          ].join("\n")
        );
      }
      await notifyMaster(
        serviceRequest.master_telegram_user_id,
        formatMasterStatusNotification(
          {
            ...serviceRequest,
            status: "cancelled",
            customer_name: serviceRequest.first_name,
          },
          serviceRequest.customer_cancel_reason
        )
      );
      return { handled: true, action: "appointment_cancelled", requestId };
    }

    if (appointmentConfirmMatch) {
      const requestId = Number(appointmentConfirmMatch[1]);
      const serviceRequest =
        await repository.confirmCustomerAppointment(
          env.DB,
          requestId,
          callback.from?.id
        );

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Визит уже подтверждён или запись изменилась"
        );
        return { handled: true, action: "appointment_confirmation_rejected" };
      }

      await answerCallback(telegramApi, callback.id, "Визит подтверждён");
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        appointmentActionMenu(requestId, true)
      );
      await send(
        telegramApi,
        callbackChatId,
        `✅ Вы подтвердили визит по заявке #${requestId}.`
      );
      if (env.ADMIN_CHAT_ID) {
        await send(
          telegramApi,
          env.ADMIN_CHAT_ID,
          [
            `✅ Клиент подтвердил визит по заявке #${requestId}`,
            `Клиент: ${serviceRequest.first_name || "не указан"}`,
          ].join("\n")
        );
      }

      return { handled: true, action: "appointment_confirmed", requestId };
    }

    if (appointmentRescheduleMatch) {
      const requestId = Number(appointmentRescheduleMatch[1]);
      const serviceRequest =
        await repository.getCustomerScheduledRequest(
          env.DB,
          requestId,
          callback.from?.id
        );

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Запись недоступна для переноса"
        );
        return { handled: true, action: "appointment_reschedule_rejected" };
      }

      const masterEligible = serviceRequest.assigned_master_id
        ? await repository.isMasterEligibleForService(
            env.DB,
            serviceRequest.assigned_master_id,
            serviceRequest.service_id ?? null
          )
        : true;
      if (!masterEligible) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Перенос недоступен: требуется смена мастера"
        );
        await send(
          telegramApi,
          callbackChatId,
          "Назначенный мастер больше не выполняет эту услугу. Свяжитесь с администратором."
        );
        return { handled: true, action: "appointment_reschedule_service_rejected" };
      }


      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const changeNoticeHours = businessChangeNoticeHours(businessSchedule);
      if (
        !canCustomerChangeAppointment(
          serviceRequest.scheduled_at,
          now(),
          changeNoticeHours
        )
      ) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Слишком поздно для переноса"
        );
        await send(
          telegramApi,
          callbackChatId,
          `До визита осталось меньше ${changeNoticeHours} ч. Для переноса свяжитесь с администратором.`
        );
        return { handled: true, action: "appointment_reschedule_too_late", requestId };
      }

      const currentTime = now();
      const bookings = await repository.listBookedAppointments(
        env.DB,
        currentTime.toISOString()
      );
      const masterAbsences = serviceRequest.assigned_master_id
        ? await repository.listMasterAbsences(
            env.DB,
            serviceRequest.assigned_master_id,
            moscowDateKey(currentTime)
          )
        : [];
      const slots = filterAvailableVisitSlots(
        filterSlotsByMasterAbsences(
          buildVisitSlots(
            currentTime,
            effectiveMasterSchedule(serviceRequest, businessSchedule)
          ),
          masterAbsences
        ),
        bookings,
        serviceRequest.scheduled_duration_minutes || 60,
        businessSchedule.postCount || 2,
        requestId,
        serviceRequest.assigned_master_id || null
      );

      if (!slots.length) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Свободных интервалов пока нет"
        );
        await send(
          telegramApi,
          callbackChatId,
          "На ближайшие дни свободных интервалов нет. Свяжитесь с администратором."
        );
        return {
          handled: true,
          action: "appointment_reschedule_slots_empty",
          requestId,
        };
      }

      await answerCallback(telegramApi, callback.id, "Выберите новое время");
      await send(
        telegramApi,
        callbackChatId,
        [
          `🔄 Перенос визита по заявке #${requestId}`,
          "Выберите свободное время по Москве.",
        ].join("\n"),
        { reply_markup: customerRescheduleSlotMenu(requestId, slots) }
      );

      return {
        handled: true,
        action: "appointment_reschedule_slots_shown",
        requestId,
        slots: slots.length,
      };
    }

    if (appointmentSlotMatch) {
      const requestId = Number(appointmentSlotMatch[1]);
      const scheduledAt = new Date(
        Number(appointmentSlotMatch[2]) * 60_000
      ).toISOString();

      if (new Date(scheduledAt) <= now()) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Это время уже прошло"
        );
        return { handled: true, action: "appointment_reschedule_slot_expired" };
      }
      const currentRequest = await repository.getCustomerScheduledRequest(
        env.DB,
        requestId,
        callback.from?.id
      );
      if (!currentRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Запись уже изменилась"
        );
        return { handled: true, action: "appointment_reschedule_slot_rejected" };
      }
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const masterSchedule = effectiveMasterSchedule(
        currentRequest,
        businessSchedule
      );
      const masterAbsent = currentRequest.assigned_master_id
        ? await repository.isMasterAbsentOnDate(
            env.DB,
            currentRequest.assigned_master_id,
            moscowDateKey(scheduledAt)
          )
        : false;
      const masterEligible = currentRequest.assigned_master_id
        ? await repository.isMasterEligibleForService(
            env.DB,
            currentRequest.assigned_master_id,
            currentRequest.service_id ?? null
          )
        : true;
      if (
        currentRequest.assigned_master_id &&
        (!masterEligible ||
          !scheduleAllowsDateTime(scheduledAt, masterSchedule) ||
          masterAbsent)
      ) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Это время больше недоступно у мастера"
        );
        return { handled: true, action: "appointment_reschedule_master_unavailable" };
      }
      const changeNoticeHours = businessChangeNoticeHours(businessSchedule);
      const changeDeadline = new Date(
        now().getTime() + changeNoticeHours * 60 * 60_000
      ).toISOString();
      const serviceRequest =
        await repository.rescheduleCustomerAppointment(
          env.DB,
          requestId,
          callback.from?.id,
          scheduledAt,
          changeDeadline
        );

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Время уже занято или запись изменилась"
        );
        return { handled: true, action: "appointment_reschedule_slot_rejected" };
      }

      await answerCallback(telegramApi, callback.id, "Визит перенесён");
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      const notification = formatScheduleNotification(
        requestId,
        serviceRequest.scheduled_at,
        serviceRequest.master_name
      );
      await send(
        telegramApi,
        callbackChatId,
        `✅ Визит перенесён.\n${notification}`,
        { reply_markup: appointmentActionMenu(requestId) }
      );
      if (env.ADMIN_CHAT_ID) {
        await send(
          telegramApi,
          env.ADMIN_CHAT_ID,
          [
            `🔄 Клиент перенёс визит по заявке #${requestId}`,
            `Было: ${formatVisitDateTime(
              serviceRequest.previous_scheduled_at
            )} (МСК)`,
            `Стало: ${formatVisitDateTime(
              serviceRequest.scheduled_at
            )} (МСК)`,
          ].join("\n")
        );
      }
      await notifyMaster(
        serviceRequest.master_telegram_user_id,
        formatMasterScheduleNotification(
          serviceRequest,
          serviceRequest.previous_scheduled_at
        )
      );

      return {
        handled: true,
        action: "appointment_rescheduled",
        requestId,
        scheduledAt: serviceRequest.scheduled_at,
      };
    }

    if (
      (!statusMatch &&
        !scheduleMatch &&
        !customScheduleMatch &&
        !slotMatch &&
        !businessDayMatch &&
        !businessTimesMatch &&
        !businessChangeNoticeMatch &&
        !businessPostCountMatch &&
        !masterAddMatch &&
        !masterToggleMatch &&
        !masterSettingsMatch &&
        !masterDayMatch &&
        !masterTimesMatch &&
        !masterTelegramMatch &&
        !masterResetScheduleMatch &&
        !masterAbsencesMatch &&
        !masterAbsenceAddMatch &&
        !masterAbsenceTypeMatch &&
        !masterAbsenceDeleteMatch &&
        !masterServicesMatch &&
        !masterServiceToggleMatch &&
        !requestMasterMatch &&
        !requestMasterAssignMatch &&
        !adminRequestPageMatch &&
        !adminRequestViewMatch) ||
      !env.ADMIN_CHAT_ID ||
      String(callbackChatId) !== String(env.ADMIN_CHAT_ID)
    ) {
      await answerCallback(
        telegramApi,
        callback.id,
        "Действие недоступно"
      );
      return { handled: true, action: "admin_action_denied" };
    }

    if (adminRequestPageMatch) {
      const scope = adminRequestPageMatch[1];
      const status = adminRequestPageMatch[2];
      const page = Number(adminRequestPageMatch[3]);
      await answerCallback(telegramApi, callback.id, "Список обновлён");
      const result = await showAdminRequests(
        callbackChatId,
        scope,
        status,
        page,
        callback.message.message_id
      );
      return {
        handled: true,
        action: "admin_requests_page",
        scope,
        status,
        page: result.page,
      };
    }

    if (adminRequestViewMatch) {
      const requestId = Number(adminRequestViewMatch[4]);
      const serviceRequest = await repository.getAdminRequest(
        env.DB,
        requestId
      );
      if (!serviceRequest) {
        await answerCallback(telegramApi, callback.id, "Заявка не найдена");
        return { handled: true, action: "admin_request_not_found", requestId };
      }

      await answerCallback(telegramApi, callback.id, `Заявка #${requestId}`);
      const isActive = ["new", "accepted", "in_progress"].includes(
        serviceRequest.status
      );
      await send(
        telegramApi,
        callbackChatId,
        formatActiveRequest(serviceRequest),
        isActive
          ? { reply_markup: adminStatusMenu(requestId, serviceRequest.status) }
          : undefined
      );
      return { handled: true, action: "admin_request_opened", requestId };
    }

    if (masterAddMatch) {
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_master_name",
        {},
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите имя мастера");
      await send(
        telegramApi,
        callbackChatId,
        "👨‍🔧 Введите имя мастера — от 2 до 60 символов.",
        masterNameMenu
      );
      return { handled: true, action: "master_add_started" };
    }

    if (masterToggleMatch) {
      const master = await repository.toggleServiceMaster(
        env.DB,
        Number(masterToggleMatch[1])
      );
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_toggle_rejected" };
      }
      const masters = await repository.listServiceMasters(env.DB);
      await answerCallback(
        telegramApi,
        callback.id,
        Number(master.is_active) === 1 ? "Мастер включён" : "Мастер выключен"
      );
      await send(
        telegramApi,
        callbackChatId,
        formatMasterDirectory(masters),
        { reply_markup: masterDirectoryMenu(masters) }
      );
      return { handled: true, action: "master_toggled", masterId: master.id };
    }

    if (masterSettingsMatch) {
      const masterId = Number(masterSettingsMatch[1]);
      const [master, businessSchedule] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.getBusinessSchedule(env.DB),
      ]);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_settings_rejected" };
      }
      await answerCallback(telegramApi, callback.id, "Настройки мастера");
      await send(
        telegramApi,
        callbackChatId,
        formatMasterSchedule(master, businessSchedule),
        { reply_markup: masterScheduleMenu(master, businessSchedule) }
      );
      return { handled: true, action: "master_settings", masterId };
    }

    if (masterDayMatch) {
      const masterId = Number(masterDayMatch[1]);
      const day = Number(masterDayMatch[2]);
      const [master, businessSchedule] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.getBusinessSchedule(env.DB),
      ]);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_schedule_day_rejected" };
      }
      const current = effectiveMasterSchedule(master, businessSchedule);
      const active = current.workDays.includes(day);
      if (active && current.workDays.length === 1) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Нельзя выключить последний рабочий день"
        );
        return { handled: true, action: "master_schedule_day_rejected" };
      }
      const workDays = active
        ? current.workDays.filter((value) => value !== day)
        : [...current.workDays, day].sort((a, b) => a - b);
      const updated = await repository.updateServiceMasterSchedule(
        env.DB,
        masterId,
        { workDays, slotTimes: master.slotTimes }
      );
      await answerCallback(
        telegramApi,
        callback.id,
        active ? "День выключен" : "День включён"
      );
      await send(
        telegramApi,
        callbackChatId,
        formatMasterSchedule(updated, businessSchedule),
        { reply_markup: masterScheduleMenu(updated, businessSchedule) }
      );
      return {
        handled: true,
        action: "master_schedule_day_updated",
        masterId,
        workDays,
      };
    }

    if (masterTimesMatch) {
      const masterId = Number(masterTimesMatch[1]);
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_schedule_times_rejected" };
      }
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_master_schedule_times",
        { masterId },
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите время приёма");
      await send(
        telegramApi,
        callbackChatId,
        [
          `🕐 Введите время приёма мастера ${master.name}.`,
          "Разделяйте интервалы пробелами.",
          "Например: 09:00 11:00 13:00 15:00 17:00",
        ].join("\n"),
        scheduleTimesMenu
      );
      return { handled: true, action: "master_schedule_times_started", masterId };
    }

    if (masterTelegramMatch) {
      const masterId = Number(masterTelegramMatch[1]);
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_telegram_rejected" };
      }
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_master_telegram_id",
        { masterId },
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите Telegram ID");
      await send(
        telegramApi,
        callbackChatId,
        [
          `📲 Telegram-уведомления мастера ${master.name}`,
          "Введите числовой Telegram ID мастера.",
          "Мастер должен открыть этого бота, нажать Start и отправить /id.",
          "Чтобы отключить уведомления, отправьте 0.",
        ].join("\n"),
        { reply_markup: { keyboard: [[{ text: BUTTONS.cancel }]], resize_keyboard: true } }
      );
      return { handled: true, action: "master_telegram_started", masterId };
    }

    if (masterAbsencesMatch) {
      const masterId = Number(masterAbsencesMatch[1]);
      const [master, absences] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.listMasterAbsences(env.DB, masterId, moscowDateKey(now())),
      ]);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_absences_rejected" };
      }
      await answerCallback(telegramApi, callback.id, "Отсутствия мастера");
      await send(
        telegramApi,
        callbackChatId,
        formatMasterAbsences(master, absences),
        { reply_markup: masterAbsencesMenu(masterId, absences) }
      );
      return { handled: true, action: "master_absences", masterId };
    }

    if (masterAbsenceAddMatch) {
      const masterId = Number(masterAbsenceAddMatch[1]);
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_absence_add_rejected" };
      }
      await answerCallback(telegramApi, callback.id, "Выберите причину");
      await send(
        telegramApi,
        callbackChatId,
        `Выберите тип отсутствия мастера ${master.name}.`,
        { reply_markup: masterAbsenceTypeMenu(masterId) }
      );
      return { handled: true, action: "master_absence_type_requested", masterId };
    }

    if (masterAbsenceTypeMatch) {
      const masterId = Number(masterAbsenceTypeMatch[1]);
      const absenceType = masterAbsenceTypeMatch[2];
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_absence_type_rejected" };
      }
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_master_absence_dates",
        { masterId, absenceType },
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите дату или период");
      await send(
        telegramApi,
        callbackChatId,
        [
          `${absenceTypeLabel(absenceType)} — мастер ${master.name}.`,
          "Введите одну дату или период по Москве.",
          "Например: 25.12.2026",
          "Или: 25.12.2026–31.12.2026",
        ].join("\n"),
        { reply_markup: { keyboard: [[{ text: BUTTONS.cancel }]], resize_keyboard: true } }
      );
      return {
        handled: true,
        action: "master_absence_dates_requested",
        masterId,
        absenceType,
      };
    }

    if (masterAbsenceDeleteMatch) {
      const masterId = Number(masterAbsenceDeleteMatch[1]);
      const absenceId = Number(masterAbsenceDeleteMatch[2]);
      const deleted = await repository.deleteMasterAbsence(
        env.DB,
        masterId,
        absenceId
      );
      if (!deleted) {
        await answerCallback(telegramApi, callback.id, "Запись уже удалена");
        return { handled: true, action: "master_absence_delete_rejected" };
      }
      const [master, absences] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.listMasterAbsences(env.DB, masterId, moscowDateKey(now())),
      ]);
      await answerCallback(telegramApi, callback.id, "Отсутствие удалено");
      await send(
        telegramApi,
        callbackChatId,
        formatMasterAbsences(master, absences),
        { reply_markup: masterAbsencesMenu(masterId, absences) }
      );
      return { handled: true, action: "master_absence_deleted", masterId, absenceId };
    }

    if (masterServicesMatch) {
      const masterId = Number(masterServicesMatch[1]);
      const [master, services] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.listMasterServices(env.DB, masterId),
      ]);
      if (!master) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_services_rejected" };
      }
      await answerCallback(telegramApi, callback.id, "Специализация мастера");
      await send(
        telegramApi,
        callbackChatId,
        formatMasterServices(master, services),
        { reply_markup: masterServicesMenu(masterId, services) }
      );
      return { handled: true, action: "master_services", masterId };
    }

    if (masterServiceToggleMatch) {
      const masterId = Number(masterServiceToggleMatch[1]);
      const serviceId = Number(masterServiceToggleMatch[2]);
      const selected = masterServiceToggleMatch[3] === "add";
      const [master, currentServices] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.listMasterServices(env.DB, masterId),
      ]);
      const service = currentServices.find((item) => Number(item.id) === serviceId);
      if (!master || !service) {
        await answerCallback(telegramApi, callback.id, "Мастер или услуга не найдены");
        return { handled: true, action: "master_service_toggle_rejected" };
      }

      if (!selected && Number(service.selected) === 1) {
        const activeRequests = await repository.listMasterActiveRequestsForService(
          env.DB,
          masterId,
          serviceId
        );
        if (activeRequests.length) {
          const requestIds = activeRequests.map((item) => `#${item.id}`).join(", ");
          await answerCallback(
            telegramApi,
            callback.id,
            "У мастера есть активные заявки по этой услуге"
          );
          await send(
            telegramApi,
            callbackChatId,
            `Сначала смените мастера в заявках ${requestIds}, затем выключите услугу «${service.name}».`
          );
          return {
            handled: true,
            action: "master_service_in_use",
            masterId,
            serviceId,
          };
        }
      }

      const updated = await repository.setMasterService(
        env.DB,
        masterId,
        serviceId,
        selected
      );
      if (!updated) {
        await answerCallback(telegramApi, callback.id, "Не удалось изменить услугу");
        return { handled: true, action: "master_service_toggle_rejected" };
      }
      const services = await repository.listMasterServices(env.DB, masterId);
      await answerCallback(
        telegramApi,
        callback.id,
        selected ? "Услуга добавлена" : "Услуга выключена"
      );
      await send(
        telegramApi,
        callbackChatId,
        formatMasterServices(master, services),
        { reply_markup: masterServicesMenu(masterId, services) }
      );
      return {
        handled: true,
        action: "master_service_updated",
        masterId,
        serviceId,
        selected,
      };
    }

    if (masterResetScheduleMatch) {
      const masterId = Number(masterResetScheduleMatch[1]);
      const updated = await repository.updateServiceMasterSchedule(
        env.DB,
        masterId,
        { workDays: null, slotTimes: null }
      );
      if (!updated) {
        await answerCallback(telegramApi, callback.id, "Мастер не найден");
        return { handled: true, action: "master_schedule_reset_rejected" };
      }
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      await answerCallback(telegramApi, callback.id, "Общее расписание включено");
      await send(
        telegramApi,
        callbackChatId,
        formatMasterSchedule(updated, businessSchedule),
        { reply_markup: masterScheduleMenu(updated, businessSchedule) }
      );
      return { handled: true, action: "master_schedule_reset", masterId };
    }

    if (requestMasterMatch) {
      const requestId = Number(requestMasterMatch[1]);
      const requestDetails = await repository.getRequestSchedulingDetails(
        env.DB,
        requestId
      );
      if (!requestDetails) {
        await answerCallback(telegramApi, callback.id, "Заявка не найдена");
        return { handled: true, action: "request_master_rejected", requestId };
      }
      const masters = await repository.listEligibleServiceMasters(
        env.DB,
        requestDetails.service_id ?? null
      );
      if (!masters.length) {
        await answerCallback(telegramApi, callback.id, "Нет подходящих мастеров");
        await send(
          telegramApi,
          callbackChatId,
          requestDetails.service_id
            ? `Для услуги «${requestDetails.service_name}» нет активного мастера. Добавьте услугу в специализацию мастера.`
            : "Сначала добавьте и включите мастера в разделе «👨‍🔧 Мастера»."
        );
        return { handled: true, action: "request_master_empty", requestId };
      }
      await answerCallback(telegramApi, callback.id, "Выберите мастера");
      await send(
        telegramApi,
        callbackChatId,
        `👨‍🔧 Выберите мастера для заявки #${requestId}.`,
        { reply_markup: requestMasterMenu(requestId, masters) }
      );
      return { handled: true, action: "request_master_selection", requestId };
    }

    if (requestMasterAssignMatch) {
      const requestId = Number(requestMasterAssignMatch[1]);
      const masterId = Number(requestMasterAssignMatch[2]);
      const [master, requestDetails, businessSchedule] = await Promise.all([
        repository.getServiceMaster(env.DB, masterId),
        repository.getRequestSchedulingDetails(env.DB, requestId),
        repository.getBusinessSchedule(env.DB),
      ]);
      const masterEligible = master && requestDetails
        ? await repository.isMasterEligibleForService(
            env.DB,
            masterId,
            requestDetails.service_id ?? null
          )
        : false;
      if (!masterEligible) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Мастер не выполняет эту услугу"
        );
        await send(
          telegramApi,
          callbackChatId,
          "Выберите мастера, у которого эта услуга включена в специализации."
        );
        return { handled: true, action: "request_master_service_rejected", requestId };
      }
      const masterAbsent = requestDetails?.scheduled_at && master
        ? await repository.isMasterAbsentOnDate(
            env.DB,
            masterId,
            moscowDateKey(requestDetails.scheduled_at)
          )
        : false;
      if (
        !master ||
        (requestDetails?.scheduled_at &&
          (!scheduleAllowsDateTime(
              requestDetails.scheduled_at,
              effectiveMasterSchedule(master, businessSchedule)
            ) || masterAbsent))
      ) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Визит не входит в график мастера"
        );
        await send(
          telegramApi,
          callbackChatId,
          "Сначала выберите другого мастера или перенесите визит на время из его рабочего графика."
        );
        return { handled: true, action: "request_master_schedule_rejected", requestId };
      }
      const assigned = await repository.assignRequestMaster(
        env.DB,
        requestId,
        masterId
      );
      if (!assigned) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Мастер занят или заявка изменилась"
        );
        await send(
          telegramApi,
          callbackChatId,
          "Не удалось назначить мастера: у него пересекается другая запись, он выключен или статус заявки уже изменился."
        );
        return { handled: true, action: "request_master_rejected", requestId };
      }
      await answerCallback(telegramApi, callback.id, "Мастер назначен");
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      await send(
        telegramApi,
        callbackChatId,
        `✅ Мастер ${assigned.master_name} назначен на заявку #${requestId}.`
      );
      if (
        requestDetails?.assigned_master_id &&
        Number(requestDetails.assigned_master_id) !== masterId
      ) {
        await notifyMaster(
          requestDetails.master_telegram_user_id,
          `↩️ Вы сняты с заявки #${requestId}. Назначен другой мастер.`
        );
      }
      await notifyMaster(
        assigned.master_telegram_user_id,
        formatMasterAssignmentNotification(assigned)
      );
      return {
        handled: true,
        action: "request_master_assigned",
        requestId,
        masterId,
      };
    }

    if (businessDayMatch) {
      const day = Number(businessDayMatch[1]);
      const schedule = await repository.getBusinessSchedule(env.DB);
      const isActive = schedule.workDays.includes(day);

      if (isActive && schedule.workDays.length === 1) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Нельзя выключить последний рабочий день"
        );
        return { handled: true, action: "business_schedule_day_rejected" };
      }

      const workDays = isActive
        ? schedule.workDays.filter((value) => value !== day)
        : [...schedule.workDays, day].sort((a, b) => a - b);
      const updated = await repository.updateBusinessSchedule(env.DB, {
        ...schedule,
        workDays,
      });

      await answerCallback(
        telegramApi,
        callback.id,
        isActive ? "День выключен" : "День включён"
      );
      await send(
        telegramApi,
        callbackChatId,
        formatBusinessSchedule(updated),
        { reply_markup: businessScheduleMenu(updated) }
      );
      return {
        handled: true,
        action: "business_schedule_day_updated",
        workDays: updated.workDays,
      };
    }

    if (businessTimesMatch) {
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_business_schedule_times",
        {},
        15
      );
      await answerCallback(
        telegramApi,
        callback.id,
        "Введите время приёма"
      );
      await send(
        telegramApi,
        callbackChatId,
        [
          "🕐 Введите время начала каждого приёма.",
          "Разделяйте интервалы пробелами.",
          "Например: 09:00 11:00 13:00 15:00 17:00",
        ].join("\n"),
        scheduleTimesMenu
      );
      return { handled: true, action: "business_schedule_times_started" };
    }


    if (businessChangeNoticeMatch) {
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_business_change_notice",
        {},
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите количество часов");
      await send(
        telegramApi,
        callbackChatId,
        [
          "⏳ За сколько часов клиенту запретить перенос и отмену?",
          "Введите целое число от 0 до 168.",
          "0 — разрешить изменение записи в любое время до визита.",
        ].join("\n"),
        changeNoticeMenu
      );
      return { handled: true, action: "business_change_notice_started" };
    }

    if (businessPostCountMatch) {
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_business_post_count",
        {},
        15
      );
      await answerCallback(telegramApi, callback.id, "Введите количество постов");
      await send(
        telegramApi,
        callbackChatId,
        [
          "🚘 Сколько автомобилей сервис может обслуживать одновременно?",
          "Введите целое число от 1 до 10.",
        ].join("\n"),
        postCountMenu
      );
      return { handled: true, action: "business_post_count_started" };
    }

    if (scheduleMatch) {
      const requestId = Number(scheduleMatch[1]);
      const currentTime = now();
      const bookings = await repository.listBookedAppointments(
        env.DB,
        currentTime.toISOString()
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const requestDetails = await repository.getRequestSchedulingDetails(
        env.DB,
        requestId
      );
      const masterEligible = requestDetails?.assigned_master_id
        ? await repository.isMasterEligibleForService(
            env.DB,
            requestDetails.assigned_master_id,
            requestDetails.service_id ?? null
          )
        : true;
      if (!masterEligible) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Назначенный мастер не выполняет эту услугу"
        );
        await send(
          telegramApi,
          callbackChatId,
          "Сначала смените мастера или добавьте услугу в его специализацию."
        );
        return { handled: true, action: "appointment_slots_service_rejected" };
      }
      const masterAbsences = requestDetails?.assigned_master_id
        ? await repository.listMasterAbsences(
            env.DB,
            requestDetails.assigned_master_id,
            moscowDateKey(currentTime)
          )
        : [];
      const slots = filterAvailableVisitSlots(
        filterSlotsByMasterAbsences(
          buildVisitSlots(
            currentTime,
            effectiveMasterSchedule(requestDetails, businessSchedule)
          ),
          masterAbsences
        ),
        bookings,
        requestDetails?.duration_minutes || 60,
        businessSchedule.postCount || 2,
        requestId,
        requestDetails?.assigned_master_id || null
      );

      await answerCallback(
        telegramApi,
        callback.id,
        "Выберите свободное время"
      );
      await send(
        telegramApi,
        callbackChatId,
        [
          `📅 Свободное время по заявке #${requestId}`,
          "Выберите подходящий интервал по Москве.",
        ].join("\n"),
        { reply_markup: appointmentSlotMenu(requestId, slots) }
      );

      return {
        handled: true,
        action: "appointment_slots_shown",
        requestId,
        slots: slots.length,
      };
    }

    if (customScheduleMatch) {
      const requestId = Number(customScheduleMatch[1]);
      await repository.setConversationState(
        env.DB,
        callback.from?.id || callbackChatId,
        "awaiting_schedule_datetime",
        { requestId },
        15
      );
      await answerCallback(
        telegramApi,
        callback.id,
        "Введите дату и время визита"
      );
      await send(
        telegramApi,
        callbackChatId,
        [
          `📅 Назначение визита по заявке #${requestId}`,
          "Введите дату и время по Москве.",
          "Например: 18.12.2026 10:30",
        ].join("\n"),
        scheduleMenu
      );

      return {
        handled: true,
        action: "custom_schedule_started",
        requestId,
      };
    }

    if (slotMatch) {
      const requestId = Number(slotMatch[1]);
      const scheduledAt = new Date(
        Number(slotMatch[2]) * 60_000
      ).toISOString();
      const requestDetails = await repository.getRequestSchedulingDetails(
        env.DB,
        requestId
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const masterAbsent = requestDetails?.assigned_master_id
        ? await repository.isMasterAbsentOnDate(
            env.DB,
            requestDetails.assigned_master_id,
            moscowDateKey(scheduledAt)
          )
        : false;
      const masterEligible = requestDetails?.assigned_master_id
        ? await repository.isMasterEligibleForService(
            env.DB,
            requestDetails.assigned_master_id,
            requestDetails.service_id ?? null
          )
        : true;
      if (
        requestDetails?.assigned_master_id &&
        (!masterEligible ||
          !scheduleAllowsDateTime(
            scheduledAt,
            effectiveMasterSchedule(requestDetails, businessSchedule)
          ) || masterAbsent)
      ) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Это время больше недоступно у мастера"
        );
        return { handled: true, action: "appointment_slot_master_unavailable" };
      }
      const serviceRequest = await repository.scheduleServiceRequest(
        env.DB,
        requestId,
        scheduledAt
      );

      if (!serviceRequest) {
        await answerCallback(
          telegramApi,
          callback.id,
          "Это время уже занято или статус заявки изменён"
        );
        return { handled: true, action: "appointment_slot_rejected" };
      }

      await answerCallback(
        telegramApi,
        callback.id,
        "Визит назначен"
      );
      await editReplyMarkup(
        telegramApi,
        callbackChatId,
        callback.message.message_id,
        { inline_keyboard: [] }
      );
      const notification = formatScheduleNotification(
        requestId,
        serviceRequest.scheduled_at,
        serviceRequest.master_name
      );
      await send(
        telegramApi,
        callbackChatId,
        `✅ Время сохранено.\n${notification}`,
        mainMenu(callbackChatId, env.ADMIN_CHAT_ID)
      );
      await send(
        telegramApi,
        serviceRequest.customer_telegram_user_id,
        notification,
        { reply_markup: appointmentActionMenu(requestId) }
      );
      await notifyMaster(
        serviceRequest.master_telegram_user_id,
        formatMasterScheduleNotification(serviceRequest)
      );

      return {
        handled: true,
        action: "request_scheduled_from_slot",
        requestId,
        scheduledAt: serviceRequest.scheduled_at,
      };
    }

    const requestId = Number(statusMatch[1]);
    const nextStatus = statusMatch[2];
    const serviceRequest =
      await repository.updateServiceRequestStatus(
        env.DB,
        requestId,
        nextStatus
      );

    if (!serviceRequest) {
      await answerCallback(
        telegramApi,
        callback.id,
        "Статус уже изменён или действие недоступно"
      );
      return { handled: true, action: "status_transition_rejected" };
    }

    await answerCallback(
      telegramApi,
      callback.id,
      "Статус обновлён"
    );
    await editReplyMarkup(
      telegramApi,
      callbackChatId,
      callback.message.message_id,
      adminStatusMenu(requestId, nextStatus)
    );
    await send(
      telegramApi,
      serviceRequest.customer_telegram_user_id,
      formatStatusNotification(requestId, nextStatus),
      mainMenu(
        serviceRequest.customer_telegram_user_id,
        env.ADMIN_CHAT_ID
      )
    );
    if (["in_progress", "completed", "cancelled"].includes(nextStatus)) {
      await notifyMaster(
        serviceRequest.master_telegram_user_id,
        formatMasterStatusNotification(serviceRequest)
      );
    }

    return {
      handled: true,
      action: "request_status_updated",
      requestId,
      status: nextStatus,
    };
  }

  const message = update?.message;

  if (!message?.chat?.id || !message?.from?.id) {
    return { handled: false };
  }

  const chatId = message.chat.id;
  const userMenu = mainMenu(chatId, env.ADMIN_CHAT_ID);
  const command = parseCommand(message.text);
  const text = String(message.text || "").trim();

  const createRequest = async (problemText, phone = null, service = {}) => {
    const customer = await repository.upsertCustomer(
      env.DB,
      message.from
    );
    if (phone) {
      await repository.updateCustomerPhone(
        env.DB,
        customer.id,
        phone
      );
    }
    const requestId = await repository.createServiceRequest(
      env.DB,
      {
        customerId: customer.id,
        problemText,
        serviceId: service.serviceId || null,
      }
    );

    await send(
      telegramApi,
      chatId,
      formatRequestConfirmation(requestId),
      userMenu
    );

    if (env.ADMIN_CHAT_ID) {
      let aiAnalysis = null;
      if (env.OPENAI_API_KEY) {
        try {
          aiAnalysis = await analyze({
            apiKey: env.OPENAI_API_KEY,
            model: env.OPENAI_MODEL || undefined,
            problemText,
          });
        } catch (error) {
          console.warn(
            "AI analysis unavailable:",
            error instanceof Error ? error.message : "unknown error"
          );
        }
      }

      await send(
        telegramApi,
        env.ADMIN_CHAT_ID,
        formatAdminRequest(
          requestId,
          {
            telegramUserId: message.from.id,
            firstName: message.from.first_name,
            username: message.from.username,
            phone: phone || customer.phone,
          },
          problemText,
          aiAnalysis,
          {
            name: service.serviceName,
            durationMinutes: service.durationMinutes,
          }
        ),
        { reply_markup: adminStatusMenu(requestId) }
      );
    }

    return {
      handled: true,
      action: "request_created",
      requestId,
    };
  };

  if (
    command.type === "help" ||
    (command.type === "empty" && !message.contact) ||
    text === BUTTONS.help
  ) {
    await send(
      telegramApi,
      chatId,
      buildHelpText(),
      userMenu
    );
    return { handled: true, action: "help" };
  }

  if (command.type === "telegram_id") {
    await send(
      telegramApi,
      chatId,
      `Ваш Telegram ID: ${message.from.id}`,
      userMenu
    );
    return { handled: true, action: "telegram_id" };
  }

  if (
    command.type === "services" ||
    text === BUTTONS.services
  ) {
    const services = await repository.listActiveServices(env.DB);
    await send(
      telegramApi,
      chatId,
      formatServiceList(services),
      userMenu
    );
    return { handled: true, action: "services" };
  }

  if (
    command.type === "my_requests" ||
    text === BUTTONS.myRequests
  ) {
    const requests = await repository.listCustomerRequests(
      env.DB,
      message.from.id
    );
    await send(
      telegramApi,
      chatId,
      formatCustomerRequests(requests),
      userMenu
    );
    return { handled: true, action: "my_requests" };
  }

  if (
    command.type === "admin_requests" ||
    text === BUTTONS.adminRequests
  ) {
    if (String(chatId) !== String(env.ADMIN_CHAT_ID || "")) {
      await send(
        telegramApi,
        chatId,
        "Команда доступна только администратору.",
        userMenu
      );
      return { handled: true, action: "admin_requests_denied" };
    }

    await showAdminRequests(chatId, "active", "all", 1);
    return { handled: true, action: "admin_requests" };
  }

  if (text === BUTTONS.archive) {
    if (String(chatId) !== String(env.ADMIN_CHAT_ID || "")) {
      await send(
        telegramApi,
        chatId,
        "Команда доступна только администратору.",
        userMenu
      );
      return { handled: true, action: "archive_denied" };
    }
    await showAdminRequests(chatId, "archive", "all", 1);
    return { handled: true, action: "archive" };
  }

  if (
    command.type === "business_schedule" ||
    text === BUTTONS.businessSchedule
  ) {
    if (String(chatId) !== String(env.ADMIN_CHAT_ID || "")) {
      await send(
        telegramApi,
        chatId,
        "Команда доступна только администратору.",
        userMenu
      );
      return { handled: true, action: "business_schedule_denied" };
    }

    const schedule = await repository.getBusinessSchedule(env.DB);
    await send(
      telegramApi,
      chatId,
      formatBusinessSchedule(schedule),
      { reply_markup: businessScheduleMenu(schedule) }
    );
    return { handled: true, action: "business_schedule" };
  }

  if (text === BUTTONS.masters) {
    if (String(chatId) !== String(env.ADMIN_CHAT_ID || "")) {
      await send(
        telegramApi,
        chatId,
        "Команда доступна только администратору.",
        userMenu
      );
      return { handled: true, action: "masters_denied" };
    }
    const masters = await repository.listServiceMasters(env.DB);
    await send(
      telegramApi,
      chatId,
      formatMasterDirectory(masters),
      { reply_markup: masterDirectoryMenu(masters) }
    );
    return { handled: true, action: "masters" };
  }

  if (text === BUTTONS.cancel) {
    const currentState = await repository.getConversationState(
      env.DB,
      message.from.id
    );
    await repository.clearConversationState(
      env.DB,
      message.from.id
    );
    await send(
      telegramApi,
      chatId,
      currentState?.step === "awaiting_schedule_datetime"
        ? "Назначение визита отменено."
        : currentState?.step === "awaiting_business_schedule_times"
          ? "Изменение расписания отменено."
          : currentState?.step === "awaiting_business_change_notice"
            ? "Изменение правила записи отменено."
          : currentState?.step === "awaiting_business_post_count"
            ? "Изменение количества постов отменено."
          : currentState?.step === "awaiting_master_name"
            ? "Добавление мастера отменено."
          : currentState?.step === "awaiting_master_schedule_times"
            ? "Изменение расписания мастера отменено."
          : currentState?.step === "awaiting_master_telegram_id"
            ? "Настройка Telegram-уведомлений отменена."
          : currentState?.step === "awaiting_master_absence_dates"
            ? "Добавление отсутствия мастера отменено."
          : currentState?.step?.startsWith("awaiting_appointment_cancel_")
            ? "Отмена визита прервана. Запись сохранена."
          : "Создание заявки отменено.",
      userMenu
    );
    return { handled: true, action: "request_cancelled" };
  }

  if (command.type === "message") {
    const appointmentCancelState =
      await repository.getConversationState(
        env.DB,
        message.from.id
      );

    if (
      appointmentCancelState?.step ===
      "awaiting_appointment_cancel_reason"
    ) {
      const reason = text.replace(/\s+/g, " ").trim();
      if (reason.length < 3 || reason.length > 200) {
        await send(
          telegramApi,
          chatId,
          "Причина должна содержать от 3 до 200 символов.",
          cancelMenu
        );
        return { handled: true, action: "appointment_cancel_reason_invalid" };
      }

      const requestId = Number(
        appointmentCancelState.payload?.requestId
      );
      await repository.setConversationState(
        env.DB,
        message.from.id,
        "awaiting_appointment_cancel_confirmation",
        { requestId, reason },
        15
      );
      await send(
        telegramApi,
        chatId,
        [
          `Подтвердите отмену визита по заявке #${requestId}.`,
          `Причина: ${reason}`,
          "После подтверждения время станет доступно другим клиентам.",
        ].join("\n"),
        {
          reply_markup:
            appointmentCancellationConfirmationMenu(requestId),
        }
      );
      return {
        handled: true,
        action: "appointment_cancel_confirmation_requested",
        requestId,
      };
    }
  }

  if (
    command.type === "message" &&
    String(chatId) === String(env.ADMIN_CHAT_ID || "")
  ) {
    const scheduleState = await repository.getConversationState(
      env.DB,
      message.from.id
    );

    if (scheduleState?.step === "awaiting_master_name") {
      const name = command.text.replace(/\s+/g, " ").trim();
      if (name.length < 2 || name.length > 60) {
        await send(
          telegramApi,
          chatId,
          "Имя мастера должно содержать от 2 до 60 символов.",
          masterNameMenu
        );
        return { handled: true, action: "master_name_invalid" };
      }
      const master = await repository.createServiceMaster(env.DB, name);
      await repository.clearConversationState(env.DB, message.from.id);
      const masters = await repository.listServiceMasters(env.DB);
      await send(
        telegramApi,
        chatId,
        `✅ Мастер ${master.name} добавлен.`,
        userMenu
      );
      await send(
        telegramApi,
        chatId,
        formatMasterDirectory(masters),
        { reply_markup: masterDirectoryMenu(masters) }
      );
      return { handled: true, action: "master_created", masterId: master.id };
    }

    if (scheduleState?.step === "awaiting_master_schedule_times") {
      const validation = parseScheduleTimes(command.text);
      if (!validation.ok) {
        await send(
          telegramApi,
          chatId,
          validation.message,
          scheduleTimesMenu
        );
        return { handled: true, action: "master_schedule_times_invalid" };
      }
      const masterId = Number(scheduleState.payload?.masterId);
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master) {
        await repository.clearConversationState(env.DB, message.from.id);
        await send(telegramApi, chatId, "Мастер не найден.", userMenu);
        return { handled: true, action: "master_schedule_times_rejected" };
      }
      const updated = await repository.updateServiceMasterSchedule(
        env.DB,
        masterId,
        { workDays: master.workDays, slotTimes: validation.value }
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      await repository.clearConversationState(env.DB, message.from.id);
      await send(
        telegramApi,
        chatId,
        `✅ Время приёма мастера ${updated.name} обновлено.`,
        userMenu
      );
      await send(
        telegramApi,
        chatId,
        formatMasterSchedule(updated, businessSchedule),
        { reply_markup: masterScheduleMenu(updated, businessSchedule) }
      );
      return {
        handled: true,
        action: "master_schedule_times_updated",
        masterId,
        slotTimes: validation.value,
      };
    }

    if (scheduleState?.step === "awaiting_master_telegram_id") {
      const masterId = Number(scheduleState.payload?.masterId);
      const master = await repository.getServiceMaster(env.DB, masterId);
      const rawId = command.text.trim();
      if (!master) {
        await repository.clearConversationState(env.DB, message.from.id);
        await send(telegramApi, chatId, "Мастер не найден.", userMenu);
        return { handled: true, action: "master_telegram_rejected" };
      }
      if (rawId !== "0" && !/^\d{5,20}$/.test(rawId)) {
        await send(
          telegramApi,
          chatId,
          "Telegram ID должен содержать от 5 до 20 цифр. Для отключения отправьте 0."
        );
        return { handled: true, action: "master_telegram_invalid" };
      }
      const updated = await repository.updateServiceMasterTelegramId(
        env.DB,
        masterId,
        rawId === "0" ? null : rawId
      );
      if (!updated) {
        await send(
          telegramApi,
          chatId,
          "Этот Telegram ID уже привязан к другому мастеру или мастер удалён. Введите другой ID."
        );
        return { handled: true, action: "master_telegram_rejected" };
      }
      await repository.clearConversationState(env.DB, message.from.id);
      const delivered = updated?.telegram_user_id
        ? await notifyMaster(
            updated.telegram_user_id,
            `✅ Уведомления ServiceFlow AI подключены.\nМастер: ${updated.name}`
          )
        : false;
      await send(
        telegramApi,
        chatId,
        rawId === "0"
          ? `✅ Telegram-уведомления мастера ${master.name} отключены.`
          : delivered
            ? `✅ Telegram мастера ${master.name} подключён. Тестовое сообщение доставлено.`
            : `⚠️ ID сохранён, но сообщение не доставлено. Мастер должен открыть бота, нажать Start, затем повторите настройку.`,
        userMenu
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      await send(
        telegramApi,
        chatId,
        formatMasterSchedule(updated, businessSchedule),
        { reply_markup: masterScheduleMenu(updated, businessSchedule) }
      );
      return {
        handled: true,
        action: "master_telegram_updated",
        masterId,
        delivered,
      };
    }

    if (scheduleState?.step === "awaiting_master_absence_dates") {
      const validation = parseMasterAbsenceDates(command.text, now());
      if (!validation.ok) {
        await send(
          telegramApi,
          chatId,
          validation.message,
          { reply_markup: { keyboard: [[{ text: BUTTONS.cancel }]], resize_keyboard: true } }
        );
        return { handled: true, action: "master_absence_dates_invalid" };
      }
      const masterId = Number(scheduleState.payload?.masterId);
      const absenceType = scheduleState.payload?.absenceType;
      const master = await repository.getServiceMaster(env.DB, masterId);
      if (!master || !["day_off", "vacation", "sick"].includes(absenceType)) {
        await repository.clearConversationState(env.DB, message.from.id);
        await send(telegramApi, chatId, "Мастер или тип отсутствия не найден.", userMenu);
        return { handled: true, action: "master_absence_rejected" };
      }
      const absence = await repository.createMasterAbsence(
        env.DB,
        masterId,
        absenceType,
        validation.startDate,
        validation.endDate
      );
      if (!absence) {
        await send(
          telegramApi,
          chatId,
          "Этот период пересекается с уже добавленным отсутствием. Введите другие даты или нажмите «❌ Отмена».",
          { reply_markup: { keyboard: [[{ text: BUTTONS.cancel }]], resize_keyboard: true } }
        );
        return { handled: true, action: "master_absence_overlap" };
      }
      const [conflicts, absences] = await Promise.all([
        repository.listMasterAppointmentsInRange(
          env.DB,
          masterId,
          validation.startDate,
          validation.endDate
        ),
        repository.listMasterAbsences(env.DB, masterId, moscowDateKey(now())),
      ]);
      await repository.clearConversationState(env.DB, message.from.id);
      await send(
        telegramApi,
        chatId,
        [
          `✅ ${absenceTypeLabel(absenceType)} мастера ${master.name} добавлен.`,
          `Даты: ${dateRangeLabel(absence)}.`,
          ...(conflicts.length
            ? [
                `⚠️ На этот период уже назначены заявки: ${conflicts.map((item) => `#${item.id}`).join(", ")}. Их нужно перенести или сменить мастера.`,
              ]
            : []),
        ].join("\n"),
        userMenu
      );
      await send(
        telegramApi,
        chatId,
        formatMasterAbsences(master, absences),
        { reply_markup: masterAbsencesMenu(masterId, absences) }
      );
      return {
        handled: true,
        action: "master_absence_created",
        masterId,
        absenceId: absence.id,
        conflicts: conflicts.length,
      };
    }

    if (scheduleState?.step === "awaiting_business_schedule_times") {
      const validation = parseScheduleTimes(command.text);

      if (!validation.ok) {
        await send(
          telegramApi,
          chatId,
          validation.message,
          scheduleTimesMenu
        );
        return {
          handled: true,
          action: "business_schedule_times_invalid",
        };
      }

      const schedule = await repository.getBusinessSchedule(env.DB);
      const updated = await repository.updateBusinessSchedule(env.DB, {
        ...schedule,
        slotTimes: validation.value,
      });
      await repository.clearConversationState(env.DB, message.from.id);
      await send(
        telegramApi,
        chatId,
        "✅ Время приёма обновлено.",
        userMenu
      );
      await send(
        telegramApi,
        chatId,
        formatBusinessSchedule(updated),
        { reply_markup: businessScheduleMenu(updated) }
      );
      return {
        handled: true,
        action: "business_schedule_times_updated",
        slotTimes: updated.slotTimes,
      };
    }


    if (scheduleState?.step === "awaiting_business_change_notice") {
      const value = Number(command.text);
      if (!/^\d{1,3}$/.test(command.text) || !Number.isInteger(value) || value > 168) {
        await send(
          telegramApi,
          chatId,
          "Введите целое число от 0 до 168.",
          changeNoticeMenu
        );
        return { handled: true, action: "business_change_notice_invalid" };
      }

      const schedule = await repository.getBusinessSchedule(env.DB);
      const updated = await repository.updateBusinessSchedule(env.DB, {
        ...schedule,
        changeNoticeHours: value,
      });
      await repository.clearConversationState(env.DB, message.from.id);
      await send(telegramApi, chatId, "✅ Правило изменения записи обновлено.", userMenu);
      await send(
        telegramApi,
        chatId,
        formatBusinessSchedule(updated),
        { reply_markup: businessScheduleMenu(updated) }
      );
      return {
        handled: true,
        action: "business_change_notice_updated",
        changeNoticeHours: updated.changeNoticeHours,
      };
    }

    if (scheduleState?.step === "awaiting_business_post_count") {
      const value = Number(command.text);
      if (!/^\d{1,2}$/.test(command.text) || !Number.isInteger(value) || value < 1 || value > 10) {
        await send(
          telegramApi,
          chatId,
          "Введите целое число от 1 до 10.",
          postCountMenu
        );
        return { handled: true, action: "business_post_count_invalid" };
      }

      const schedule = await repository.getBusinessSchedule(env.DB);
      const updated = await repository.updateBusinessSchedule(env.DB, {
        ...schedule,
        postCount: value,
      });
      await repository.clearConversationState(env.DB, message.from.id);
      await send(telegramApi, chatId, "✅ Количество сервисных постов обновлено.", userMenu);
      await send(
        telegramApi,
        chatId,
        formatBusinessSchedule(updated),
        { reply_markup: businessScheduleMenu(updated) }
      );
      return {
        handled: true,
        action: "business_post_count_updated",
        postCount: updated.postCount,
      };
    }

    if (scheduleState?.step === "awaiting_schedule_datetime") {
      const validation = parseVisitDateTime(command.text, now());

      if (!validation.ok) {
        await send(
          telegramApi,
          chatId,
          validation.message,
          scheduleMenu
        );
        return { handled: true, action: "schedule_datetime_invalid" };
      }

      const requestId = Number(scheduleState.payload?.requestId);
      const requestDetails = await repository.getRequestSchedulingDetails(
        env.DB,
        requestId
      );
      const businessSchedule = await repository.getBusinessSchedule(env.DB);
      const masterAbsent = requestDetails?.assigned_master_id
        ? await repository.isMasterAbsentOnDate(
            env.DB,
            requestDetails.assigned_master_id,
            moscowDateKey(validation.value)
          )
        : false;
      const masterEligible = requestDetails?.assigned_master_id
        ? await repository.isMasterEligibleForService(
            env.DB,
            requestDetails.assigned_master_id,
            requestDetails.service_id ?? null
          )
        : true;
      if (
        requestDetails?.assigned_master_id &&
        (!masterEligible ||
          !scheduleAllowsDateTime(
            validation.value,
            effectiveMasterSchedule(requestDetails, businessSchedule)
          ) || masterAbsent)
      ) {
        await send(
          telegramApi,
          chatId,
          "У назначенного мастера в это время нет приёма. Выберите время из его графика или сначала смените мастера.",
          scheduleMenu
        );
        return { handled: true, action: "schedule_datetime_master_unavailable" };
      }
      const serviceRequest = await repository.scheduleServiceRequest(
        env.DB,
        requestId,
        validation.value
      );

      if (!serviceRequest) {
        await repository.clearConversationState(
          env.DB,
          message.from.id
        );
        await send(
          telegramApi,
          chatId,
          "Не удалось назначить визит: время занято или статус заявки изменён.",
          userMenu
        );
        return { handled: true, action: "request_schedule_rejected" };
      }

      await repository.clearConversationState(
        env.DB,
        message.from.id
      );
      const notification = formatScheduleNotification(
        requestId,
        serviceRequest.scheduled_at,
        serviceRequest.master_name
      );
      await send(
        telegramApi,
        chatId,
        `✅ Время сохранено.\n${notification}`,
        userMenu
      );
      await send(
        telegramApi,
        serviceRequest.customer_telegram_user_id,
        notification,
        { reply_markup: appointmentActionMenu(requestId) }
      );
      await notifyMaster(
        serviceRequest.master_telegram_user_id,
        formatMasterScheduleNotification(serviceRequest)
      );

      return {
        handled: true,
        action: "request_scheduled",
        requestId,
        scheduledAt: serviceRequest.scheduled_at,
      };
    }
  }

  if (
    text === BUTTONS.request ||
    (command.type === "request" && !command.problemText)
  ) {
    const services = await repository.listActiveServices(env.DB);
    await repository.setConversationState(
      env.DB,
      message.from.id,
      "awaiting_request_service"
    );
    await send(
      telegramApi,
      chatId,
      "🔧 Выберите услугу или нажмите «Другое / не знаю».",
      { reply_markup: serviceSelectionMenu(services) }
    );
    return { handled: true, action: "request_service_selection" };
  }

  if (command.type === "request") {
    const validation = validateProblemText(
      command.problemText
    );

    if (!validation.ok) {
      await send(telegramApi, chatId, validation.message);
      return {
        handled: true,
        action: "request_invalid",
      };
    }

    const services = await repository.listActiveServices(env.DB);
    await repository.setConversationState(
      env.DB,
      message.from.id,
      "awaiting_request_service",
      { problemText: validation.value }
    );
    await send(
      telegramApi,
      chatId,
      "🔧 Выберите услугу или нажмите «Другое / не знаю».",
      { reply_markup: serviceSelectionMenu(services) }
    );
    return { handled: true, action: "request_service_selection" };
  }

  if (command.type === "message") {
    const state = await repository.getConversationState(
      env.DB,
      message.from.id
    );

    if (state?.step === "awaiting_problem") {
      const validation = validateProblemText(command.text);

      if (!validation.ok) {
        await send(
          telegramApi,
          chatId,
          validation.message,
          cancelMenu
        );
        return {
          handled: true,
          action: "request_invalid",
        };
      }

      await repository.setConversationState(
        env.DB,
        message.from.id,
        "awaiting_phone",
        { ...state.payload, problemText: validation.value }
      );
      await send(
        telegramApi,
        chatId,
        [
          "Укажите телефон для связи.",
          "Можно нажать кнопку ниже или ввести номер сообщением.",
        ].join("\n"),
        phoneMenu
      );
      return { handled: true, action: "request_problem_saved" };
    }
  }

  const state = await repository.getConversationState(
    env.DB,
    message.from.id
  );

  if (state?.step === "awaiting_phone") {
    if (
      message.contact?.user_id &&
      Number(message.contact.user_id) !== Number(message.from.id)
    ) {
      await send(
        telegramApi,
        chatId,
        "Нужен ваш номер телефона, а не контакт другого человека.",
        phoneMenu
      );
      return { handled: true, action: "phone_owner_invalid" };
    }

    const phoneValue =
      message.contact?.phone_number || message.text;
    const validation = validatePhone(phoneValue);

    if (!validation.ok) {
      await send(
        telegramApi,
        chatId,
        validation.message,
        phoneMenu
      );
      return { handled: true, action: "phone_invalid" };
    }

    const payload = {
      ...state.payload,
      phone: validation.value,
    };
    await repository.setConversationState(
      env.DB,
      message.from.id,
      "awaiting_confirmation",
      payload
    );
    await send(
      telegramApi,
      chatId,
      formatRequestPreview(
        payload.problemText,
        payload.phone,
        payload.serviceName
      ),
      confirmationMenu
    );
    return { handled: true, action: "request_preview" };
  }

  if (
    state?.step === "awaiting_confirmation" &&
    text === BUTTONS.confirm
  ) {
    await repository.clearConversationState(
      env.DB,
      message.from.id
    );
    return createRequest(
      state.payload.problemText,
      state.payload.phone,
      state.payload
    );
  }

  const fallback =
    command.type === "unknown"
      ? "Неизвестная команда. Используйте /help."
      : [
          "Выберите действие кнопкой внизу чата.",
          "Для заявки нажмите «📝 Оставить заявку».",
        ].join("\n");

  await send(telegramApi, chatId, fallback, userMenu);
  return { handled: true, action: "fallback" };
}
