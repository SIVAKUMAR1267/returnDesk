import { pool } from './pool';
import { runMigrations } from './migrate';
import { ReturnReason, ReturnResolution, ReturnStatus } from '../domain/constants';

interface SeedNote {
  authorName: string;
  body: string;
  minutesAfterCreated: number;
}

interface SeedRequest {
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  orderNumber: string;
  itemName: string;
  quantity: number;
  reason: ReturnReason;
  status: ReturnStatus;
  resolution: ReturnResolution | null;
  refundAmount: number | null;
  hoursAgo: number;
  notes?: SeedNote[];
}

const SEED_REQUESTS: SeedRequest[] = [
  // --- OPEN (8) ---
  {
    customerName: 'Aarav Mehta',
    customerEmail: 'aarav.mehta@example.com',
    customerPhone: '+91-98201-44112',
    orderNumber: 'ORD-8841',
    itemName: 'Ergonomic Seat Cushion - Charcoal',
    quantity: 1,
    reason: 'Damaged',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 2,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Customer uploaded photos showing torn outer seam upon delivery.', minutesAfterCreated: 15 },
    ],
  },
  {
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@example.com',
    customerPhone: '+1-415-555-0192',
    orderNumber: 'ORD-8842',
    itemName: 'Travel Neck Pillow - Navy',
    quantity: 2,
    reason: 'Wrong Item',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 5,
  },
  {
    customerName: 'Liam OConnor',
    customerEmail: 'liam.oconnor@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8845',
    itemName: 'Compression Ankle Sleeve - Medium',
    quantity: 1,
    reason: 'Size Issue',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 9,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Customer requested exchange to Size Large if available.', minutesAfterCreated: 30 },
    ],
  },
  {
    customerName: 'Sofia Rodriguez',
    customerEmail: 'sofia.r@example.com',
    customerPhone: '+1-312-555-0148',
    orderNumber: 'ORD-8849',
    itemName: 'Gel Lumbar Support Pillow',
    quantity: 1,
    reason: 'Not As Described',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 14,
  },
  {
    customerName: 'Noah Patel',
    customerEmail: 'noah.patel@example.com',
    customerPhone: '+1-646-555-0175',
    orderNumber: 'ORD-8853',
    itemName: 'Canvas Laptop Sleeve 15-inch',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 18,
  },
  {
    customerName: 'Hannah Kim',
    customerEmail: 'hannah.kim@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8858',
    itemName: 'Orthopedic Insole Pair - Size 8',
    quantity: 2,
    reason: 'Size Issue',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 22,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Sent sizing chart link to verify fit before review.', minutesAfterCreated: 45 },
    ],
  },
  {
    customerName: 'Ethan Brooks',
    customerEmail: 'ethan.brooks@example.com',
    customerPhone: '+1-206-555-0119',
    orderNumber: 'ORD-8860',
    itemName: 'Standing Desk Anti-Fatigue Mat',
    quantity: 1,
    reason: 'Damaged',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 26,
  },
  {
    customerName: 'Diya Nair',
    customerEmail: 'diya.nair@example.com',
    customerPhone: '+91-98450-11223',
    orderNumber: 'ORD-8710',
    itemName: 'Ceramic Pour-Over Kettle',
    quantity: 1,
    reason: 'Damaged',
    status: 'Open',
    resolution: null,
    refundAmount: null,
    hoursAgo: 30,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Re-opened as a fresh request after earlier request was closed.', minutesAfterCreated: 10 },
    ],
  },

  // --- IN REVIEW (7) ---
  {
    customerName: 'Chloe Bennett',
    customerEmail: 'chloe.bennett@example.com',
    customerPhone: '+1-512-555-0133',
    orderNumber: 'ORD-8812',
    itemName: 'Weighted Sleep Mask - Slate',
    quantity: 1,
    reason: 'Not As Described',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 36,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Customer says strap is non-adjustable; checking product batch.', minutesAfterCreated: 25 },
      { authorName: 'Rohan (Desk)', body: 'Warehouse confirmed batch #B204 had updated strap spec.', minutesAfterCreated: 180 },
    ],
  },
  {
    customerName: 'Kabir Sharma',
    customerEmail: 'kabir.sharma@example.com',
    customerPhone: '+91-98111-77889',
    orderNumber: 'ORD-8815',
    itemName: 'Wireless Desk Lamp - Matte Black',
    quantity: 1,
    reason: 'Damaged',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 40,
    notes: [
      { authorName: 'Priya (Desk)', body: 'USB-C charging port arrived bent; awaiting QA confirmation.', minutesAfterCreated: 40 },
    ],
  },
  {
    customerName: 'Olivia Vance',
    customerEmail: 'olivia.vance@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8819',
    itemName: 'Merino Wool Lounge Socks - M',
    quantity: 3,
    reason: 'Wrong Item',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 44,
  },
  {
    customerName: 'Marcus Wright',
    customerEmail: 'marcus.wright@example.com',
    customerPhone: '+1-404-555-0164',
    orderNumber: 'ORD-8824',
    itemName: 'Adjustable Wrist Rest - Walnut',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 50,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Checking whether outer seal is still unopened for full refund.', minutesAfterCreated: 60 },
    ],
  },
  {
    customerName: 'Elena Popov',
    customerEmail: 'elena.popov@example.com',
    customerPhone: '+1-617-555-0188',
    orderNumber: 'ORD-8828',
    itemName: 'Posture Corrector Brace - Small',
    quantity: 1,
    reason: 'Size Issue',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 56,
  },
  {
    customerName: 'Lucas Fernandez',
    customerEmail: 'lucas.f@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8831',
    itemName: 'Foldable Laptop Riser - Silver',
    quantity: 1,
    reason: 'Damaged',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 62,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Hinge wobbles out of the box. Likely candidate for replacement.', minutesAfterCreated: 90 },
    ],
  },
  {
    customerName: 'Nadia Al-Mansoor',
    customerEmail: 'nadia.m@example.com',
    customerPhone: '+1-305-555-0199',
    orderNumber: 'ORD-8835',
    itemName: 'Insulated Tumbler 20oz - Sage',
    quantity: 2,
    reason: 'Not As Described',
    status: 'In Review',
    resolution: null,
    refundAmount: null,
    hoursAgo: 68,
  },

  // --- APPROVED (7) ---
  {
    customerName: 'Daniel Park',
    customerEmail: 'daniel.park@example.com',
    customerPhone: '+1-213-555-0122',
    orderNumber: 'ORD-8761',
    itemName: 'Ergonomic Footrest - Charcoal',
    quantity: 1,
    reason: 'Damaged',
    status: 'Approved',
    resolution: 'Replacement',
    refundAmount: null,
    hoursAgo: 76,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Carrier crushed box during transit.', minutesAfterCreated: 20 },
      { authorName: 'Priya (Desk)', body: 'Approved replacement unit; dispatch label queued.', minutesAfterCreated: 140 },
    ],
  },
  {
    customerName: 'Zoe Mercer',
    customerEmail: 'zoe.mercer@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8764',
    itemName: 'Memory Foam Back Cushion',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'Approved',
    resolution: 'Store Credit',
    refundAmount: null,
    hoursAgo: 84,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Customer opted for instant store credit instead of card refund.', minutesAfterCreated: 55 },
    ],
  },
  {
    customerName: 'Arjun Verma',
    customerEmail: 'arjun.verma@example.com',
    customerPhone: '+91-99001-23456',
    orderNumber: 'ORD-8770',
    itemName: 'Mechanical Keycap Set - Nordic',
    quantity: 1,
    reason: 'Wrong Item',
    status: 'Approved',
    resolution: 'Refund',
    refundAmount: 54.50,
    hoursAgo: 92,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Shipped ANSI layout instead of ISO. Approved full refund.', minutesAfterCreated: 75 },
    ],
  },
  {
    customerName: 'Grace Taylor',
    customerEmail: 'grace.taylor@example.com',
    customerPhone: '+1-720-555-0141',
    orderNumber: 'ORD-8775',
    itemName: 'Acupressure Mat & Pillow Set',
    quantity: 1,
    reason: 'Not As Described',
    status: 'Approved',
    resolution: 'Refund',
    refundAmount: 68.00,
    hoursAgo: 100,
  },
  {
    customerName: 'Samuel Boateng',
    customerEmail: 'samuel.b@example.com',
    customerPhone: '+1-404-555-0115',
    orderNumber: 'ORD-8782',
    itemName: 'Running Insoles Pro - Size 10',
    quantity: 2,
    reason: 'Size Issue',
    status: 'Approved',
    resolution: 'Replacement',
    refundAmount: null,
    hoursAgo: 110,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Approved replacement in Size 11.', minutesAfterCreated: 110 },
    ],
  },
  {
    customerName: 'Isabella Rossi',
    customerEmail: 'isabella.rossi@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8788',
    itemName: 'Bamboo Desk Organizer',
    quantity: 1,
    reason: 'Damaged',
    status: 'Approved',
    resolution: 'Refund',
    refundAmount: 39.95,
    hoursAgo: 120,
  },
  {
    customerName: 'Owen Gallagher',
    customerEmail: 'owen.g@example.com',
    customerPhone: '+1-617-555-0103',
    orderNumber: 'ORD-8793',
    itemName: 'Blue Light Blocking Glasses',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'Approved',
    resolution: 'Store Credit',
    refundAmount: null,
    hoursAgo: 130,
  },

  // --- REJECTED (6) ---
  {
    customerName: 'Victor Chen',
    customerEmail: 'victor.chen@example.com',
    customerPhone: '+1-415-555-0177',
    orderNumber: 'ORD-8701',
    itemName: 'Custom Engraved Pen Set',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 145,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Personalized items are final sale under store policy.', minutesAfterCreated: 35 },
      { authorName: 'Ananya (Desk)', body: 'Sent policy summary and 10% loyalty discount code to customer.', minutesAfterCreated: 95 },
    ],
  },
  {
    customerName: 'Diya Nair',
    customerEmail: 'diya.nair@example.com',
    customerPhone: '+91-98450-11223',
    orderNumber: 'ORD-8710',
    itemName: 'Ceramic Pour-Over Kettle',
    quantity: 1,
    reason: 'Damaged',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 155,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Initial claim rejected due to unreadable photo attachment.', minutesAfterCreated: 60 },
    ],
  },
  {
    customerName: 'Rachel Green',
    customerEmail: 'rachel.green@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8714',
    itemName: 'Linen Throw Blanket - Oatmeal',
    quantity: 1,
    reason: 'Not As Described',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 168,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Return window expired (delivered 78 days ago; 30-day limit).', minutesAfterCreated: 45 },
    ],
  },
  {
    customerName: 'Tariq Hassan',
    customerEmail: 'tariq.hassan@example.com',
    customerPhone: '+1-312-555-0181',
    orderNumber: 'ORD-8722',
    itemName: 'Wireless Mouse Pad - XL',
    quantity: 1,
    reason: 'Wrong Item',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 180,
  },
  {
    customerName: 'Megan Foster',
    customerEmail: 'megan.foster@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8729',
    itemName: 'Knee Support Strap - One Size',
    quantity: 2,
    reason: 'Size Issue',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 195,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Item returned heavily used without hygiene seal.', minutesAfterCreated: 120 },
    ],
  },
  {
    customerName: 'Karan Kapoor',
    customerEmail: 'karan.kapoor@example.com',
    customerPhone: '+91-98209-66554',
    orderNumber: 'ORD-8733',
    itemName: 'Desk Cable Management Tray',
    quantity: 1,
    reason: 'Changed Mind',
    status: 'Rejected',
    resolution: null,
    refundAmount: null,
    hoursAgo: 210,
  },

  // --- COMPLETED (6) ---
  {
    customerName: 'Elena Morales',
    customerEmail: 'elena.morales@example.com',
    customerPhone: '+1-512-555-0155',
    orderNumber: 'ORD-8650',
    itemName: 'Ergonomic Seat Cushion - Charcoal',
    quantity: 1,
    reason: 'Damaged',
    status: 'Completed',
    resolution: 'Refund',
    refundAmount: 79.99,
    hoursAgo: 230,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Zipper defective on arrival.', minutesAfterCreated: 20 },
      { authorName: 'Priya (Desk)', body: 'Approved full refund of $79.99.', minutesAfterCreated: 80 },
      { authorName: 'System', body: 'Refund settled to original Visa ending 4421.', minutesAfterCreated: 300 },
    ],
  },
  {
    customerName: 'Ben Carter',
    customerEmail: 'ben.carter@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8654',
    itemName: 'Travel Neck Pillow - Burgundy',
    quantity: 1,
    reason: 'Wrong Item',
    status: 'Completed',
    resolution: 'Replacement',
    refundAmount: null,
    hoursAgo: 250,
    notes: [
      { authorName: 'Rohan (Desk)', body: 'Replacement delivered and confirmed by customer.', minutesAfterCreated: 420 },
    ],
  },
  {
    customerName: 'Sana Siddiqui',
    customerEmail: 'sana.siddiqui@example.com',
    customerPhone: '+91-98765-43210',
    orderNumber: 'ORD-8661',
    itemName: 'Arch Support Sandals - Size 7',
    quantity: 1,
    reason: 'Size Issue',
    status: 'Completed',
    resolution: 'Store Credit',
    refundAmount: null,
    hoursAgo: 270,
    notes: [
      { authorName: 'Ananya (Desk)', body: 'Store credit voucher #SC-9041 issued and redeemed.', minutesAfterCreated: 240 },
    ],
  },
  {
    customerName: 'Julian Weber',
    customerEmail: 'julian.weber@example.com',
    customerPhone: '+1-206-555-0191',
    orderNumber: 'ORD-8672',
    itemName: 'Monitor Light Bar - Pro',
    quantity: 1,
    reason: 'Not As Described',
    status: 'Completed',
    resolution: 'Refund',
    refundAmount: 119.00,
    hoursAgo: 290,
  },
  {
    customerName: 'Clara Novak',
    customerEmail: 'clara.novak@example.com',
    customerPhone: null,
    orderNumber: 'ORD-8680',
    itemName: 'Neoprene Wrist Support Pair',
    quantity: 2,
    reason: 'Changed Mind',
    status: 'Completed',
    resolution: 'Store Credit',
    refundAmount: null,
    hoursAgo: 310,
  },
  {
    customerName: 'Devansh Joshi',
    customerEmail: 'devansh.joshi@example.com',
    customerPhone: '+91-97654-32109',
    orderNumber: 'ORD-8691',
    itemName: 'Ceramic Desk Mug Warmer',
    quantity: 1,
    reason: 'Damaged',
    status: 'Completed',
    resolution: 'Refund',
    refundAmount: 34.25,
    hoursAgo: 330,
    notes: [
      { authorName: 'Priya (Desk)', body: 'Heating element dead on arrival. Refund processed.', minutesAfterCreated: 150 },
    ],
  },
];

