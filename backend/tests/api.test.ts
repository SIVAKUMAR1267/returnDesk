import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app';
import { pool, query } from '../src/db/pool';
import { runMigrations } from '../src/db/migrate';
import { seedDatabase } from '../src/db/seed';

const TEST_ORDER_PREFIX = 'ORD-TEST-API-';

async function cleanupTestRows(): Promise<void> {
  await query(
    `DELETE FROM request_notes
     WHERE request_id IN (
       SELECT id FROM return_requests WHERE order_number LIKE $1
     )`,
    [`${TEST_ORDER_PREFIX}%`]
  );
  await query(`DELETE FROM return_requests WHERE order_number LIKE $1`, [
    `${TEST_ORDER_PREFIX}%`,
  ]);
}

function makeOrderNumber(suffix: string): string {
  return `${TEST_ORDER_PREFIX}${suffix}`;
}

async function createSampleRequest(overrides: Record<string, unknown> = {}) {
  const payload = {
    customerName: 'Integration Test Customer',
    customerEmail: 'integration@example.com',
    customerPhone: '+1-555-0100',
    orderNumber: makeOrderNumber(Math.random().toString(36).slice(2, 8).toUpperCase()),
    itemName: 'Ergonomic Desk Stand',
    quantity: 1,
    reason: 'Damaged',
    ...overrides,
  };
  return request(app).post('/api/requests').send(payload);
}

before(async () => {
  await runMigrations();
  await seedDatabase({ reset: false });
  await cleanupTestRows();
});

after(async () => {
  await cleanupTestRows();
  await pool.end();
});

describe('Health & Error Handling', () => {
  test('GET /api/health returns 200 ok', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.ok(res.body.timestamp);
  });

  test('GET unknown endpoint returns 404 JSON error', async () => {
    const res = await request(app).get('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
  });

  test('GET /api/requests/:id rejects non-UUID id with 400', async () => {
    const res = await request(app).get('/api/requests/not-a-uuid');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_ID');
  });

  test('GET /api/requests/:id returns 404 for missing UUID', async () => {
    const res = await request(app).get(
      '/api/requests/00000000-0000-0000-0000-000000000000'
    );
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'REQUEST_NOT_FOUND');
  });

  test('Malformed JSON returns 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/requests')
      .set('Content-Type', 'application/json')
      .send('{"customerName": ');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_JSON');
  });
});

