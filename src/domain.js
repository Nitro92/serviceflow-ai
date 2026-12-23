export const REQUEST_STATUSES = Object.freeze([
  "new",
  "accepted",
  "in_progress",
  "completed",
  "cancelled",
]);

export const DEFAULT_BUSINESS_SCHEDULE = Object.freeze({
  workDays: Object.freeze([1, 2, 3, 4, 5, 6]),
  slotTimes: Object.freeze(["10:00", "12:00", "14:00", "16:00"]),
  horizonDays: 14,
  slotLimit: 12,
  changeNoticeHours: 2,
  postCount: 2,
});

const WEEKDAY_LABELS = Object.freeze({
  1: "Пн",
  2: "Вт",
  3: "Ср",
  4: "Чт",
  5: "Пт",
  6: "Сб",
  7: "Вс",
});

export function normalizeText(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ");
}

export function parseCommand(value) {
  const text = normalizeText(value);

  if (!text) {
    return { type: "empty" };
  }

  const match = text.match(/^\/([a-z_]+)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i);

  if (!match) {
    return { type: "message", text };
  }

  const name = match[1].toLowerCase();
  const payload = normalizeText(match[2]);

  if (name === "start" || name === "help") {
    return { type: "help" };
  }

  if (name === "id") {
    return { type: "telegram_id" };
  }

  if (name === "services") {
    return { type: "services" };
  }

  if (name === "request") {
    return { type: "request", problemText: payload };
  }

  if (name === "myrequests") {
    return { type: "my_requests" };
  }

  if (name === "requests") {
    return { type: "admin_requests" };
  }

  if (name === "schedule") {
    return { type: "business_schedule" };
  }

  return { type: "unknown", name };
}

export function validateProblemText(value) {
  const text = normalizeText(value);

  if (text.length < 10) {
    return {
      ok: false,
      message:
        "Опишите проблему подробнее — минимум 10 символов.\n" +
        "Например: появился стук в передней подвеске",
    };
  }

  if (text.length > 1000) {
    return {
      ok: false,
      message: "Описание слишком длинное. Максимум — 1000 символов.",
    };
  }

  return { ok: true, value: text };
}

export function validatePhone(value) {
  const raw = normalizeText(value);
  const digits = raw.replace(/\D/g, "");

  let normalized = digits;
  if (digits.length === 10) normalized = `7${digits}`;
  if (digits.length === 11 && digits.startsWith("8")) {
    normalized = `7${digits.slice(1)}`;
  }

  if (normalized.length < 11 || normalized.length > 15) {
    return {
      ok: false,
      message:
        "Не удалось распознать номер. Нажмите «📱 Поделиться телефоном» " +
        "или введите номер, например: +7 999 123-45-67.",
    };
  }

  return { ok: true, value: `+${normalized}` };
}

const MOSCOW_UTC_OFFSET_MINUTES = 180;
const MAX_SCHEDULE_DAYS = 366;

function moscowDateParts(date) {
  const shifted = new Date(
    date.getTime() + MOSCOW_UTC_OFFSET_MINUTES * 60_000
  );

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function parseVisitDateTime(value, now = new Date()) {
  const text = normalizeText(value);
  const match = text.match(
    /^(\d{1,2})\.(\d{1,2})(?:\.(\d{2}|\d{4}))?\s+([01]?\d|2[0-3]):([0-5]\d)$/
  );

  if (!match) {
    return {
      ok: false,
      message:
        "Введите дату и время в формате ДД.ММ.ГГГГ ЧЧ:ММ.\n" +
        "Например: 18.12.2026 10:30",
    };
  }

  const currentParts = moscowDateParts(now);
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = match[3] ? Number(match[3]) : currentParts.year;
  if (year < 100) year += 2000;
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  const timestamp = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute
  ) - MOSCOW_UTC_OFFSET_MINUTES * 60_000;
  const shifted = new Date(
    timestamp + MOSCOW_UTC_OFFSET_MINUTES * 60_000
  );
  const validCalendarDate =
    shifted.getUTCFullYear() === year &&
    shifted.getUTCMonth() + 1 === month &&
    shifted.getUTCDate() === day &&
    shifted.getUTCHours() === hour &&
    shifted.getUTCMinutes() === minute;

  if (!validCalendarDate) {
    return {
      ok: false,
      message: "Такой даты не существует. Проверьте день и месяц.",
    };
  }

  if (timestamp <= now.getTime() + 5 * 60_000) {
    return {
      ok: false,
      message: "Время визита должно быть в будущем.",
    };
  }

  if (timestamp > now.getTime() + MAX_SCHEDULE_DAYS * 86_400_000) {
    return {
      ok: false,
      message: "Запись можно назначить не более чем на год вперёд.",
    };
  }

  return { ok: true, value: new Date(timestamp).toISOString() };
}

