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

export async function getActiveService(db, serviceId) {
  return db
    .prepare(
      `SELECT id, name, category, price_from, duration_minutes
       FROM services
       WHERE id = ? AND is_active = 1`
    )
    .bind(serviceId)
    .first();
}

function parseNullableJsonArray(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeServiceMaster(row) {
  if (!row) return null;
  return {
    ...row,
    workDays: parseNullableJsonArray(row.work_days_json),
    slotTimes: parseNullableJsonArray(row.slot_times_json),
  };
}

export async function listServiceMasters(db, activeOnly = false) {
  const result = await db
    .prepare(
      `SELECT id, name, telegram_user_id, is_active,
              work_days_json, slot_times_json
       FROM service_masters
       WHERE (? = 0 OR is_active = 1)
       ORDER BY is_active DESC, name, id`
    )
    .bind(activeOnly ? 1 : 0)
    .all();

  return (result.results || []).map(normalizeServiceMaster);
}

export async function getServiceMaster(db, masterId) {
  const row = await db
    .prepare(
      `SELECT id, name, telegram_user_id, is_active,
              work_days_json, slot_times_json
       FROM service_masters
       WHERE id = ?`
    )
    .bind(masterId)
    .first();
  return normalizeServiceMaster(row);
}

export async function listMasterServices(db, masterId) {
  const result = await db
    .prepare(
      `SELECT s.id, s.name, s.category, s.duration_minutes,
              CASE WHEN ms.master_id IS NULL THEN 0 ELSE 1 END AS selected
       FROM services s
       LEFT JOIN master_services ms
         ON ms.service_id = s.id AND ms.master_id = ?
       WHERE s.is_active = 1
       ORDER BY s.sort_order, s.id`
    )
    .bind(masterId)
    .all();

  return result.results || [];
}

export async function listEligibleServiceMasters(db, serviceId = null) {
  const result = await db
    .prepare(
      `SELECT m.id, m.name, m.telegram_user_id, m.is_active,
              m.work_days_json, m.slot_times_json
       FROM service_masters m
       WHERE m.is_active = 1
         AND (
           ? IS NULL
           OR EXISTS (
             SELECT 1
             FROM master_services ms
             WHERE ms.master_id = m.id AND ms.service_id = ?
           )
         )
       ORDER BY m.name, m.id`
    )
    .bind(serviceId, serviceId)
    .all();

  return (result.results || []).map(normalizeServiceMaster);
}

export async function isMasterEligibleForService(db, masterId, serviceId = null) {
  const row = await db
    .prepare(
      `SELECT m.id
       FROM service_masters m
       WHERE m.id = ?
         AND m.is_active = 1
         AND (
           ? IS NULL
           OR EXISTS (
             SELECT 1
             FROM master_services ms
             WHERE ms.master_id = m.id AND ms.service_id = ?
           )
         )
       LIMIT 1`
    )
    .bind(masterId, serviceId, serviceId)
    .first();

  return Boolean(row);
}

export async function setMasterService(
  db,
  masterId,
  serviceId,
  selected
) {
  const valid = await db
    .prepare(
      `SELECT 1
       FROM service_masters m
       JOIN services s ON s.id = ? AND s.is_active = 1
       WHERE m.id = ?`
    )
    .bind(serviceId, masterId)
    .first();
  if (!valid) return null;

  if (selected) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO master_services (master_id, service_id)
         VALUES (?, ?)`
      )
      .bind(masterId, serviceId)
      .run();
  } else {
    await db
      .prepare(
        `DELETE FROM master_services
         WHERE master_id = ? AND service_id = ?`
      )
      .bind(masterId, serviceId)
      .run();
  }

  return { masterId, serviceId, selected: Boolean(selected) };
}

export async function listMasterActiveRequestsForService(
  db,
  masterId,
  serviceId
) {
  const result = await db
    .prepare(
      `SELECT id, scheduled_at
       FROM service_requests
       WHERE assigned_master_id = ?
         AND service_id = ?
         AND status IN ('accepted', 'in_progress')
       ORDER BY scheduled_at, id`
    )
    .bind(masterId, serviceId)
    .all();

  return result.results || [];
}

export async function createServiceMaster(db, name) {
  const normalizedName = String(name || "").replace(/\s+/g, " ").trim();
  const result = await db
    .prepare(
      `INSERT INTO service_masters (name)
       VALUES (?)`
    )
    .bind(normalizedName)
    .run();

  const masterId = Number(result.meta?.last_row_id);
  await db
    .prepare(
      `INSERT OR IGNORE INTO master_services (master_id, service_id)
       SELECT ?, id FROM services WHERE is_active = 1`
    )
    .bind(masterId)
    .run();

  return db
    .prepare(
      `SELECT id, name, telegram_user_id, is_active,
              work_days_json, slot_times_json
       FROM service_masters WHERE id = ?`
    )
    .bind(masterId)
    .first()
    .then(normalizeServiceMaster);
}

export async function toggleServiceMaster(db, masterId) {
  const result = await db
    .prepare(
      `UPDATE service_masters
       SET is_active = CASE is_active WHEN 1 THEN 0 ELSE 1 END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
    .bind(masterId)
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;
  return db
    .prepare(
      `SELECT id, name, telegram_user_id, is_active,
              work_days_json, slot_times_json
       FROM service_masters WHERE id = ?`
    )
    .bind(masterId)
    .first()
    .then(normalizeServiceMaster);
}

export async function updateServiceMasterSchedule(
  db,
  masterId,
  { workDays = null, slotTimes = null }
) {
  const result = await db
    .prepare(
      `UPDATE service_masters
       SET work_days_json = ?,
           slot_times_json = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
    .bind(
      Array.isArray(workDays) ? JSON.stringify(workDays) : null,
      Array.isArray(slotTimes) ? JSON.stringify(slotTimes) : null,
      masterId
    )
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;
  return getServiceMaster(db, masterId);
}

export async function updateServiceMasterTelegramId(
  db,
  masterId,
  telegramUserId
) {
  const normalizedId = telegramUserId == null
    ? null
    : String(telegramUserId);
  const result = await db
    .prepare(
      `UPDATE service_masters
       SET telegram_user_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND (
           ? IS NULL
           OR NOT EXISTS (
             SELECT 1 FROM service_masters occupied
             WHERE occupied.telegram_user_id = ?
               AND occupied.id <> ?
           )
         )`
    )
    .bind(normalizedId, masterId, normalizedId, normalizedId, masterId)
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;
  return getServiceMaster(db, masterId);
}

export async function listMasterAbsences(db, masterId, fromDate = null) {
  const result = await db
    .prepare(
      `SELECT id, master_id, absence_type, start_date, end_date, created_at
       FROM master_absences
       WHERE master_id = ?
         AND (? IS NULL OR end_date >= ?)
       ORDER BY start_date, end_date, id`
    )
    .bind(masterId, fromDate, fromDate)
    .all();

  return result.results || [];
}

export async function createMasterAbsence(
  db,
  masterId,
  absenceType,
  startDate,
  endDate
) {
  const result = await db
    .prepare(
      `INSERT INTO master_absences (
         master_id, absence_type, start_date, end_date
       )
       SELECT ?, ?, ?, ?
       WHERE EXISTS (
         SELECT 1 FROM service_masters WHERE id = ?
       )
         AND NOT EXISTS (
           SELECT 1
           FROM master_absences
           WHERE master_id = ?
             AND start_date <= ?
             AND end_date >= ?
         )`
    )
    .bind(
      masterId,
      absenceType,
      startDate,
      endDate,
      masterId,
      masterId,
      endDate,
      startDate
    )
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;
  return db
    .prepare(
      `SELECT id, master_id, absence_type, start_date, end_date, created_at
       FROM master_absences
       WHERE id = ?`
    )
    .bind(Number(result.meta?.last_row_id))
    .first();
}

export async function deleteMasterAbsence(db, masterId, absenceId) {
  const result = await db
    .prepare(
      `DELETE FROM master_absences
       WHERE id = ? AND master_id = ?`
    )
    .bind(absenceId, masterId)
    .run();

  return Number(result.meta?.changes || 0) > 0;
}

export async function isMasterAbsentOnDate(db, masterId, localDate) {
  const row = await db
    .prepare(
      `SELECT id
       FROM master_absences
       WHERE master_id = ?
         AND start_date <= ?
         AND end_date >= ?
       LIMIT 1`
    )
    .bind(masterId, localDate, localDate)
    .first();

  return Boolean(row);
}

export async function listMasterAppointmentsInRange(
  db,
  masterId,
  startDate,
  endDate
) {
  const result = await db
    .prepare(
      `SELECT id, scheduled_at
       FROM service_requests
       WHERE assigned_master_id = ?
         AND status IN ('accepted', 'in_progress')
         AND scheduled_at IS NOT NULL
         AND date(scheduled_at, '+3 hours') BETWEEN ? AND ?
       ORDER BY scheduled_at, id`
    )
    .bind(masterId, startDate, endDate)
    .all();

  return result.results || [];
}

export async function assignRequestMaster(db, requestId, masterId) {
  const result = await db
    .prepare(
      `UPDATE service_requests
       SET assigned_master_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status IN ('accepted', 'in_progress')
         AND EXISTS (
           SELECT 1 FROM service_masters m
           WHERE m.id = ? AND m.is_active = 1
         )
         AND (
           service_id IS NULL
           OR EXISTS (
             SELECT 1
             FROM master_services ms
             WHERE ms.master_id = ?
               AND ms.service_id = service_requests.service_id
           )
         )
         AND (
           scheduled_at IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM service_requests occupied
             WHERE occupied.id <> service_requests.id
               AND occupied.status IN ('accepted', 'in_progress')
               AND occupied.assigned_master_id = ?
               AND occupied.scheduled_at < service_requests.scheduled_end_at
               AND COALESCE(
                 occupied.scheduled_end_at,
                 strftime('%Y-%m-%dT%H:%M:%fZ', occupied.scheduled_at, '+60 minutes')
               ) > service_requests.scheduled_at
           )
         )
         AND (
           scheduled_at IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM master_absences absence
             WHERE absence.master_id = ?
               AND date(service_requests.scheduled_at, '+3 hours')
                   BETWEEN absence.start_date AND absence.end_date
           )
         )`
    )
    .bind(masterId, requestId, masterId, masterId, masterId, masterId)
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;
  return db
    .prepare(
      `SELECT r.id, r.assigned_master_id, r.problem_text, r.scheduled_at,
              m.name AS master_name,
              m.telegram_user_id AS master_telegram_user_id,
              s.name AS service_name,
              c.first_name AS customer_name
       FROM service_requests r
       JOIN service_masters m ON m.id = r.assigned_master_id
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function listCustomerRequests(
  db,
  telegramUserId,
  limit = 10
) {
  const result = await db
    .prepare(
      `SELECT r.id, r.problem_text, r.status, r.scheduled_at, r.created_at,
              s.name AS service_name, s.duration_minutes
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       WHERE c.telegram_user_id = ?
       ORDER BY r.id DESC
       LIMIT ?`
    )
    .bind(String(telegramUserId), limit)
    .all();

  return result.results || [];
}

export async function listActiveRequests(db, limit = 20) {
  const result = await db
    .prepare(
      `SELECT
         r.id,
         r.problem_text,
         r.status,
         r.scheduled_at,
         r.created_at,
         s.name AS service_name,
         COALESCE(r.scheduled_duration_minutes, s.duration_minutes, 60)
           AS duration_minutes,
         r.service_post,
         r.assigned_master_id,
         m.name AS master_name,
         c.first_name,
         c.username,
         c.phone,
         c.telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.status IN ('new', 'accepted', 'in_progress')
       ORDER BY r.id DESC
       LIMIT ?`
    )
    .bind(limit)
    .all();

  return result.results || [];
}


const ADMIN_REQUEST_STATUS_FILTERS = Object.freeze({
  active: Object.freeze({
    all: Object.freeze(["new", "accepted", "in_progress"]),
    new: Object.freeze(["new"]),
    accepted: Object.freeze(["accepted"]),
    in_progress: Object.freeze(["in_progress"]),
  }),
  archive: Object.freeze({
    all: Object.freeze(["completed", "cancelled"]),
    completed: Object.freeze(["completed"]),
    cancelled: Object.freeze(["cancelled"]),
  }),
});

export async function listAdminRequestsPage(
  db,
  { scope = "active", status = "all", page = 1, pageSize = 5 } = {}
) {
  const scopeFilters = ADMIN_REQUEST_STATUS_FILTERS[scope]
    || ADMIN_REQUEST_STATUS_FILTERS.active;
  const statuses = scopeFilters[status] || scopeFilters.all;
  const normalizedPageSize = Math.min(10, Math.max(1, Number(pageSize) || 5));
  const placeholders = statuses.map(() => "?").join(", ");

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM service_requests
       WHERE status IN (${placeholders})`
    )
    .bind(...statuses)
    .first();

  const total = Number(countRow?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / normalizedPageSize));
  const normalizedPage = Math.min(
    totalPages,
    Math.max(1, Number(page) || 1)
  );
  const offset = (normalizedPage - 1) * normalizedPageSize;

  const result = await db
    .prepare(
      `SELECT
         r.id,
         r.problem_text,
         r.status,
         r.scheduled_at,
         r.created_at,
         s.name AS service_name,
         COALESCE(r.scheduled_duration_minutes, s.duration_minutes, 60)
           AS duration_minutes,
         r.service_post,
         r.assigned_master_id,
         m.name AS master_name,
         c.first_name,
         c.username,
         c.phone,
         c.telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.status IN (${placeholders})
       ORDER BY r.id DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...statuses, normalizedPageSize, offset)
    .all();

  return {
    requests: result.results || [],
    total,
    page: normalizedPage,
    pageSize: normalizedPageSize,
    totalPages,
  };
}