describe('Create & Validation', () => {
  test('POST /api/requests creates an Open request with generated RET-XXXX reference', async () => {
    const orderNumber = makeOrderNumber('CREATE-01');
    const res = await createSampleRequest({
      orderNumber,
      customerPhone: '',
    });

    assert.equal(res.status, 201);
    assert.match(res.body.reference, /^RET-\d{4,}$/);
    assert.equal(res.body.status, 'Open');
    assert.equal(res.body.resolution, null);
    assert.equal(res.body.refundAmount, null);
    assert.equal(res.body.customerPhone, null);
  });

  test('POST /api/requests rejects invalid fields with 400', async () => {
    const res = await request(app).post('/api/requests').send({
      customerName: '   ',
      customerEmail: 'not-an-email',
      orderNumber: '',
      itemName: 'Item',
      quantity: 0,
      reason: 'Unsupported Reason',
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});

describe('Rule 3 — One Live Request Per Order + Item', () => {
  test('Blocks duplicate live requests (case/whitespace insensitive) and allows after Rejected/Completed/Removed', async () => {
    const orderNumber = makeOrderNumber('DUP-01');
    const itemName = 'Ceramic Desk Lamp';

    const first = await createSampleRequest({ orderNumber, itemName });
    assert.equal(first.status, 201);
    const firstId = first.body.id;

    // Duplicate while Open -> 409
    const dupOpen = await createSampleRequest({
      orderNumber: `  ${orderNumber.toLowerCase()}  `,
      itemName: `  ${itemName.toUpperCase()} `,
    });
    assert.equal(dupOpen.status, 409);
    assert.equal(dupOpen.body.error.code, 'DUPLICATE_LIVE_REQUEST');

    // Different item on same order -> 201 allowed
    const diffItem = await createSampleRequest({
      orderNumber,
      itemName: 'Different Item Name',
    });
    assert.equal(diffItem.status, 201);

    // Move first to In Review -> duplicate still blocked
    const inReview = await request(app)
      .patch(`/api/requests/${firstId}/status`)
      .send({ status: 'In Review' });
    assert.equal(inReview.status, 200);

    const dupReview = await createSampleRequest({ orderNumber, itemName });
    assert.equal(dupReview.status, 409);

    // Move first to Approved -> duplicate still blocked
    const approved = await request(app)
      .patch(`/api/requests/${firstId}/status`)
      .send({ status: 'Approved', resolution: 'Replacement' });
    assert.equal(approved.status, 200);

    const dupApproved = await createSampleRequest({ orderNumber, itemName });
    assert.equal(dupApproved.status, 409);

    // Move first to Completed -> duplicate NOW allowed
    const completed = await request(app)
      .patch(`/api/requests/${firstId}/status`)
      .send({ status: 'Completed' });
    assert.equal(completed.status, 200);

    const afterCompleted = await createSampleRequest({ orderNumber, itemName });
    assert.equal(afterCompleted.status, 201);
    const secondId = afterCompleted.body.id;

    // Soft-remove second (Open) -> third allowed
    const removed = await request(app).delete(`/api/requests/${secondId}`);
    assert.equal(removed.status, 200);

    const afterRemoved = await createSampleRequest({ orderNumber, itemName });
    assert.equal(afterRemoved.status, 201);
    const thirdId = afterRemoved.body.id;

    // Reject third -> fourth allowed
    await request(app)
      .patch(`/api/requests/${thirdId}/status`)
      .send({ status: 'In Review' });
    const rejected = await request(app)
      .patch(`/api/requests/${thirdId}/status`)
      .send({ status: 'Rejected' });
    assert.equal(rejected.status, 200);

    const afterRejected = await createSampleRequest({ orderNumber, itemName });
    assert.equal(afterRejected.status, 201);
  });
});

describe('Rules 1 & 2 — Status Lifecycle & Resolution Invariants', () => {
  test('Rejects illegal transitions and enforces resolution rules on approval and completion', async () => {
    const orderNumber = makeOrderNumber('LIFE-01');
    const created = await createSampleRequest({ orderNumber });
    assert.equal(created.status, 201);
    const id = created.body.id;

    // Illegal skips from Open
    for (const badTarget of [
      { status: 'Approved', resolution: 'Replacement' },
      { status: 'Rejected' },
      { status: 'Completed' },
    ]) {
      const res = await request(app)
        .patch(`/api/requests/${id}/status`)
        .send(badTarget);
      assert.equal(res.status, 422);
      assert.equal(res.body.error.code, 'INVALID_TRANSITION');
    }

    // Valid: Open -> In Review
    const inReview = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'In Review' });
    assert.equal(inReview.status, 200);
    assert.equal(inReview.body.status, 'In Review');
    assert.equal(inReview.body.resolution, null);
    assert.equal(inReview.body.refundAmount, null);

    // Illegal backtrack In Review -> Open & illegal skip In Review -> Completed
    const backToOpen = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Open' });
    assert.equal(backToOpen.status, 422);

    const skipToComplete = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Completed' });
    assert.equal(skipToComplete.status, 422);

    // Rule 2 failures on Approval
    const noResolution = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved' });
    assert.equal(noResolution.status, 400);

    const refundNoAmount = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Refund' });
    assert.equal(refundNoAmount.status, 400);

    const refundZeroAmount = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Refund', refundAmount: 0 });
    assert.equal(refundZeroAmount.status, 400);

    const replacementWithAmount = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Replacement', refundAmount: 25 });
    assert.equal(replacementWithAmount.status, 400);

    const storeCreditWithAmount = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Store Credit', refundAmount: 25 });
    assert.equal(storeCreditWithAmount.status, 400);

    // Non-Approved transitions must not accept resolution/refundAmount
    const rejectedWithResolution = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Rejected', resolution: 'Refund', refundAmount: 10 });
    assert.equal(rejectedWithResolution.status, 400);

    // Valid approval with Refund + positive amount
    const approved = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Refund', refundAmount: 49.99 });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, 'Approved');
    assert.equal(approved.body.resolution, 'Refund');
    assert.equal(approved.body.refundAmount, 49.99);
    assert.ok(approved.body.decidedAt);

    // Cannot reject or revert an Approved request
    const approveToReject = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Rejected' });
    assert.equal(approveToReject.status, 422);

    // Valid: Approved -> Completed MUST preserve resolution, refundAmount, decidedAt
    const completed = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Completed' });
    assert.equal(completed.status, 200);
    assert.equal(completed.body.status, 'Completed');
    assert.equal(completed.body.resolution, 'Refund');
    assert.equal(completed.body.refundAmount, 49.99);
    assert.ok(completed.body.decidedAt);
    assert.ok(completed.body.completedAt);

    // Completed is terminal
    const afterComplete = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'In Review' });
    assert.equal(afterComplete.status, 422);
  });

  test('Rejected is terminal', async () => {
    const created = await createSampleRequest({
      orderNumber: makeOrderNumber('REJ-01'),
    });
    const id = created.body.id;

    await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'In Review' });

    const rejected = await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Rejected' });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.status, 'Rejected');
    assert.equal(rejected.body.resolution, null);
    assert.ok(rejected.body.decidedAt);

    for (const target of ['Open', 'In Review', 'Approved', 'Completed']) {
      const res = await request(app)
        .patch(`/api/requests/${id}/status`)
        .send({
          status: target,
          ...(target === 'Approved' ? { resolution: 'Replacement' } : {}),
        });
      assert.equal(res.status, 422);
    }
  });
});

