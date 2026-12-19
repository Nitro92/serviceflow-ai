import {
  appointmentActionMenu,
  formatAppointmentReminder,
} from "./domain.js";
import {
  claimAppointmentReminder,
  listDueAppointmentReminders,
  releaseAppointmentReminder,
} from "./repository.js";
import { sendTelegramMessage } from "./telegram.js";

const defaultRepository = {
  claimAppointmentReminder,
  listDueAppointmentReminders,
  releaseAppointmentReminder,
};

export async function processAppointmentReminders(
  env,
  dependencies = {}
) {
  if (!env.DB) throw new Error("Missing DB binding");
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error("Missing TELEGRAM_BOT_TOKEN");
  }

  const repository = dependencies.repository || defaultRepository;
  const send = dependencies.sendTelegramMessage || sendTelegramMessage;
  const now = dependencies.now ? dependencies.now() : new Date();
  const nowIso = now.toISOString();
  const telegramApi =
    dependencies.telegramApi ||
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
  const reminders = await repository.listDueAppointmentReminders(
    env.DB,
    now
  );

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const reminder of reminders) {
    const claimed = await repository.claimAppointmentReminder(
      env.DB,
      reminder.id,
      reminder.reminder_type,
      nowIso
    );

    if (!claimed) {
      skipped += 1;
      continue;
    }

    try {
      await send(
        telegramApi,
        reminder.customer_telegram_user_id,
        formatAppointmentReminder(
          reminder.id,
          reminder.scheduled_at,
          reminder.reminder_type
        ),
        {
          reply_markup: appointmentActionMenu(
            reminder.id,
            Boolean(reminder.customer_confirmed_at)
          ),
        }
      );
      sent += 1;
    } catch (error) {
      failed += 1;
      await repository.releaseAppointmentReminder(
        env.DB,
        reminder.id,
        reminder.reminder_type,
        nowIso
      );
      console.error(
        `Appointment reminder failed for request #${reminder.id}:`,
        error
      );
    }
  }

  return { due: reminders.length, sent, skipped, failed };
}
