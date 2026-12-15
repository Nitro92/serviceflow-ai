import { handleTelegramUpdate } from "./app.js";
import { markUpdateProcessed } from "./repository.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        name: "ServiceFlow AI",
        status: "running",
        version: "0.1.0",
      });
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
};