describe('Rule 4 — Details Locked After Decision & Notes Always Allowed', () => {
  test('Details editable in Open/In Review, locked in Approved/Rejected/Completed, notes allowed in all active statuses', async () => {
    const created = await createSampleRequest({
      orderNumber: makeOrderNumber('LOCK-01'),
    });
    const id = created.body.id;

    // Editable in Open
    const editOpen = await request(app)
      .patch(`/api/requests/${id}`)
      .send({ customerName: 'Edited In Open', customerPhone: '' });
    assert.equal(editOpen.status, 200);
    assert.equal(editOpen.body.customerName, 'Edited In Open');
    assert.equal(editOpen.body.customerPhone, null);

    // Move to In Review -> still editable
    await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'In Review' });

    const editReview = await request(app)
      .patch(`/api/requests/${id}`)
      .send({ quantity: 3, reason: 'Wrong Item' });
    assert.equal(editReview.status, 200);
    assert.equal(editReview.body.quantity, 3);
    assert.equal(editReview.body.reason, 'Wrong Item');

    // Note in In Review
    const note1 = await request(app)
      .post(`/api/requests/${id}/notes`)
      .send({ authorName: 'Desk Agent', body: 'Reviewed photo evidence.' });
    assert.equal(note1.status, 201);

    // Approve -> locked
    await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Approved', resolution: 'Store Credit' });

    const editApproved = await request(app)
      .patch(`/api/requests/${id}`)
      .send({ customerName: 'Should Fail' });
    assert.equal(editApproved.status, 422);
    assert.equal(editApproved.body.error.code, 'REQUEST_LOCKED');

    // Note still allowed in Approved
    const note2 = await request(app)
      .post(`/api/requests/${id}/notes`)
      .send({ authorName: 'Desk Agent', body: 'Issued store credit voucher.' });
    assert.equal(note2.status, 201);

    // Complete -> still locked, notes still allowed
    await request(app)
      .patch(`/api/requests/${id}/status`)
      .send({ status: 'Completed' });

    const editCompleted = await request(app)
      .patch(`/api/requests/${id}`)
      .send({ quantity: 99 });
    assert.equal(editCompleted.status, 422);
    assert.equal(editCompleted.body.error.code, 'REQUEST_LOCKED');

    const note3 = await request(app)
      .post(`/api/requests/${id}/notes`)
      .send({ authorName: 'Desk Agent', body: 'Closed after confirmation.' });
    assert.equal(note3.status, 201);

    // Detail endpoint returns all 3 notes in chronological order
    const detail = await request(app).get(`/api/requests/${id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.notes.length, 3);
    assert.equal(detail.body.notes[0].body, 'Reviewed photo evidence.');
    assert.equal(detail.body.notes[2].body, 'Closed after confirmation.');
  });

  test('Editing order/item cannot collide with another live request', async () => {
    const orderA = makeOrderNumber('EDIT-DUP-A');
    const orderB = makeOrderNumber('EDIT-DUP-B');
    const item = 'Shared Item Name';

    await createSampleRequest({ orderNumber: orderA, itemName: item });
    const reqB = await createSampleRequest({ orderNumber: orderB, itemName: item });

    const collision = await request(app)
      .patch(`/api/requests/${reqB.body.id}`)
      .send({ orderNumber: orderA });
    assert.equal(collision.status, 409);
    assert.equal(collision.body.error.code, 'DUPLICATE_LIVE_REQUEST');
  });
});

describe('Rule 5 — Soft Removal', () => {
  test('Allows soft-removing Open and Rejected requests while blocking In Review, Approved, and Completed', async () => {
    // Open -> removable
    const openReq = await createSampleRequest({
      orderNumber: makeOrderNumber('DEL-OPEN'),
    });
    const openId = openReq.body.id;

    const delOpen = await request(app).delete(`/api/requests/${openId}`);
    assert.equal(delOpen.status, 200);

    // Soft-removed row still exists in PostgreSQL with removed_at set
    const dbCheck = await query<{ removed_at: Date | null }>(
      'SELECT removed_at FROM return_requests WHERE id = $1',
      [openId]
    );
    assert.equal(dbCheck.rowCount, 1);
    assert.ok(dbCheck.rows[0].removed_at);

    // Hidden from GET detail and notes
    const afterDelGet = await request(app).get(`/api/requests/${openId}`);
    assert.equal(afterDelGet.status, 404);

    const afterDelNote = await request(app)
      .post(`/api/requests/${openId}/notes`)
      .send({ authorName: 'Agent', body: 'Should fail' });
    assert.equal(afterDelNote.status, 404);

    // In Review -> blocked; Rejected -> allowed
    const flowReq = await createSampleRequest({
      orderNumber: makeOrderNumber('DEL-REJ'),
    });
    const flowId = flowReq.body.id;

    await request(app)
      .patch(`/api/requests/${flowId}/status`)
      .send({ status: 'In Review' });

    const delReview = await request(app).delete(`/api/requests/${flowId}`);
    assert.equal(delReview.status, 422);
    assert.equal(delReview.body.error.code, 'CANNOT_REMOVE');

    await request(app)
      .patch(`/api/requests/${flowId}/status`)
      .send({ status: 'Rejected' });

    const delRejected = await request(app).delete(`/api/requests/${flowId}`);
    assert.equal(delRejected.status, 200);

    // Approved & Completed -> blocked
    const doneReq = await createSampleRequest({
      orderNumber: makeOrderNumber('DEL-DONE'),
    });
    const doneId = doneReq.body.id;
    await request(app)
      .patch(`/api/requests/${doneId}/status`)
      .send({ status: 'In Review' });
    await request(app)
      .patch(`/api/requests/${doneId}/status`)
      .send({ status: 'Approved', resolution: 'Replacement' });

    const delApproved = await request(app).delete(`/api/requests/${doneId}`);
    assert.equal(delApproved.status, 422);

    await request(app)
      .patch(`/api/requests/${doneId}/status`)
      .send({ status: 'Completed' });

    const delCompleted = await request(app).delete(`/api/requests/${doneId}`);
    assert.equal(delCompleted.status, 422);
  });
});

describe('Server-Side Search, Filter, Sort, Pagination & Dashboard', () => {
  test('GET /api/requests supports pagination, search, status/reason filters, empty filter params, and sorting', async () => {
    const page1 = await request(app).get('/api/requests?page=1&limit=10');
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.length, 10);
    assert.ok(page1.body.pagination.totalItems >= 30);
    assert.ok(page1.body.pagination.totalPages >= 3);

    // Search by seeded customer name, order number, and reference
    const byName = await request(app).get('/api/requests?search=Aarav');
    assert.equal(byName.status, 200);
    assert.ok(byName.body.data.some((r: { customerName: string }) => r.customerName.includes('Aarav')));

    const byOrder = await request(app).get('/api/requests?search=ORD-8841');
    assert.equal(byOrder.status, 200);
    assert.ok(byOrder.body.data.some((r: { orderNumber: string }) => r.orderNumber === 'ORD-8841'));

    const byRef = await request(app).get('/api/requests?search=RET-1001');
    assert.equal(byRef.status, 200);
    assert.equal(byRef.body.data.length, 1);

    // Filter by status & reason + empty strings
    const filtered = await request(app).get(
      '/api/requests?status=Open&reason=Damaged&sortBy=customerName&sortOrder=asc'
    );
    assert.equal(filtered.status, 200);
    assert.ok(filtered.body.data.length > 0);
    for (const item of filtered.body.data) {
      assert.equal(item.status, 'Open');
      assert.equal(item.reason, 'Damaged');
    }

    const emptyParams = await request(app).get(
      '/api/requests?status=&reason=&search=&sortBy=&sortOrder='
    );
    assert.equal(emptyParams.status, 200);
    assert.ok(emptyParams.body.data.length > 0);
  });

  test('GET /api/dashboard/stats returns accurate counts and reason breakdown', async () => {
    const res = await request(app).get('/api/dashboard/stats');
    assert.equal(res.status, 200);
    assert.ok(res.body.total >= 30);
    assert.equal(
      res.body.open +
        res.body.inReview +
        res.body.approved +
        res.body.rejected +
        res.body.completed,
      res.body.total
    );
    assert.equal(typeof res.body.byReason.Damaged, 'number');
    assert.ok(Array.isArray(res.body.recentRequests));
    assert.ok(res.body.recentRequests.length <= 5);
  });
});
