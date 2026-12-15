export async function sendTelegramMessage(
  telegramApi,
  chatId,
  text,
  options = {}
) {
  const response = await fetch(`${telegramApi}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      ...options,
    }),
  });

  if (!response.ok) {
    throw new Error(`Telegram sendMessage failed: ${response.status}`);
  }

  return response;
}

export async function answerTelegramCallback(
  telegramApi,
  callbackQueryId,
  text
) {
  const response = await fetch(`${telegramApi}/answerCallbackQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Telegram answerCallbackQuery failed: ${response.status}`
    );
  }

  return response;
}

export async function editTelegramReplyMarkup(
  telegramApi,
  chatId,
  messageId,
  replyMarkup
) {
  const response = await fetch(`${telegramApi}/editMessageReplyMarkup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      reply_markup: replyMarkup,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Telegram editMessageReplyMarkup failed: ${response.status}`
    );
  }

  return response;
}