export function formatVisitDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "не указано";

  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(",", "");
}

export function buildVisitSlots(
  now = new Date(),
  options = {}
) {
  const legacyTimes = Array.isArray(options.hours)
    ? options.hours.map((hour) => `${String(hour).padStart(2, "0")}:00`)
    : null;
  const workDays = Array.isArray(options.workDays)
    ? options.workDays
    : DEFAULT_BUSINESS_SCHEDULE.workDays;
  const slotTimes = Array.isArray(options.slotTimes)
    ? options.slotTimes
    : legacyTimes || DEFAULT_BUSINESS_SCHEDULE.slotTimes;
  const days = Number(
    options.horizonDays || options.days || DEFAULT_BUSINESS_SCHEDULE.horizonDays
  );
  const limit = Number(
    options.slotLimit || options.limit || DEFAULT_BUSINESS_SCHEDULE.slotLimit
  );
  const slots = [];
  const current = moscowDateParts(now);
  const firstDay = Date.UTC(current.year, current.month - 1, current.day);
  const minimumTime = now.getTime() + 60 * 60_000;

  for (let dayOffset = 0; dayOffset < days; dayOffset += 1) {
    const day = new Date(firstDay + dayOffset * 86_400_000);

    const weekday = day.getUTCDay() || 7;
    if (!workDays.includes(weekday)) continue;

    for (const slotTime of slotTimes) {
      const [hour, minute] = String(slotTime).split(":").map(Number);
      if (!Number.isInteger(hour) || !Number.isInteger(minute)) continue;
      const timestamp = Date.UTC(
        day.getUTCFullYear(),
        day.getUTCMonth(),
        day.getUTCDate(),
        hour,
        minute
      ) - MOSCOW_UTC_OFFSET_MINUTES * 60_000;

      if (timestamp <= minimumTime) continue;

      const value = new Date(timestamp).toISOString();
      const label = new Intl.DateTimeFormat("ru-RU", {
        timeZone: "Europe/Moscow",
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .format(new Date(timestamp))
        .replace(",", " •");

      slots.push({ value, label });
      if (slots.length >= limit) return slots;
    }
  }

  return slots;
}

export function filterAvailableVisitSlots(
  slots,
  bookings,
  durationMinutes,
  postCount,
  excludeRequestId = null,
  assignedMasterId = null
) {
  const duration = Number(durationMinutes);
  const capacity = Number(postCount);
  if (!Number.isFinite(duration) || duration <= 0) return [];
  if (!Number.isInteger(capacity) || capacity < 1) return [];

  return slots.filter((slot) => {
    const start = new Date(slot.value).getTime();
    const end = start + duration * 60_000;
    if (!Number.isFinite(start)) return false;

    if (assignedMasterId !== null) {
      const masterOccupied = bookings.some((booking) => {
        if (
          excludeRequestId !== null &&
          Number(booking.id) === Number(excludeRequestId)
        ) {
          return false;
        }
        if (
          Number(booking.assigned_master_id) !== Number(assignedMasterId)
        ) {
          return false;
        }
        const occupiedStart = new Date(booking.scheduled_at).getTime();
        const occupiedDuration = Number(
          booking.scheduled_duration_minutes || 60
        );
        const occupiedEnd = booking.scheduled_end_at
          ? new Date(booking.scheduled_end_at).getTime()
          : occupiedStart + occupiedDuration * 60_000;
        return occupiedStart < end && occupiedEnd > start;
      });
      if (masterOccupied) return false;
    }

    for (let post = 1; post <= capacity; post += 1) {
      const occupied = bookings.some((booking) => {
        if (
          excludeRequestId !== null &&
          Number(booking.id) === Number(excludeRequestId)
        ) {
          return false;
        }
        if (Number(booking.service_post || 1) !== post) return false;
        const occupiedStart = new Date(booking.scheduled_at).getTime();
        const occupiedDuration = Number(
          booking.scheduled_duration_minutes || 60
        );
        const occupiedEnd = booking.scheduled_end_at
          ? new Date(booking.scheduled_end_at).getTime()
          : occupiedStart + occupiedDuration * 60_000;
        return occupiedStart < end && occupiedEnd > start;
      });
      if (!occupied) return true;
    }
    return false;
  });
}

export function parseScheduleTimes(value) {
  const tokens = String(value || "")
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);

  if (tokens.length < 1 || tokens.length > 10) {
    return {
      ok: false,
      message: "Укажите от 1 до 10 интервалов, например: 10:00 12:00 14:00 16:00",
    };
  }

  const minutes = [];
  for (const token of tokens) {
    const match = token.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!match) {
      return {
        ok: false,
        message: `Не удалось распознать «${token}». Используйте формат ЧЧ:ММ.`,
      };
    }
    minutes.push(Number(match[1]) * 60 + Number(match[2]));
  }

  const unique = [...new Set(minutes)].sort((a, b) => a - b);
  return {
    ok: true,
    value: unique.map(
      (total) =>
        `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
          total % 60
        ).padStart(2, "0")}`
    ),
  };
}

