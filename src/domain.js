export const REQUEST_STATUSES = Object.freeze([
  "new",
  "accepted",
  "in_progress",
  "completed",
  "cancelled",
]);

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

    return `${index + 1}. ${service.name} — ${priceText}`;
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
  aiAnalysis = null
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
    "",
    problemText,
    ...aiBlock,
  ].join("\n");
}

export function formatRequestPreview(problemText, phone) {
  return [
    "Проверьте заявку:",
    "",
    `Проблема: ${problemText}`,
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
      (request) =>
        `#${request.id} — ${statusLabel(request.status)}\n${request.problem_text}`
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
    "",
    request.problem_text,
  ].join("\n");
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
    "/help — показать справку",
    "",
    "Пример:",
    "/request Hyundai Equus тянет вправо и появился стук",
  ].join("\n");
}
