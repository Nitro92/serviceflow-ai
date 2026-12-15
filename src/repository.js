export async function markUpdateProcessed(db, updateId) {
  if (!Number.isInteger(updateId)) return true;

  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO processed_updates (update_id)
       VALUES (?)`
    )
    .bind(updateId)
    .run();

  return Number(result.meta?.changes || 0) > 0;
}

export async function listActiveServices(db) {
  const result = await db
    .prepare(
      `SELECT id, name, category, price_from, duration_minutes
       FROM services
       WHERE is_active = 1
       ORDER BY sort_order, id`
    )
    .all();

  return result.results || [];
}

export async function upsertCustomer(db, telegramUser) {
  const telegramUserId = String(telegramUser.id);
  const firstName = telegramUser.first_name || null;
  const lastName = telegramUser.last_name || null;
  const username = telegramUser.username || null;

  await db
    .prepare(
      `INSERT INTO customers (
         telegram_user_id,
         first_name,
         last_name,
         username
       )
       VALUES (?, ?, ?, ?)
       ON CONFLICT(telegram_user_id) DO UPDATE SET
         first_name = excluded.first_name,
         last_name = excluded.last_name,
         username = excluded.username,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(telegramUserId, firstName, lastName, username)
    .run();

  return db
    .prepare(
      `SELECT id, telegram_user_id, first_name, last_name, username, phone
       FROM customers
       WHERE telegram_user_id = ?`
    )
    .bind(telegramUserId)
    .first();
}

export async function createServiceRequest(
  db,
  { customerId, problemText }
) {
  const result = await db
    .prepare(
      `INSERT INTO service_requests (
         customer_id,
         problem_text,
         status
       )
       VALUES (?, ?, 'new')`
    )
    .bind(customerId, problemText)
    .run();

  return Number(result.meta?.last_row_id);
}