export function formatBusinessSchedule(schedule = DEFAULT_BUSINESS_SCHEDULE) {
  const workDays = Array.isArray(schedule.workDays)
    ? schedule.workDays
    : DEFAULT_BUSINESS_SCHEDULE.workDays;
  const slotTimes = Array.isArray(schedule.slotTimes)
    ? schedule.slotTimes
    : DEFAULT_BUSINESS_SCHEDULE.slotTimes;
  const changeNoticeHours = Number.isInteger(schedule.changeNoticeHours)
    ? schedule.changeNoticeHours
    : DEFAULT_BUSINESS_SCHEDULE.changeNoticeHours;
  const postCount = Number.isInteger(schedule.postCount)
    ? schedule.postCount
    : DEFAULT_BUSINESS_SCHEDULE.postCount;

  return [
    "⚙️ Расписание автосервиса",
    "",
    `Рабочие дни: ${workDays.map((day) => WEEKDAY_LABELS[day]).join(", ")}`,
    `Время приёма: ${slotTimes.join(", ")}`,
    `Сервисных постов: ${postCount}`,
    changeNoticeHours === 0
      ? "Изменение записи клиентом: без ограничения по времени"
      : `Изменение записи клиентом: не позднее чем за ${changeNoticeHours} ч`,
    "Часовой пояс: Москва",
    "",
    "Нажмите на день, чтобы включить или выключить его.",
  ].join("\n");
}

export function canCustomerChangeAppointment(
  scheduledAt,
  currentTime,
  changeNoticeHours = DEFAULT_BUSINESS_SCHEDULE.changeNoticeHours
) {
  const scheduledTime = new Date(scheduledAt).getTime();
  const nowTime = new Date(currentTime).getTime();
  const noticeHours = Number(changeNoticeHours);

  if (
    !Number.isFinite(scheduledTime) ||
    !Number.isFinite(nowTime) ||
    !Number.isInteger(noticeHours) ||
    noticeHours < 0
  ) {
    return false;
  }

  return scheduledTime > nowTime + noticeHours * 60 * 60_000;
}

export function formatServiceList(services) {
  if (!Array.isArray(services) || services.length === 0) {
    return "Список услуг пока не заполнен.";
  }

  const lines = services.map((service, index) => {
    const price = Number(service.price_from);
    const hasPrice =
      service.price_from !== null &&
      service.price_from !== undefined &&
      service.price_from !== "" &&
      Number.isFinite(price);
    const priceText = hasPrice
      ? `от ${price.toLocaleString("ru-RU")} ₽`
      : "цена по запросу";

    const duration = Number(service.duration_minutes);
    const durationText = Number.isFinite(duration) && duration > 0
      ? `, ${duration} мин.`
      : "";
    return `${index + 1}. ${service.name} — ${priceText}${durationText}`;
  });

  return [
    "🔧 Услуги автосервиса",
    "",
    ...lines,
    "",
    "Цены демонстрационные и не являются офертой.",
  ].join("\n");
}

export function formatRequestConfirmation(requestId) {
  return [
    "✅ Заявка принята",
    "",
    `Номер: #${requestId}`,
    "Администратор изучит описание и свяжется с вами.",
  ].join("\n");
}

