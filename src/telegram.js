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