export async function getAdminRequest(db, requestId) {
  return db
    .prepare(
      `SELECT
         r.id,
         r.problem_text,
         r.status,
         r.scheduled_at,
         r.created_at,
         s.name AS service_name,
         COALESCE(r.scheduled_duration_minutes, s.duration_minutes, 60)
           AS duration_minutes,
         r.service_post,
         r.assigned_master_id,
         m.name AS master_name,
         c.first_name,
         c.username,
         c.phone,
         c.telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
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
  { customerId, problemText, serviceId = null }
) {
  const result = await db
    .prepare(
      `INSERT INTO service_requests (
         customer_id,
         service_id,
         problem_text,
         status
       )
       VALUES (?, ?, ?, 'new')`
    )
    .bind(customerId, serviceId, problemText)
    .run();

  return Number(result.meta?.last_row_id);
}

export async function getRequestSchedulingDetails(db, requestId) {
  return db
    .prepare(
      `SELECT r.id, r.service_id, r.assigned_master_id, r.scheduled_at,
              m.name AS master_name,
              m.telegram_user_id AS master_telegram_user_id,
              m.work_days_json AS master_work_days_json,
              m.slot_times_json AS master_slot_times_json,
              s.name AS service_name,
              COALESCE(s.duration_minutes, 60) AS duration_minutes
       FROM service_requests r
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function updateCustomerPhone(db, customerId, phone) {
  await db
    .prepare(
      `UPDATE customers
       SET phone = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
    .bind(phone, customerId)
    .run();
}

export async function updateServiceRequestStatus(
  db,
  requestId,
  nextStatus
) {
  const result = await db
    .prepare(
      `UPDATE service_requests
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND (
           (status = 'new' AND ? IN ('accepted', 'cancelled'))
           OR (status = 'accepted' AND ? IN ('in_progress', 'cancelled'))
           OR (status = 'in_progress' AND ? IN ('completed', 'cancelled'))
         )`
    )
    .bind(
      nextStatus,
      requestId,
      nextStatus,
      nextStatus,
      nextStatus
    )
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;

  return db
    .prepare(
      `SELECT
         r.id,
         r.status,
         r.problem_text,
         r.scheduled_at,
         s.name AS service_name,
         c.first_name AS customer_name,
         c.telegram_user_id AS customer_telegram_user_id,
         m.name AS master_name,
         m.telegram_user_id AS master_telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function scheduleServiceRequest(
  db,
  requestId,
  scheduledAt
) {
  const details = await db
    .prepare(
      `SELECT COALESCE(s.duration_minutes, 60) AS duration_minutes,
              r.assigned_master_id
       FROM service_requests r
       LEFT JOIN services s ON s.id = r.service_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
  const durationMinutes = Math.max(15, Number(details?.duration_minutes) || 60);
  const assignedMasterId = details?.assigned_master_id
    ? Number(details.assigned_master_id)
    : null;
  const scheduledEndAt = new Date(
    new Date(scheduledAt).getTime() + durationMinutes * 60_000
  ).toISOString();
  const result = await db
    .prepare(
      `WITH RECURSIVE posts(post) AS (
         SELECT 1
         UNION ALL
         SELECT post + 1 FROM posts
         WHERE post < COALESCE(
           (SELECT post_count FROM business_schedule WHERE id = 1),
           1
         )
       ),
       available AS (
         SELECT post
         FROM posts
         WHERE NOT EXISTS (
           SELECT 1
           FROM service_requests occupied
           WHERE occupied.status IN ('accepted', 'in_progress')
             AND occupied.id <> ?
             AND COALESCE(occupied.service_post, 1) = posts.post
             AND occupied.scheduled_at < ?
             AND COALESCE(
               occupied.scheduled_end_at,
               strftime('%Y-%m-%dT%H:%M:%fZ', occupied.scheduled_at, '+60 minutes')
             ) > ?
         )
         ORDER BY post
         LIMIT 1
       )
       UPDATE service_requests
       SET scheduled_at = ?,
           scheduled_end_at = ?,
           scheduled_duration_minutes = ?,
           service_post = (SELECT post FROM available),
           customer_confirmed_at = NULL,
           reminder_24h_sent_at = NULL,
           reminder_2h_sent_at = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status = 'accepted'
         AND (
           assigned_master_id IS NULL
           OR service_id IS NULL
           OR EXISTS (
             SELECT 1
             FROM master_services ms
             WHERE ms.master_id = service_requests.assigned_master_id
               AND ms.service_id = service_requests.service_id
           )
         )
         AND (
           ? IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM service_requests occupied_master
             WHERE occupied_master.id <> service_requests.id
               AND occupied_master.status IN ('accepted', 'in_progress')
               AND occupied_master.assigned_master_id = ?
               AND occupied_master.scheduled_at < ?
               AND COALESCE(
                 occupied_master.scheduled_end_at,
                 strftime('%Y-%m-%dT%H:%M:%fZ', occupied_master.scheduled_at, '+60 minutes')
               ) > ?
           )
         )
         AND (
           ? IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM master_absences absence
             WHERE absence.master_id = ?
               AND date(?, '+3 hours')
                   BETWEEN absence.start_date AND absence.end_date
           )
         )
         AND EXISTS (SELECT 1 FROM available)`
    )
    .bind(
      requestId,
      scheduledEndAt,
      scheduledAt,
      scheduledAt,
      scheduledEndAt,
      durationMinutes,
      requestId,
      assignedMasterId,
      assignedMasterId,
      scheduledEndAt,
      scheduledAt,
      assignedMasterId,
      assignedMasterId,
      scheduledAt
    )
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;

  return db
    .prepare(
      `SELECT
         r.id,
         r.status,
         r.scheduled_at,
         r.scheduled_end_at,
         r.scheduled_duration_minutes,
         r.service_post,
         r.assigned_master_id,
         m.name AS master_name,
         m.telegram_user_id AS master_telegram_user_id,
         s.name AS service_name,
         r.problem_text,
         c.first_name AS customer_name,
         c.telegram_user_id AS customer_telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function getCustomerScheduledRequest(
  db,
  requestId,
  telegramUserId
) {
  return db
    .prepare(
      `SELECT r.id, r.service_id, r.scheduled_at, r.scheduled_end_at,
              COALESCE(r.scheduled_duration_minutes, s.duration_minutes, 60)
                AS scheduled_duration_minutes,
              r.service_post, r.customer_confirmed_at,
              r.assigned_master_id, m.name AS master_name,
              m.telegram_user_id AS master_telegram_user_id,
              m.work_days_json AS master_work_days_json,
              m.slot_times_json AS master_slot_times_json,
              s.name AS service_name,
              r.problem_text,
              c.first_name AS customer_name
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?
         AND c.telegram_user_id = ?
         AND r.status = 'accepted'
         AND r.scheduled_at IS NOT NULL`
    )
    .bind(requestId, String(telegramUserId))
    .first();
}

export async function confirmCustomerAppointment(
  db,
  requestId,
  telegramUserId
) {
  const result = await db
    .prepare(
      `UPDATE service_requests
       SET customer_confirmed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status = 'accepted'
         AND scheduled_at IS NOT NULL
         AND customer_confirmed_at IS NULL
         AND EXISTS (
           SELECT 1
           FROM customers c
           WHERE c.id = service_requests.customer_id
             AND c.telegram_user_id = ?
         )`
    )
    .bind(requestId, String(telegramUserId))
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;

  return db
    .prepare(
      `SELECT r.id, r.scheduled_at, c.first_name
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function rescheduleCustomerAppointment(
  db,
  requestId,
  telegramUserId,
  scheduledAt,
  currentAppointmentMustBeAfter = "1970-01-01T00:00:00.000Z"
) {
  const current = await getCustomerScheduledRequest(
    db,
    requestId,
    telegramUserId
  );
  if (!current) return null;

  const durationMinutes = Math.max(
    15,
    Number(current.scheduled_duration_minutes) || 60
  );
  const scheduledEndAt = new Date(
    new Date(scheduledAt).getTime() + durationMinutes * 60_000
  ).toISOString();

  const result = await db
    .prepare(
      `WITH RECURSIVE posts(post) AS (
         SELECT 1
         UNION ALL
         SELECT post + 1 FROM posts
         WHERE post < COALESCE(
           (SELECT post_count FROM business_schedule WHERE id = 1),
           1
         )
       ),
       available AS (
         SELECT post
         FROM posts
         WHERE NOT EXISTS (
           SELECT 1
           FROM service_requests occupied
           WHERE occupied.status IN ('accepted', 'in_progress')
             AND occupied.id <> ?
             AND COALESCE(occupied.service_post, 1) = posts.post
             AND occupied.scheduled_at < ?
             AND COALESCE(
               occupied.scheduled_end_at,
               strftime('%Y-%m-%dT%H:%M:%fZ', occupied.scheduled_at, '+60 minutes')
             ) > ?
         )
         ORDER BY post
         LIMIT 1
       )
       UPDATE service_requests
       SET scheduled_at = ?,
           scheduled_end_at = ?,
           scheduled_duration_minutes = ?,
           service_post = (SELECT post FROM available),
           customer_confirmed_at = NULL,
           reminder_24h_sent_at = NULL,
           reminder_2h_sent_at = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status = 'accepted'
         AND scheduled_at > ?
         AND (
           assigned_master_id IS NULL
           OR service_id IS NULL
           OR EXISTS (
             SELECT 1
             FROM master_services ms
             WHERE ms.master_id = service_requests.assigned_master_id
               AND ms.service_id = service_requests.service_id
           )
         )
         AND (
           ? IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM service_requests occupied_master
             WHERE occupied_master.id <> service_requests.id
               AND occupied_master.status IN ('accepted', 'in_progress')
               AND occupied_master.assigned_master_id = ?
               AND occupied_master.scheduled_at < ?
               AND COALESCE(
                 occupied_master.scheduled_end_at,
                 strftime('%Y-%m-%dT%H:%M:%fZ', occupied_master.scheduled_at, '+60 minutes')
               ) > ?
           )
         )
         AND (
           ? IS NULL
           OR NOT EXISTS (
             SELECT 1
             FROM master_absences absence
             WHERE absence.master_id = ?
               AND date(?, '+3 hours')
                   BETWEEN absence.start_date AND absence.end_date
           )
         )
         AND EXISTS (
           SELECT 1
           FROM customers c
           WHERE c.id = service_requests.customer_id
             AND c.telegram_user_id = ?
         )
         AND EXISTS (SELECT 1 FROM available)`
    )
    .bind(
      requestId,
      scheduledEndAt,
      scheduledAt,
      scheduledAt,
      scheduledEndAt,
      durationMinutes,
      requestId,
      currentAppointmentMustBeAfter,
      current.assigned_master_id || null,
      current.assigned_master_id || null,
      scheduledEndAt,
      scheduledAt,
      current.assigned_master_id || null,
      current.assigned_master_id || null,
      scheduledAt,
      String(telegramUserId)
    )
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;

  return {
    id: requestId,
    previous_scheduled_at: current.scheduled_at,
    scheduled_at: scheduledAt,
    scheduled_end_at: scheduledEndAt,
    scheduled_duration_minutes: durationMinutes,
    assigned_master_id: current.assigned_master_id,
    master_name: current.master_name,
    master_telegram_user_id: current.master_telegram_user_id,
    service_name: current.service_name,
    problem_text: current.problem_text,
    customer_name: current.customer_name,
  };
}

export async function cancelCustomerAppointment(
  db,
  requestId,
  telegramUserId,
  reason,
  appointmentMustBeAfter = "1970-01-01T00:00:00.000Z"
) {
  const result = await db
    .prepare(
      `UPDATE service_requests
       SET status = 'cancelled',
           customer_cancelled_at = CURRENT_TIMESTAMP,
           customer_cancel_reason = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status = 'accepted'
         AND scheduled_at IS NOT NULL
         AND scheduled_at > ?
         AND EXISTS (
           SELECT 1
           FROM customers c
           WHERE c.id = service_requests.customer_id
             AND c.telegram_user_id = ?
         )`
    )
    .bind(reason, requestId, appointmentMustBeAfter, String(telegramUserId))
    .run();

  if (Number(result.meta?.changes || 0) === 0) return null;

  return db
    .prepare(
      `SELECT
         r.id,
         r.scheduled_at,
         r.customer_cancel_reason,
         r.problem_text,
         s.name AS service_name,
         c.first_name,
         m.name AS master_name,
         m.telegram_user_id AS master_telegram_user_id
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       LEFT JOIN services s ON s.id = r.service_id
       LEFT JOIN service_masters m ON m.id = r.assigned_master_id
       WHERE r.id = ?`
    )
    .bind(requestId)
    .first();
}

export async function listBookedAppointmentTimes(db, fromAt) {
  const result = await db
    .prepare(
      `SELECT scheduled_at
       FROM service_requests
       WHERE scheduled_at IS NOT NULL
         AND scheduled_at >= ?
         AND status IN ('accepted', 'in_progress')
       ORDER BY scheduled_at`
    )
    .bind(fromAt)
    .all();

  return (result.results || []).map((row) => row.scheduled_at);
}

export async function listBookedAppointments(db, fromAt) {
  const result = await db
    .prepare(
      `SELECT id, scheduled_at, scheduled_end_at,
              COALESCE(scheduled_duration_minutes, 60)
                AS scheduled_duration_minutes,
              COALESCE(service_post, 1) AS service_post,
              assigned_master_id
       FROM service_requests
       WHERE scheduled_at IS NOT NULL
         AND COALESCE(scheduled_end_at, scheduled_at) >= ?
         AND status IN ('accepted', 'in_progress')
       ORDER BY scheduled_at`
    )
    .bind(fromAt)
    .all();

  return result.results || [];
}

export async function listDueAppointmentReminders(db, now = new Date()) {
  const nowIso = now.toISOString();
  const twoHoursIso = new Date(now.getTime() + 2 * 60 * 60_000).toISOString();
  const twentyFourHoursIso = new Date(
    now.getTime() + 24 * 60 * 60_000
  ).toISOString();

  const result = await db
    .prepare(
      `SELECT
         r.id,
         r.scheduled_at,
         r.customer_confirmed_at,
         c.telegram_user_id AS customer_telegram_user_id,
         CASE
           WHEN r.scheduled_at <= ? AND r.reminder_2h_sent_at IS NULL
             THEN '2h'
           WHEN r.scheduled_at > ?
             AND r.scheduled_at <= ?
             AND r.reminder_24h_sent_at IS NULL
             THEN '24h'
         END AS reminder_type
       FROM service_requests r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.status = 'accepted'
         AND r.scheduled_at > ?
         AND (
           (r.scheduled_at <= ? AND r.reminder_2h_sent_at IS NULL)
           OR
           (r.scheduled_at > ?
             AND r.scheduled_at <= ?
             AND r.reminder_24h_sent_at IS NULL)
         )
       ORDER BY r.scheduled_at`
    )
    .bind(
      twoHoursIso,
      twoHoursIso,
      twentyFourHoursIso,
      nowIso,
      twoHoursIso,
      twoHoursIso,
      twentyFourHoursIso
    )
    .all();

  return (result.results || []).filter((row) => row.reminder_type);
}

function reminderColumn(reminderType) {
  if (reminderType === "24h") return "reminder_24h_sent_at";
  if (reminderType === "2h") return "reminder_2h_sent_at";
  throw new Error("Unknown appointment reminder type");
}

export async function claimAppointmentReminder(
  db,
  requestId,
  reminderType,
  claimedAt
) {
  const column = reminderColumn(reminderType);
  const result = await db
    .prepare(
      `UPDATE service_requests
       SET ${column} = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND status = 'accepted'
         AND ${column} IS NULL`
    )
    .bind(claimedAt, requestId)
    .run();

  return Number(result.meta?.changes || 0) === 1;
}

export async function releaseAppointmentReminder(
  db,
  requestId,
  reminderType,
  claimedAt
) {
  const column = reminderColumn(reminderType);
  await db
    .prepare(
      `UPDATE service_requests
       SET ${column} = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND ${column} = ?`
    )
    .bind(requestId, claimedAt)
    .run();
}

const DEFAULT_SCHEDULE = Object.freeze({
  workDays: [1, 2, 3, 4, 5, 6],
  slotTimes: ["10:00", "12:00", "14:00", "16:00"],
  horizonDays: 14,
  slotLimit: 12,
  changeNoticeHours: 2,
  postCount: 2,
});

function parseJsonArray(value, fallback) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) && parsed.length ? parsed : [...fallback];
  } catch {
    return [...fallback];
  }
}

export async function getBusinessSchedule(db) {
  const row = await db
    .prepare(
      `SELECT work_days_json, slot_times_json, horizon_days, slot_limit,
              change_notice_hours, post_count
       FROM business_schedule
       WHERE id = 1`
    )
    .first();

  if (!row) return { ...DEFAULT_SCHEDULE };

  return {
    workDays: parseJsonArray(
      row.work_days_json,
      DEFAULT_SCHEDULE.workDays
    ).map(Number),
    slotTimes: parseJsonArray(
      row.slot_times_json,
      DEFAULT_SCHEDULE.slotTimes
    ).map(String),
    horizonDays: Number(row.horizon_days) || DEFAULT_SCHEDULE.horizonDays,
    slotLimit: Number(row.slot_limit) || DEFAULT_SCHEDULE.slotLimit,
    changeNoticeHours: Number.isInteger(Number(row.change_notice_hours))
      ? Number(row.change_notice_hours)
      : DEFAULT_SCHEDULE.changeNoticeHours,
    postCount: Number.isInteger(Number(row.post_count))
      ? Number(row.post_count)
      : DEFAULT_SCHEDULE.postCount,
  };
}

export async function updateBusinessSchedule(
  db,
  { workDays, slotTimes, changeNoticeHours, postCount }
) {
  await db
    .prepare(
      `UPDATE business_schedule
       SET work_days_json = ?,
           slot_times_json = ?,
           change_notice_hours = ?,
           post_count = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`
    )
    .bind(
      JSON.stringify(workDays),
      JSON.stringify(slotTimes),
      changeNoticeHours,
      postCount
    )
    .run();

  return getBusinessSchedule(db);
}

export async function getConversationState(
  db,
  telegramUserId
) {
  const state = await db
    .prepare(
      `SELECT step, payload_json, expires_at
       FROM conversation_states
       WHERE telegram_user_id = ?
         AND expires_at > CURRENT_TIMESTAMP`
    )
    .bind(String(telegramUserId))
    .first();

  if (!state) return null;

  let payload = {};
  try {
    payload = JSON.parse(state.payload_json || "{}");
  } catch {
    payload = {};
  }

  return {
    step: state.step,
    payload,
    expiresAt: state.expires_at,
  };
}

export async function setConversationState(
  db,
  telegramUserId,
  step,
  payload = {},
  ttlMinutes = 30
) {
  const expiresModifier = `+${ttlMinutes} minutes`;

  await db
    .prepare(
      `INSERT INTO conversation_states (
         telegram_user_id,
         step,
         payload_json,
         expires_at,
         updated_at
       )
       VALUES (?, ?, ?, datetime('now', ?), CURRENT_TIMESTAMP)
       ON CONFLICT(telegram_user_id) DO UPDATE SET
         step = excluded.step,
         payload_json = excluded.payload_json,
         expires_at = excluded.expires_at,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(
      String(telegramUserId),
      step,
      JSON.stringify(payload),
      expiresModifier
    )
    .run();
}

export async function clearConversationState(
  db,
  telegramUserId
) {
  await db
    .prepare(
      `DELETE FROM conversation_states
       WHERE telegram_user_id = ?`
    )
    .bind(String(telegramUserId))
    .run();
}