export function formatAdminRequest(
  requestId,
  customer,
  problemText,
  aiAnalysis = null,
  service = null
) {
  const username = customer.username
    ? `@${customer.username}`
    : "не указан";

  const categoryLabels = {
    diagnostics: "диагностика",
    engine: "двигатель",
    transmission: "трансмиссия",
    suspension: "подвеска и рулевое",
    brakes: "тормозная система",
    electrics: "электрика",
    climate: "климатическая система",
    maintenance: "техническое обслуживание",
    tires: "колёса и шины",
    body: "кузов",
    other: "другое",
  };
  const urgencyLabels = {
    low: "низкая",
    normal: "обычная",
    high: "высокая",
  };

  const aiBlock = aiAnalysis
    ? [
        "",
        "🤖 AI-анализ (не является диагнозом)",
        `Категория: ${
          categoryLabels[aiAnalysis.category] || aiAnalysis.category
        }`,
        `Срочность: ${
          urgencyLabels[aiAnalysis.urgency] || aiAnalysis.urgency
        }`,
        `Резюме: ${aiAnalysis.summary}`,
        ...(aiAnalysis.safetyNote
          ? [`⚠️ ${aiAnalysis.safetyNote}`]
          : []),
      ]
    : [];

  return [
    "🚗 Новая заявка",
    `Номер: #${requestId}`,
    `Клиент: ${customer.firstName || "Без имени"}`,
    `Логин в Telegram: ${username}`,
    `ID в Telegram: ${customer.telegramUserId}`,
    `Телефон: ${customer.phone || "не указан"}`,
    `Услуга: ${service?.name || "не определена"}`,
    ...(service?.durationMinutes
      ? [`Длительность: ${service.durationMinutes} мин.`]
      : []),
    "",
    problemText,
    ...aiBlock,
  ].join("\n");
}

export function formatRequestPreview(problemText, phone, serviceName = null) {
  return [
    "Проверьте заявку:",
    "",
    `Проблема: ${problemText}`,
    `Услуга: ${serviceName || "не определена"}`,
    `Телефон: ${phone}`,
    "",
    "Если всё верно, нажмите «✅ Отправить заявку».",
  ].join("\n");
}

export function formatStatusNotification(requestId, status) {
  const labels = {
    accepted: "✅ Заявка принята автосервисом",
    in_progress: "🔧 Автомобиль принят в работу",
    completed: "🏁 Работы по заявке завершены",
    cancelled: "❌ Заявка отклонена автосервисом",
  };

  return [
    labels[status] || "Статус заявки изменён",
    `Заявка: #${requestId}`,
  ].join("\n");
}

export function formatScheduleNotification(
  requestId,
  scheduledAt,
  masterName = null
) {
  return [
    "📅 Визит в автосервис назначен",
    `Заявка: #${requestId}`,
    `Дата и время: ${formatVisitDateTime(scheduledAt)} (МСК)`,
    ...(masterName ? [`Мастер: ${masterName}`] : []),
    "Если время не подходит, свяжитесь с администратором.",
  ].join("\n");
}

export function formatMasterAssignmentNotification(request) {
  return [
    `👨‍🔧 Вам назначена заявка #${request.id}`,
    `Клиент: ${request.customer_name || "не указан"}`,
    `Услуга: ${request.service_name || "не определена"}`,
    ...(request.scheduled_at
      ? [`Визит: ${formatVisitDateTime(request.scheduled_at)} (МСК)`]
      : ["Визит: время ещё не назначено"]),
    "",
    request.problem_text,
  ].join("\n");
}

export function formatMasterScheduleNotification(
  request,
  previousScheduledAt = null
) {
  return [
    previousScheduledAt
      ? `🔄 Визит по заявке #${request.id} перенесён`
      : `📅 Назначен визит по заявке #${request.id}`,
    ...(previousScheduledAt
      ? [`Было: ${formatVisitDateTime(previousScheduledAt)} (МСК)`]
      : []),
    `Стало: ${formatVisitDateTime(request.scheduled_at)} (МСК)`,
    `Клиент: ${request.customer_name || "не указан"}`,
    `Услуга: ${request.service_name || "не определена"}`,
  ].join("\n");
}

export function formatMasterStatusNotification(request, reason = null) {
  const labels = {
    in_progress: "🔧 Заявка принята в работу",
    completed: "🏁 Работы по заявке завершены",
    cancelled: "❌ Заявка отменена",
  };
  return [
    labels[request.status] || "Статус заявки изменён",
    `Заявка: #${request.id}`,
    `Клиент: ${request.customer_name || request.first_name || "не указан"}`,
    ...(request.scheduled_at
      ? [`Визит: ${formatVisitDateTime(request.scheduled_at)} (МСК)`]
      : []),
    ...(reason ? [`Причина: ${reason}`] : []),
  ].join("\n");
}

