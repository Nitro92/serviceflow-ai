import {
  buildHelpText,
  formatAdminRequest,
  formatRequestPreview,
  formatRequestConfirmation,
  formatServiceList,
  parseCommand,
  validateProblemText,
  validatePhone,
} from "./domain.js";
import {
  clearConversationState,
  createServiceRequest,
  getConversationState,
  listActiveServices,
  setConversationState,
  updateCustomerPhone,
  upsertCustomer,
} from "./repository.js";
import { sendTelegramMessage } from "./telegram.js";

const defaultRepository = {
  clearConversationState,
  createServiceRequest,
  getConversationState,
  listActiveServices,
  setConversationState,
  updateCustomerPhone,
  upsertCustomer,
};

const BUTTONS = Object.freeze({
  services: "🔧 Услуги",
  request: "📝 Оставить заявку",
  help: "ℹ️ Помощь",
  cancel: "❌ Отмена",
  sharePhone: "📱 Поделиться телефоном",
  confirm: "✅ Отправить заявку",
});

const mainMenu = {
  reply_markup: {
    keyboard: [
      [
        { text: BUTTONS.services },
        { text: BUTTONS.request },
      ],
      [{ text: BUTTONS.help }],
    ],
    resize_keyboard: true,
    input_field_placeholder: "Выберите действие",
  },
};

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

export async function handleTelegramUpdate(
  update,
  env,
  dependencies = {}
) {
  const message = update?.message;

  if (!message?.chat?.id || !message?.from?.id) {
    return { handled: false };
  }

  const repository =
    dependencies.repository || defaultRepository;
  const send =
    dependencies.sendTelegramMessage || sendTelegramMessage;
  const telegramApi =
    dependencies.telegramApi ||
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
  const chatId = message.chat.id;
  const command = parseCommand(message.text);
  const text = String(message.text || "").trim();

  const createRequest = async (problemText, phone = null) => {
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
      }
    );

    await send(
      telegramApi,
      chatId,
      formatRequestConfirmation(requestId),
      mainMenu
    );

    if (env.ADMIN_CHAT_ID) {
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
          problemText
        )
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
      mainMenu
    );
    return { handled: true, action: "help" };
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
      mainMenu
    );
    return { handled: true, action: "services" };
  }

  if (text === BUTTONS.cancel) {
    await repository.clearConversationState(
      env.DB,
      message.from.id
    );
    await send(
      telegramApi,
      chatId,
      "Создание заявки отменено.",
      mainMenu
    );
    return { handled: true, action: "request_cancelled" };
  }

  if (
    text === BUTTONS.request ||
    (command.type === "request" && !command.problemText)
  ) {
    await repository.setConversationState(
      env.DB,
      message.from.id,
      "awaiting_problem"
    );
    await send(
      telegramApi,
      chatId,
      [
        "Опишите проблему с автомобилем одним сообщением.",
        "",
        "Например: Hyundai Equus тянет вправо и появился стук.",
      ].join("\n"),
      cancelMenu
    );
    return { handled: true, action: "request_started" };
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

    return createRequest(validation.value);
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
        { problemText: validation.value }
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
      problemText: state.payload?.problemText,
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
      formatRequestPreview(payload.problemText, payload.phone),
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
      state.payload.phone
    );
  }

  const fallback =
    command.type === "unknown"
      ? "Неизвестная команда. Используйте /help."
      : [
          "Выберите действие кнопкой внизу чата.",
          "Для заявки нажмите «📝 Оставить заявку».",
        ].join("\n");

  await send(telegramApi, chatId, fallback, mainMenu);
  return { handled: true, action: "fallback" };
}
