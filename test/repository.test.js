import test from "node:test";
import assert from "node:assert/strict";

import {
  getAdminRequest,
  listAdminRequestsPage,
  updateServiceMasterTelegramId,
} from "../src/repository.js";

test("master Telegram ID can be connected or cleared", async () => {
  const calls = [];
  const db = {
    prepare(sql) {
      const call = { sql, values: [] };
      calls.push(call);
      return {
        bind(...values) {
          call.values = values;
          return this;
        },
        async run() {
          return { meta: { changes: 1 } };
        },
        async first() {
          return {
            id: 7,
            name: "Алексей",
            telegram_user_id: calls.at(-2)?.values[0] || null,
          };
        },
      };
    },
  };

  const connected = await updateServiceMasterTelegramId(db, 7, "7777777");
  assert.deepEqual(calls[0].values, ["7777777", 7, "7777777", "7777777", 7]);
  assert.equal(connected.telegram_user_id, "7777777");

  await updateServiceMasterTelegramId(db, 7, null);
  assert.deepEqual(calls[2].values, [null, 7, null, null, 7]);
});

test("admin can fetch one full request card", async () => {
  let call;
  const db = {
    prepare(sql) {
      call = { sql, values: [] };
      return {
        bind(...values) {
          call.values = values;
          return this;
        },
        async first() {
          return { id: 16, status: "cancelled" };
        },
      };
    },
  };

  const result = await getAdminRequest(db, 16);

  assert.deepEqual(call.values, [16]);
  assert.match(call.sql, /WHERE r\.id = \?/);
  assert.deepEqual(result, { id: 16, status: "cancelled" });
});

test("admin archive query filters statuses and applies pagination", async () => {
  const calls = [];
  const db = {
    prepare(sql) {
      const call = { sql, values: [] };
      calls.push(call);
      return {
        bind(...values) {
          call.values = values;
          return this;
        },
        async first() {
          return { total: 7 };
        },
        async all() {
          return {
            results: [{ id: 2, status: "cancelled" }],
          };
        },
      };
    },
  };

  const result = await listAdminRequestsPage(db, {
    scope: "archive",
    status: "all",
    page: 2,
    pageSize: 5,
  });

  assert.deepEqual(calls[0].values, ["completed", "cancelled"]);
  assert.deepEqual(calls[1].values, ["completed", "cancelled", 5, 5]);
  assert.match(calls[1].sql, /LIMIT \? OFFSET \?/);
  assert.deepEqual(result, {
    requests: [{ id: 2, status: "cancelled" }],
    total: 7,
    page: 2,
    pageSize: 5,
    totalPages: 2,
  });
});

test("admin request page clamps an outdated page number", async () => {
  const db = {
    prepare() {
      return {
        bind() {
          return this;
        },
        async first() {
          return { total: 1 };
        },
        async all() {
          return { results: [] };
        },
      };
    },
  };

  const result = await listAdminRequestsPage(db, {
    scope: "active",
    status: "new",
    page: 99,
  });

  assert.equal(result.page, 1);
  assert.equal(result.totalPages, 1);
});