export function formatAppointmentReminder(
  requestId,
  scheduledAt,
  reminderType
) {
  const heading =
    reminderType === "2h"
      ? "⏰ Скоро визит в автосервис"
      : "🔔 Напоминание о визите в автосервис";

  return [
    heading,
    `Заявка: #${requestId}`,
    `Дата и время: ${formatVisitDateTime(scheduledAt)} (МСК)`,
    "Если не сможете приехать, заранее свяжитесь с администратором.",
  ].join("\n");
}

export function appointmentActionMenu(requestId, confirmed = false) {
  const buttons = [];

  if (!confirmed) {
    buttons.push({
      text: "✅ Подтвердить визит",
      callback_data: `appointment:${requestId}:confirm`,
    });
  }

  buttons.push({
    text: "🔄 Перенести визит",
    callback_data: `appointment:${requestId}:reschedule`,
  });

  return {
    inline_keyboard: [
      buttons,
      [
        {
          text: "❌ Отменить визит",
          callback_data: `appointment:${requestId}:cancel`,
        },
      ],
    ],
  };
}

function statusLabel(status) {
  return {
    new: "🟦 Новая",
    accepted: "✅ Принята",
    in_progress: "🔧 В работе",
    completed: "🏁 Завершена",
    cancelled: "❌ Отменена",
  }[status] || status;
}

export function formatCustomerRequests(requests) {
  if (!requests.length) {
    return "У вас пока нет заявок.";
  }

  return [
    "📋 Ваши последние заявки",
    "",
    ...requests.map(
      (request) => [
        `#${request.id} — ${statusLabel(request.status)}`,
        request.problem_text,
        ...(request.service_name
          ? [`🔧 ${request.service_name}`]
          : []),
        ...(request.scheduled_at
          ? [`📅 ${formatVisitDateTime(request.scheduled_at)} (МСК)`]
          : []),
      ].join("\n")
    ),
  ].join("\n\n");
}

export function formatActiveRequest(request) {
  const username = request.username
    ? `@${request.username}`
    : "не указан";

  return [
    `📥 Заявка #${request.id}`,
    `Статус: ${statusLabel(request.status)}`,
    `Клиент: ${request.first_name || "Без имени"}`,
    `Логин в Telegram: ${username}`,
    `Телефон: ${request.phone || "не указан"}`,
    `Услуга: ${request.service_name || "не определена"}`,
    ...(request.duration_minutes
      ? [`Длительность: ${request.duration_minutes} мин.`]
      : []),
    ...(request.service_post
      ? [`Пост: №${request.service_post}`]
      : []),
    ...(request.master_name
      ? [`Мастер: ${request.master_name}`]
      : []),
    ...(request.scheduled_at
      ? [`Визит: ${formatVisitDateTime(request.scheduled_at)} (МСК)`]
      : []),
    "",
    request.problem_text,
  ].join("\n");
}

export function formatAdminRequestList(
  requests,
  { scope = "active", total = 0, page = 1, totalPages = 1 } = {}
) {
  const title = scope === "archive" ? "🗂 Архив заявок" : "📥 Активные заявки";
  const lines = [
    `${title}: ${total}`,
    `Страница ${page} из ${totalPages}`,
  ];

  if (!requests.length) {
    lines.push(
      "",
      scope === "archive"
        ? "По выбранному фильтру заявок нет."
        : "Активных заявок по выбранному фильтру нет."
    );
    return lines.join("\n");
  }

  for (const request of requests) {
    const service = request.service_name || "Услуга не определена";
    const customer = request.first_name || "Без имени";
    const problem = String(request.problem_text || "")
      .replace(/\s+/g, " ")
      .trim();
    const preview = problem.length > 70
      ? `${problem.slice(0, 67)}…`
      : problem;

    lines.push(
      "",
      `#${request.id} · ${statusLabel(request.status)}`,
      `${service} · ${customer}`,
      ...(preview ? [preview] : [])
    );
  }

  lines.push("", "Нажмите кнопку с номером, чтобы открыть полную карточку.");
  return lines.join("\n");
}

export function buildHelpText() {
  return [
    "🚗 ServiceFlow AI",
    "",
    "Помогу посмотреть услуги и оставить заявку в автосервис.",
    "",
    "Используйте кнопки внизу чата или команды:",
    "/services — список услуг и демонстрационных цен",
    "/request описание — создать заявку",
    "/myrequests — показать мои заявки",
    "/id — показать ваш Telegram ID",
    "/help — показать справку",
    "",
    "Пример:",
    "/request Hyundai Equus тянет вправо и появился стук",
  ].join("\n");
}
