import { handleTelegramUpdate } from "./app.js";
import { markUpdateProcessed } from "./repository.js";
import { processAppointmentReminders } from "./reminders.js";
import { setTelegramWebhook } from "./telegram.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        name: "ServiceFlow AI",
        status: "running",
        version: "0.14.0",
      });
    }

    if (
      request.method === "POST" &&
      url.pathname === "/admin/set-webhook"
    ) {
      if (
        !env.WEBHOOK_SECRET ||
        request.headers.get("Authorization") !==
          `Bearer ${env.WEBHOOK_SECRET}`
      ) {
        return new Response("Forbidden", { status: 403 });
      }

      if (!env.TELEGRAM_BOT_TOKEN) {
        return new Response("Missing TELEGRAM_BOT_TOKEN", {
          status: 500,
        });
      }

      try {
        const telegramApi =
          `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
        const webhookUrl = `${url.origin}/telegram`;
        await setTelegramWebhook(
          telegramApi,
          webhookUrl,
          env.WEBHOOK_SECRET
        );

        return Response.json({ ok: true, webhook: webhookUrl });
      } catch (error) {
        console.error("Webhook setup failed:", error);
        return new Response("Webhook setup failed", { status: 502 });
      }
    }

    if (
      request.method !== "POST" ||
      url.pathname !== "/telegram"
    ) {
      return new Response("Not found", { status: 404 });
    }

    if (!env.DB) {
      return new Response("Missing DB binding", {
        status: 500,
      });
    }

    if (!env.TELEGRAM_BOT_TOKEN) {
      return new Response("Missing TELEGRAM_BOT_TOKEN", {
        status: 500,
      });
    }

    if (
      env.WEBHOOK_SECRET &&
      request.headers.get(
        "X-Telegram-Bot-Api-Secret-Token"
      ) !== env.WEBHOOK_SECRET
    ) {
      return new Response("Forbidden", { status: 403 });
    }

    const update = await request.json();
    const isNewUpdate = await markUpdateProcessed(
      env.DB,
      update.update_id
    );

    if (!isNewUpdate) {
      return new Response("ok");
    }

    try {
      await handleTelegramUpdate(update, env);
    } catch (error) {
      console.error("Telegram update failed:", error);
      return new Response("Temporary failure", {
        status: 500,
      });
    }

    return new Response("ok");
  },

  async scheduled(controller, env, context) {
    context.waitUntil(
      processAppointmentReminders(env).catch((error) => {
        console.error("Appointment reminders job failed:", error);
      })
    );
  },
};
