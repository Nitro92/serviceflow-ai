import {
  buildHelpText,
  formatAdminRequest,
  formatRequestConfirmation,
  formatServiceList,
  parseCommand,
  validateProblemText,
} from "./domain.js";
import {
  createServiceRequest,
  listActiveServices,
  upsertCustomer,
} from "./repository.js";
import { sendTelegramMessage } from "./telegram.js";

const defaultRepository = {
  createServiceRequest,
  listActiveServices,
  upsertCustomer,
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

  if (command.type === "help" || command.type === "empty") {
    await send(telegramApi, chatId, buildHelpText());
    return { handled: true, action: "help" };
  }

  if (command.type === "services") {
    const services = await repository.listActiveServices(env.DB);
    await send(
      telegramApi,
      chatId,
      formatServiceList(services)
    );
    return { handled: true, action: "services" };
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

    const customer = await repository.upsertCustomer(
      env.DB,
      message.from
    );
    const requestId = await repository.createServiceRequest(
      env.DB,
      {
        customerId: customer.id,
        problemText: validation.value,
      }
    );

    await send(
      telegramApi,
      chatId,
      formatRequestConfirmation(requestId)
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
          },
          validation.value
        )
      );
    }

    return {
      handled: true,
      action: "request_created",
      requestId,
    };
  }

  const fallback =
    command.type === "unknown"
      ? "Неизвестная команда. Используйте /help."
      : [
          "Пока я создаю заявку по команде:",
          "/request описание проблемы",
          "",
          "На следующем этапе добавим понимание обычных фраз и голоса.",
        ].join("\n");

  await send(telegramApi, chatId, fallback);
  return { handled: true, action: "fallback" };
}