export async function seedDatabase(options: { reset?: boolean } = {}): Promise<void> {
  if (options.reset && process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run destructive --reset seed in production.');
  }

  await runMigrations();

  const client = await pool.connect();
  try {
    const countRes = await client.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM public.return_requests'
    );
    const existingCount = Number(countRes.rows[0].count);

    if (existingCount > 0 && !options.reset) {
      console.log(
        `Database already contains ${existingCount} return requests. Skipping seed (pass --reset to wipe and re-seed).`
      );
      return;
    }

    await client.query('BEGIN');
    try {
      if (options.reset && existingCount > 0) {
        await client.query('TRUNCATE TABLE public.request_notes, public.return_requests RESTART IDENTITY');
        await client.query('ALTER SEQUENCE public.return_request_ref_seq RESTART WITH 1001');
      }

      for (const item of SEED_REQUESTS) {
        const createdAt = new Date(Date.now() - item.hoursAgo * 60 * 60 * 1000);
        const decidedAt =
          item.status === 'Approved' || item.status === 'Rejected' || item.status === 'Completed'
            ? new Date(createdAt.getTime() + 2 * 60 * 60 * 1000)
            : null;
        const completedAt =
          item.status === 'Completed'
            ? new Date(createdAt.getTime() + 5 * 60 * 60 * 1000)
            : null;
        const updatedAt = completedAt ?? decidedAt ?? createdAt;

        const inserted = await client.query<{ id: string }>(
          `
          INSERT INTO public.return_requests (
            customer_name,
            customer_email,
            customer_phone,
            order_number,
            item_name,
            quantity,
            reason,
            status,
            resolution,
            refund_amount,
            created_at,
            updated_at,
            decided_at,
            completed_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING id
          `,
          [
            item.customerName,
            item.customerEmail,
            item.customerPhone,
            item.orderNumber,
            item.itemName,
            item.quantity,
            item.reason,
            item.status,
            item.resolution,
            item.refundAmount,
            createdAt,
            updatedAt,
            decidedAt,
            completedAt,
          ]
        );

        const requestId = inserted.rows[0].id;
        if (item.notes && item.notes.length > 0) {
          for (const note of item.notes) {
            const noteCreatedAt = new Date(
              createdAt.getTime() + note.minutesAfterCreated * 60 * 1000
            );
            await client.query(
              `
              INSERT INTO public.request_notes (request_id, author_name, body, created_at)
              VALUES ($1, $2, $3, $4)
              `,
              [requestId, note.authorName, note.body, noteCreatedAt]
            );
          }
        }
      }

      await client.query('COMMIT');
      console.log(`Seeded ${SEED_REQUESTS.length} return requests with notes.`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  } finally {
    client.release();
  }
}

if (require.main === module) {
  const reset = process.argv.includes('--reset');
  seedDatabase({ reset })
    .then(async () => {
      await pool.end();
    })
    .catch(async (err) => {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('Seed failed:', message);
      await pool.end();
      process.exit(1);
    });
}
