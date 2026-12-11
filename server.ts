import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express, { type NextFunction, type Request, type Response } from 'express';

const PORT = 3000;
const SERVICE_FEE_CENTS = 150;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'hawker_lane.db');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const CATEGORY_SEED = [
  { id: 'cat_noodles', name: 'Noodles & Bowls', sort_order: 1 },
  { id: 'cat_grill', name: 'Grill & Skewers', sort_order: 2 },
  { id: 'cat_breads', name: 'Breads & Buns', sort_order: 3 },
  { id: 'cat_drinks', name: 'Drinks & Sweets', sort_order: 4 },
];

const SCHEMA_3NF_DDL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
    name_lower TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL CHECK(expires_at > 0)
  );

  CREATE TABLE IF NOT EXISTS stalls (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    cuisine TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    booth_number TEXT NOT NULL UNIQUE,
    prep_minutes INTEGER NOT NULL CHECK(prep_minutes BETWEEN 1 AND 120),
    is_open INTEGER NOT NULL DEFAULT 1 CHECK(is_open IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order >= 0)
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    stall_id TEXT NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_cents INTEGER NOT NULL CHECK(price_cents >= 50),
    prep_minutes INTEGER NOT NULL CHECK(prep_minutes BETWEEN 1 AND 120),
    image_url TEXT NOT NULL,
    available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(stall_id, name)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    order_code TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    pickup_slot TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    fee_cents INTEGER NOT NULL DEFAULT 150 CHECK(fee_cents >= 0),
    status TEXT NOT NULL DEFAULT 'confirmed'
      CHECK(status IN ('confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 50),
    unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents >= 50),
    PRIMARY KEY (order_id, menu_item_id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    method TEXT NOT NULL CHECK(method IN ('card', 'wallet', 'cash_at_stall')),
    provider_label TEXT NOT NULL,
    last4 TEXT NOT NULL CHECK(length(last4) = 4),
    amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
    currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD')),
    status TEXT NOT NULL CHECK(status IN ('paid', 'pending_stall', 'refunded')),
    transaction_ref TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_menu_items_stall_id    ON menu_items(stall_id);
  CREATE INDEX IF NOT EXISTS idx_menu_items_category_id ON menu_items(category_id);
  CREATE INDEX IF NOT EXISTS idx_orders_user_id         ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_order_items_menu_item  ON order_items(menu_item_id);
  CREATE INDEX IF NOT EXISTS idx_payments_user_id       ON payments(user_id);

  DROP VIEW IF EXISTS v_order_summaries;
  CREATE VIEW v_order_summaries AS
  SELECT
    o.id,
    o.order_code,
    o.user_id,
    u.name AS customer_name,
    o.pickup_slot,
    o.notes,
    o.fee_cents,
    o.status,
    COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) AS subtotal_cents,
    COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) + o.fee_cents AS total_cents,
    pay.id AS payment_id,
    pay.method AS payment_method,
    pay.provider_label AS payment_label,
    pay.status AS payment_record_status,
    o.created_at,
    o.updated_at
  FROM orders o
  JOIN users u ON u.id = o.user_id
  LEFT JOIN order_items oi ON oi.order_id = o.id
  LEFT JOIN payments pay ON pay.order_id = o.id
  GROUP BY o.id, u.name, pay.id, pay.method, pay.provider_label, pay.status;

  DROP VIEW IF EXISTS v_admin_stall_revenue;
  CREATE VIEW v_admin_stall_revenue AS
  SELECT
    s.id AS stall_id,
    s.name AS stall_name,
    s.booth_number,
    s.is_open,
    COUNT(DISTINCT o.id) AS total_orders,
    COALESCE(SUM(oi.quantity), 0) AS units_sold,
    COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) AS gross_revenue_cents
  FROM stalls s
  LEFT JOIN menu_items m ON m.stall_id = s.id
  LEFT JOIN order_items oi ON oi.menu_item_id = m.id
  LEFT JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
  GROUP BY s.id, s.name, s.booth_number, s.is_open;

  CREATE TRIGGER IF NOT EXISTS trg_stalls_updated
    AFTER UPDATE ON stalls
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE stalls SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
  END;

  CREATE TRIGGER IF NOT EXISTS trg_menu_items_updated
    AFTER UPDATE ON menu_items
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE menu_items SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
  END;

  CREATE TRIGGER IF NOT EXISTS trg_orders_updated
    AFTER UPDATE ON orders
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE orders SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
  END;

  CREATE TRIGGER IF NOT EXISTS trg_payments_updated
    AFTER UPDATE ON payments
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE payments SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
  END;
`;

function initOrMigrateSchema3NF() {
  const legacyCheck = db
    .prepare("SELECT COUNT(*) AS cnt FROM pragma_table_info('orders') WHERE name = 'items_json'")
    .get() as { cnt: number };

  if (legacyCheck.cnt > 0) {
    const oldUsers = db.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
    const oldSessions = db.prepare('SELECT * FROM sessions').all() as Array<Record<string, unknown>>;
    const oldStalls = db.prepare('SELECT * FROM stalls').all() as Array<Record<string, unknown>>;
    const oldItems = db.prepare('SELECT * FROM menu_items').all() as Array<Record<string, unknown>>;
    const oldOrders = db.prepare('SELECT * FROM orders').all() as Array<Record<string, unknown>>;
    const oldPayments = db.prepare('SELECT * FROM payments').all() as Array<Record<string, unknown>>;

    const catMap = new Map<string, string>(CATEGORY_SEED.map((c) => [c.name, c.id]));

    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        DROP VIEW IF EXISTS v_order_summaries;
        DROP VIEW IF EXISTS v_admin_stall_revenue;
        DROP TABLE IF EXISTS payments;
        DROP TABLE IF EXISTS order_items;
        DROP TABLE IF EXISTS orders;
        DROP TABLE IF EXISTS menu_items;
        DROP TABLE IF EXISTS categories;
        DROP TABLE IF EXISTS stalls;
        DROP TABLE IF EXISTS sessions;
        DROP TABLE IF EXISTS users;
      `);
      db.exec(SCHEMA_3NF_DDL);

      const insUser = db.prepare(
        'INSERT INTO users (id, name, name_lower, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const u of oldUsers) {
        insUser.run(
          String(u.id),
          String(u.name),
          String(u.name_lower),
          String(u.password_hash),
          String(u.role),
          String(u.created_at),
        );
      }

      const validUserIds = new Set(oldUsers.map((u) => String(u.id)));
      const insSession = db.prepare(
        'INSERT INTO sessions (token_id, user_id, expires_at) VALUES (?, ?, ?)',
      );
      for (const s of oldSessions) {
        if (validUserIds.has(String(s.user_id))) {
          insSession.run(String(s.token_id), String(s.user_id), Number(s.expires_at));
        }
      }

      const insStall = db.prepare(
        'INSERT INTO stalls (id, name, cuisine, description, booth_number, prep_minutes, is_open, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const st of oldStalls) {
        insStall.run(
          String(st.id),
          String(st.name),
          String(st.cuisine),
          String(st.description ?? ''),
          String(st.booth_number),
          Math.max(1, Number(st.prep_minutes) || 10),
          Number(st.is_open) ? 1 : 0,
          String(st.created_at),
          String(st.updated_at),
        );
      }

      const insCat = db.prepare(
        'INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES (?, ?, ?)',
      );
      for (const c of CATEGORY_SEED) {
        insCat.run(c.id, c.name, c.sort_order);
      }

      const insItem = db.prepare(
        'INSERT INTO menu_items (id, stall_id, category_id, name, description, price_cents, prep_minutes, image_url, available, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      const validItemIds = new Set<string>();
      for (const it of oldItems) {
        const catName = String(it.category || 'Noodles & Bowls');
        let catId = catMap.get(catName);
        if (!catId) {
          catId = `cat_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
          insCat.run(catId, catName, 99);
          catMap.set(catName, catId);
        }
        insItem.run(
          String(it.id),
          String(it.stall_id),
          catId,
          String(it.name),
          String(it.description ?? ''),
          Math.max(50, Number(it.price_cents) || 50),
          Math.max(1, Number(it.prep_minutes) || 10),
          String(it.image_url),
          Number(it.available) ? 1 : 0,
          String(it.created_at),
          String(it.updated_at),
        );
        validItemIds.add(String(it.id));
      }

      const insOrder = db.prepare(
        'INSERT INTO orders (id, order_code, user_id, pickup_slot, notes, fee_cents, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      const insOrderItem = db.prepare(
        'INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)',
      );
      const validOrderIds = new Set<string>();
      for (const o of oldOrders) {
        if (!validUserIds.has(String(o.user_id))) continue;
        const oid = String(o.id);
        insOrder.run(
          oid,
          String(o.order_code),
          String(o.user_id),
          String(o.pickup_slot),
          String(o.notes ?? ''),
          Math.max(0, Number(o.fee_cents) || 0),
          String(o.status),
          String(o.created_at),
          String(o.updated_at),
        );
        validOrderIds.add(oid);

        let parsedItems: Array<{ itemId?: string; quantity?: number; unitPriceCents?: number }> = [];
        try {
          parsedItems = JSON.parse(String(o.items_json ?? '[]'));
        } catch {
          parsedItems = [];
        }
        const merged = new Map<string, { qty: number; price: number }>();
        for (const line of parsedItems) {
          if (!line.itemId || !validItemIds.has(line.itemId)) continue;
          const prev = merged.get(line.itemId);
          const qty = Math.max(1, Math.min(50, Math.floor(Number(line.quantity) || 1)));
          const price = Math.max(50, Math.floor(Number(line.unitPriceCents) || 50));
          merged.set(line.itemId, {
            qty: Math.min(50, (prev?.qty ?? 0) + qty),
            price,
          });
        }
        for (const [menuItemId, vals] of merged.entries()) {
          insOrderItem.run(oid, menuItemId, vals.qty, vals.price);
        }
      }

      const insPayment = db.prepare(
        'INSERT INTO payments (id, order_id, user_id, method, provider_label, last4, amount_cents, currency, status, transaction_ref, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const p of oldPayments) {
        if (!validOrderIds.has(String(p.order_id)) || !validUserIds.has(String(p.user_id))) continue;
        const cleanLast4 = String(p.last4 ?? '0000').replace(/\D/g, '').padStart(4, '0').slice(-4);
        insPayment.run(
          String(p.id),
          String(p.order_id),
          String(p.user_id),
          String(p.method),
          String(p.provider_label),
          cleanLast4,
          Math.max(1, Number(p.amount_cents) || 1),
          String(p.currency || 'USD'),
          String(p.status),
          String(p.transaction_ref),
          String(p.created_at),
          String(p.updated_at),
        );
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    db.exec(SCHEMA_3NF_DDL);
  }
}

initOrMigrateSchema3NF();

function seedInitialCatalogIfEmpty() {
  const now = new Date().toISOString();
  const starterStalls = [
    {
      id: 'stall_kuroda_noodle',
      name: 'Kuroda Noodle Bar',
      cuisine: 'Japanese Ramen & Gyoza',
      description:
        'Eighteen-hour simmered pork bone broth, house-milled alkaline noodles, and lacy skillet dumplings.',
      booth_number: 'Booth A1',
      prep_minutes: 12,
      is_open: 1,
    },
    {
      id: 'stall_saigon_hearth',
      name: 'Saigon Hearth',
      cuisine: 'Vietnamese & Charcoal Grill',
      description:
        'Wood-fired lemongrass skewers, crisp rice-flour baguettes, and pickled market roots.',
      booth_number: 'Booth B4',
      prep_minutes: 10,
      is_open: 1,
    },
    {
      id: 'stall_kyoto_creamery',
      name: 'Uji & Crumb',
      cuisine: 'Bakehouse & Tea Counter',
      description:
        'Single-origin Kyoto matcha pastries, blistered Basque tarts, and cold-pressed citrus tonics.',
      booth_number: 'Booth C2',
      prep_minutes: 6,
      is_open: 1,
    },
  ];

  const starterItems = [
    {
      id: 'item_tonkotsu_ramen',
      stall_id: 'stall_kuroda_noodle',
      stall_name: 'Kuroda Noodle Bar',
      name: 'Black Garlic Tonkotsu Ramen',
      category: 'Noodles & Bowls',
      description:
        'Rich 18-hour pork broth, torched chashu belly, marinated soft-boiled egg, scallions, and roasted black garlic oil.',
      price_cents: 1650,
      prep_minutes: 12,
      image_url: '/src/assets/images/dish_tonkotsu_ramen_1796823639454.jpg',
      available: 1,
    },
    {
      id: 'item_dan_dan_noodles',
      stall_id: 'stall_kuroda_noodle',
      stall_name: 'Kuroda Noodle Bar',
      name: 'Sesame Chili Dan Dan Noodles',
      category: 'Noodles & Bowls',
      description:
        'Hand-pulled wheat noodles tossed in toasted sesame tare, crispy spiced pork, baby bok choy, and roasted chili oil.',
      price_cents: 1500,
      prep_minutes: 11,
      image_url: '/src/assets/images/dish_dan_dan_noodles_1796825681685.jpg',
      available: 1,
    },
    {
      id: 'item_crispy_gyoza',
      stall_id: 'stall_kuroda_noodle',
      stall_name: 'Kuroda Noodle Bar',
      name: 'Lacy Skillet Pork Gyoza (6 pcs)',
      category: 'Noodles & Bowls',
      description:
        'Hand-pleated heritage pork and ginger dumplings seared with a crisp starch skirt and house chili crisp soy.',
      price_cents: 950,
      prep_minutes: 9,
      image_url: '/src/assets/images/dish_crispy_gyoza_1796823643097.jpg',
      available: 1,
    },
    {
      id: 'item_katsu_sando',
      stall_id: 'stall_kuroda_noodle',
      stall_name: 'Kuroda Noodle Bar',
      name: 'Crispy Pork Katsu Milk-Bread Sando',
      category: 'Breads & Buns',
      description:
        'Thick golden panko-crusted pork loin cutlet layered on toasted Japanese shokupan with shredded cabbage and house glaze.',
      price_cents: 1550,
      prep_minutes: 10,
      image_url: '/src/assets/images/dish_katsu_sando_1796825680911.jpg',
      available: 1,
    },
    {
      id: 'item_pork_banh_mi',
      stall_id: 'stall_saigon_hearth',
      stall_name: 'Saigon Hearth',
      name: 'Caramelized Pork Belly Banh Mi',
      category: 'Breads & Buns',
      description:
        'Crackling hearth-baked baguette layered with five-spice pork belly, pickled daikon, cucumber, cilantro, and pate.',
      price_cents: 1350,
      prep_minutes: 8,
      image_url: '/src/assets/images/dish_banh_mi_1796823640785.jpg',
      available: 1,
    },
    {
      id: 'item_charcoal_satay',
      stall_id: 'stall_saigon_hearth',
      stall_name: 'Saigon Hearth',
      name: 'Charcoal Chicken Satay Platter',
      category: 'Grill & Skewers',
      description:
        'Four binchotan-grilled marinated chicken skewers with roasted peanut glaze, cucumber relish, and steamed jasmine rice.',
      price_cents: 1500,
      prep_minutes: 14,
      image_url: '/src/assets/images/dish_charcoal_satay_1796823640432.jpg',
      available: 1,
    },
    {
      id: 'item_charcoal_squid',
      stall_id: 'stall_saigon_hearth',
      stall_name: 'Saigon Hearth',
      name: 'Binchotan Grilled Calamari Skewers',
      category: 'Grill & Skewers',
      description:
        'Smoky charcoal-seared squid skewers brushed with caramelized soy glaze, served with lime and chili-garlic dipping sauce.',
      price_cents: 1450,
      prep_minutes: 11,
      image_url: '/src/assets/images/dish_charcoal_squid_1796825681145.jpg',
      available: 1,
    },
    {
      id: 'item_thai_iced_tea',
      stall_id: 'stall_saigon_hearth',
      stall_name: 'Saigon Hearth',
      name: 'Spiced Thai Iced Tea & Cream',
      category: 'Drinks & Sweets',
      description:
        'Slow-brewed Ceylon black tea infused with star anise and cardamom, poured over crushed ice with cold sweet cream.',
      price_cents: 550,
      prep_minutes: 3,
      image_url: '/src/assets/images/drink_thai_iced_tea_1796825681475.jpg',
      available: 1,
    },
    {
      id: 'item_matcha_basque',
      stall_id: 'stall_kyoto_creamery',
      stall_name: 'Uji & Crumb',
      name: 'Uji Matcha Burnt Basque Slice',
      category: 'Drinks & Sweets',
      description:
        'Custardy caramelized cheesecake dusted generously with ceremonial stone-milled Uji green tea.',
      price_cents: 850,
      prep_minutes: 5,
      image_url: '/src/assets/images/dish_matcha_tiramisu_1796823643447.jpg',
      available: 1,
    },
    {
      id: 'item_iced_matcha',
      stall_id: 'stall_kyoto_creamery',
      stall_name: 'Uji & Crumb',
      name: 'Ceremonial Iced Uji Matcha Latte',
      category: 'Drinks & Sweets',
      description:
        'Hand-whisked first-harvest Uji green tea layered over chilled oat milk and crystal ice cubes.',
      price_cents: 650,
      prep_minutes: 4,
      image_url: '/src/assets/images/drink_iced_matcha_1796825680519.jpg',
      available: 1,
    },
    {
      id: 'item_yuzu_sparkler',
      stall_id: 'stall_kyoto_creamery',
      stall_name: 'Uji & Crumb',
      name: 'Cold-Pressed Yuzu & Shiso Fizz',
      category: 'Drinks & Sweets',
      description:
        'Bright Kochi yuzu juice, wildflower honey, bruised red shiso leaf, and crisp mineral sparkling water over clear ice.',
      price_cents: 600,
      prep_minutes: 4,
      image_url: '/src/assets/images/drink_yuzu_sparkler_1796825679739.jpg',
      available: 1,
    },
  ];

  const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO categories (id, name, sort_order)
    VALUES (?, ?, ?)
  `);
  const insertStall = db.prepare(`
    INSERT OR IGNORE INTO stalls (id, name, cuisine, description, booth_number, prep_minutes, is_open, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT OR IGNORE INTO menu_items (id, stall_id, category_id, name, description, price_cents, prep_minutes, image_url, available, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const categoryIdByName = new Map<string, string>(CATEGORY_SEED.map((c) => [c.name, c.id]));

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const c of CATEGORY_SEED) {
      insertCategory.run(c.id, c.name, c.sort_order);
    }
    for (const s of starterStalls) {
      insertStall.run(
        s.id,
        s.name,
        s.cuisine,
        s.description,
        s.booth_number,
        s.prep_minutes,
        s.is_open,
        now,
        now,
      );
    }
    for (const i of starterItems) {
      insertItem.run(
        i.id,
        i.stall_id,
        categoryIdByName.get(i.category) ?? 'cat_noodles',
        i.name,
        i.description,
        i.price_cents,
        i.prep_minutes,
        i.image_url,
        i.available,
        now,
        now,
      );
    }
    // Upgrade legacy SVG drink entry to real photograph if present
    db.prepare('UPDATE menu_items SET image_url = ? WHERE id = ? AND image_url = ?').run(
      '/src/assets/images/drink_yuzu_sparkler_1796825679739.jpg',
      'item_yuzu_sparkler',
      'svg:yuzu_sparkler',
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedInitialCatalogIfEmpty();

// --- Security & Password Helpers ---
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function verifyEnvPasscode(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function createSessionToken(userId: string, role: 'customer' | 'admin'): { token: string; tokenId: string } {
  const tokenId = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;

  db.prepare('INSERT INTO sessions (token_id, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenId,
    userId,
    expiresAt,
  );

  const payload = Buffer.from(
    JSON.stringify({ tid: tokenId, uid: userId, role, exp: expiresAt }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return { token: `${payload}.${sig}`, tokenId };
}

interface AuthUser {
  id: string;
  name: string;
  role: 'customer' | 'admin';
  tokenId: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

function verifyBearerToken(authHeader?: string): AuthUser | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  let parsed: { tid: string; uid: string; role: 'customer' | 'admin'; exp: number };
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!parsed.tid || !parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
    return null;
  }

  const sessionRow = db
    .prepare('SELECT token_id, user_id, expires_at FROM sessions WHERE token_id = ?')
    .get(parsed.tid) as { token_id: string; user_id: string; expires_at: number } | undefined;

  if (!sessionRow || sessionRow.user_id !== parsed.uid || Date.now() > sessionRow.expires_at) {
    return null;
  }

  const userRow = db
    .prepare('SELECT id, name, role FROM users WHERE id = ?')
    .get(parsed.uid) as { id: string; name: string; role: 'customer' | 'admin' } | undefined;

  if (!userRow) return null;

  return {
    id: userRow.id,
    name: userRow.name,
    role: userRow.role,
    tokenId: parsed.tid,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = verifyBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = verifyBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }
  req.authUser = user;
  next();
}

// --- Row Mappers ---
function mapStallRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    cuisine: row.cuisine,
    description: row.description,
    boothNumber: row.booth_number,
    prepMinutes: row.prep_minutes,
    isOpen: Boolean(row.is_open),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMenuItemRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    stallId: row.stall_id,
    stallName: row.stall_name,
    name: row.name,
    category: row.category,
    description: row.description,
    priceCents: row.price_cents,
    prepMinutes: row.prep_minutes,
    imageUrl: row.image_url,
    available: Boolean(row.available),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOrderPaymentStatus(recordStatus: unknown): 'paid' | 'pay_at_stall' | 'refunded' {
  if (recordStatus === 'paid') return 'paid';
  if (recordStatus === 'refunded') return 'refunded';
  return 'pay_at_stall';
}

function fetchHydratedOrders(whereClause: string, params: Array<string | number>, limit: number) {
  const summaries = db
    .prepare(`SELECT * FROM v_order_summaries ${whereClause} ORDER BY created_at DESC LIMIT ?`)
    .all(...params, limit) as Array<Record<string, unknown>>;

  if (summaries.length === 0) return [];

  const orderIds = summaries.map((r) => String(r.id));
  const placeholders = orderIds.map(() => '?').join(', ');
  const itemRows = db
    .prepare(
      `
      SELECT
        oi.order_id,
        oi.menu_item_id AS item_id,
        m.name,
        m.stall_id,
        s.name AS stall_name,
        oi.quantity,
        oi.unit_price_cents
      FROM order_items oi
      JOIN menu_items m ON m.id = oi.menu_item_id
      JOIN stalls s ON s.id = m.stall_id
      WHERE oi.order_id IN (${placeholders})
      ORDER BY s.name ASC, m.name ASC
      `,
    )
    .all(...orderIds) as Array<Record<string, unknown>>;

  const itemsByOrder = new Map<string, Array<Record<string, unknown>>>();
  for (const ir of itemRows) {
    const oid = String(ir.order_id);
    const list = itemsByOrder.get(oid) ?? [];
    list.push({
      itemId: ir.item_id,
      name: ir.name,
      stallId: ir.stall_id,
      stallName: ir.stall_name,
      quantity: ir.quantity,
      unitPriceCents: ir.unit_price_cents,
    });
    itemsByOrder.set(oid, list);
  }

  return summaries.map((row) => ({
    id: row.id,
    orderCode: row.order_code,
    userId: row.user_id,
    customerName: row.customer_name,
    pickupSlot: row.pickup_slot,
    notes: row.notes,
    items: itemsByOrder.get(String(row.id)) ?? [],
    subtotalCents: row.subtotal_cents,
    feeCents: row.fee_cents,
    totalCents: row.total_cents,
    status: row.status,
    paymentId: row.payment_id ?? '',
    paymentMethod: row.payment_method ?? 'cash_at_stall',
    paymentLabel: row.payment_label ?? 'Pay at Stall',
    paymentStatus: mapOrderPaymentStatus(row.payment_record_status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

function mapPaymentRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    orderId: row.order_id,
    orderCode: row.order_code,
    userId: row.user_id,
    customerName: row.customer_name,
    method: row.method,
    providerLabel: row.provider_label,
    last4: row.last4,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    transactionRef: row.transaction_ref,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateOrderCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `HL-${suffix}`;
}

async function startServer() {
  const app = express();
  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use('/api/admin/upload-photo', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '256kb' }));

  // --- Public Catalog ---
  app.get('/api/catalog', (_req, res) => {
    const stalls = db
      .prepare('SELECT * FROM stalls ORDER BY booth_number ASC')
      .all()
      .map((r) => mapStallRow(r as Record<string, unknown>));
    const menuItems = db
      .prepare(
        `
        SELECT m.*, s.name AS stall_name, c.name AS category
        FROM menu_items m
        JOIN stalls s ON s.id = m.stall_id
        JOIN categories c ON c.id = m.category_id
        ORDER BY s.name ASC, m.name ASC
        `,
      )
      .all()
      .map((r) => mapMenuItemRow(r as Record<string, unknown>));
    res.json({ stalls, menuItems });
  });

  // --- Auth: Status, Register, Login, Logout ---
  app.get('/api/auth/me', (req, res) => {
    const user = verifyBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user: { id: user.id, name: user.name, role: user.role } });
  });

  app.get('/api/auth/admin/status', (_req, res) => {
    const envPasscodeActive = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0,
    );
    const adminCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
      .get() as { cnt: number };
    res.json({
      adminClaimed: adminCountRow.cnt > 0,
      envPasscodeActive,
    });
  });

  app.post('/api/auth/admin/claim', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && envPasscode.length > 0) {
      res.status(409).json({
        error: 'Administrator passcode is configured via environment secret.',
      });
      return;
    }

    const { name, password } = req.body ?? {};
    if (typeof name !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Admin name and password are required.' });
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      res.status(400).json({ error: 'Admin name must be 2 to 80 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be 6 to 128 characters.' });
      return;
    }

    const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.exec('BEGIN IMMEDIATE');
    try {
      const existingAdmin = db
        .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
        .get() as { cnt: number };
      if (existingAdmin.cnt > 0) {
        db.exec('ROLLBACK');
        res.status(409).json({
          error: 'An administrator account has already been claimed.',
        });
        return;
      }

      const nameConflict = db
        .prepare('SELECT id FROM users WHERE name_lower = ?')
        .get(trimmedName.toLowerCase());
      if (nameConflict) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'That name is already taken.' });
        return;
      }

      db.prepare(
        'INSERT INTO users (id, name, name_lower, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(id, trimmedName, trimmedName.toLowerCase(), passwordHash, 'admin', now);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Admin claim failed:', err);
      res.status(500).json({ error: 'Unable to claim administrator account.' });
      return;
    }

    const { token } = createSessionToken(id, 'admin');
    res.status(201).json({
      token,
      user: { id, name: trimmedName, role: 'admin' },
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, password } = req.body ?? {};
    if (typeof name !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Name and password are required.' });
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE name_lower = ?')
      .get(trimmedName.toLowerCase());
    if (existing) {
      res.status(409).json({ error: 'An account with that name already exists.' });
      return;
    }

    const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      'INSERT INTO users (id, name, name_lower, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, trimmedName, trimmedName.toLowerCase(), passwordHash, 'customer', now);

    const { token } = createSessionToken(id, 'customer');
    res.status(201).json({
      token,
      user: { id, name: trimmedName, role: 'customer' },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { name, password } = req.body ?? {};
    if (typeof name !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Name and password are required.' });
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName || !password) {
      res.status(400).json({ error: 'Name and password are required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const userRow = db
      .prepare('SELECT id, name, password_hash, role FROM users WHERE name_lower = ?')
      .get(trimmedName.toLowerCase()) as
      | { id: string; name: string; password_hash: string; role: 'customer' | 'admin' }
      | undefined;

    // Support env ADMIN_PASSCODE override for admin accounts or default "admin" name
    if (envPasscode && envPasscode.length > 0) {
      const isAdminAttempt =
        (userRow && userRow.role === 'admin') ||
        (!userRow && trimmedName.toLowerCase() === 'admin');
      if (isAdminAttempt) {
        if (!verifyEnvPasscode(password, envPasscode)) {
          res.status(401).json({ error: 'Invalid name or password.' });
          return;
        }
        let adminId = userRow?.id;
        let adminName = userRow?.name ?? 'Admin';
        if (!adminId) {
          adminId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
          const now = new Date().toISOString();
          db.prepare(
            'INSERT INTO users (id, name, name_lower, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          ).run(adminId, adminName, adminName.toLowerCase(), hashPassword(envPasscode), 'admin', now);
        }
        const { token } = createSessionToken(adminId, 'admin');
        res.json({
          token,
          user: { id: adminId, name: adminName, role: 'admin' },
        });
        return;
      }
    }

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid name or password.' });
      return;
    }

    const { token } = createSessionToken(userRow.id, userRow.role);
    res.json({
      token,
      user: { id: userRow.id, name: userRow.name, role: userRow.role },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authUser?.tokenId) {
      db.prepare('DELETE FROM sessions WHERE token_id = ?').run(req.authUser.tokenId);
    }
    res.json({ ok: true });
  });

  // --- Customer Orders ---
  app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const orders = fetchHydratedOrders('WHERE user_id = ?', [req.authUser!.id], 30);
    res.json({ orders });
  });

  app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const { items, pickupSlot, notes, paymentMethod, paymentLabel, last4 } = req.body ?? {};
    if (!Array.isArray(items) || items.length < 1 || items.length > 20) {
      res.status(400).json({ error: 'Order must include between 1 and 20 items.' });
      return;
    }
    if (typeof pickupSlot !== 'string' || pickupSlot.trim().length < 2 || pickupSlot.length > 40) {
      res.status(400).json({ error: 'Valid pickup window is required.' });
      return;
    }
    if (!['card', 'wallet', 'cash_at_stall'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Invalid payment method.' });
      return;
    }

    const safeNotes = typeof notes === 'string' ? notes.trim().slice(0, 240) : '';
    const safeLabel =
      typeof paymentLabel === 'string' && paymentLabel.trim().length >= 2
        ? paymentLabel.trim().slice(0, 60)
        : paymentMethod === 'cash_at_stall'
          ? 'Pay at Stall'
          : 'Card';
    const safeLast4 =
      typeof last4 === 'string'
        ? last4.replace(/\D/g, '').padStart(4, '0').slice(-4)
        : '0000';

    const lookupItem = db.prepare(`
      SELECT m.id, m.stall_id, s.name AS stall_name, m.name, m.price_cents, m.available, s.is_open
      FROM menu_items m
      JOIN stalls s ON s.id = m.stall_id
      WHERE m.id = ?
    `);

    const mergedItems = new Map<string, { quantity: number; unitPriceCents: number }>();
    let subtotalCents = 0;

    for (const entry of items) {
      if (!entry || typeof entry.itemId !== 'string' || typeof entry.quantity !== 'number') {
        res.status(400).json({ error: 'Invalid order item format.' });
        return;
      }
      const qty = Math.floor(entry.quantity);
      if (qty < 1 || qty > 50) {
        res.status(400).json({ error: 'Item quantity must be between 1 and 50.' });
        return;
      }
      const dbItem = lookupItem.get(entry.itemId) as
        | {
            id: string;
            stall_id: string;
            stall_name: string;
            name: string;
            price_cents: number;
            available: number;
            is_open: number;
          }
        | undefined;
      if (!dbItem) {
        res.status(400).json({ error: 'One or more dishes are no longer available.' });
        return;
      }
      if (!dbItem.available || !dbItem.is_open) {
        res.status(400).json({ error: `${dbItem.name} is currently unavailable.` });
        return;
      }

      const prev = mergedItems.get(dbItem.id);
      const nextQty = (prev?.quantity ?? 0) + qty;
      if (nextQty > 50) {
        res.status(400).json({ error: 'Item quantity must be between 1 and 50.' });
        return;
      }
      subtotalCents += dbItem.price_cents * qty;
      mergedItems.set(dbItem.id, { quantity: nextQty, unitPriceCents: dbItem.price_cents });
    }

    const totalCents = subtotalCents + SERVICE_FEE_CENTS;
    const orderId = `ord_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const paymentId = `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const orderCode = generateOrderCode();
    const transactionRef = `TXN-${Date.now().toString(36).toUpperCase()}`;
    const now = new Date().toISOString();
    const isInstantPaid = paymentMethod === 'card' || paymentMethod === 'wallet';
    const paymentRecordStatus = isInstantPaid ? 'paid' : 'pending_stall';

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO orders (
          id, order_code, user_id, pickup_slot, notes, fee_cents, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        orderCode,
        req.authUser!.id,
        pickupSlot.trim(),
        safeNotes,
        SERVICE_FEE_CENTS,
        'confirmed',
        now,
        now,
      );

      const insOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents)
        VALUES (?, ?, ?, ?)
      `);
      for (const [menuItemId, line] of mergedItems.entries()) {
        insOrderItem.run(orderId, menuItemId, line.quantity, line.unitPriceCents);
      }

      db.prepare(`
        INSERT INTO payments (
          id, order_id, user_id, method, provider_label, last4, amount_cents, currency, status, transaction_ref, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        paymentId,
        orderId,
        req.authUser!.id,
        paymentMethod,
        safeLabel,
        safeLast4,
        totalCents,
        'USD',
        paymentRecordStatus,
        transactionRef,
        now,
        now,
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Order creation failed:', err);
      res.status(500).json({ error: 'Unable to save order and payment.' });
      return;
    }

    const [createdOrder] = fetchHydratedOrders('WHERE id = ?', [orderId], 1);
    res.status(201).json({
      order: createdOrder,
      transactionRef,
    });
  });

  app.post('/api/orders/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const orderId = String(req.params.id);
    const order = db
      .prepare('SELECT id, user_id, status FROM orders WHERE id = ?')
      .get(orderId) as { id: string; user_id: string; status: string } | undefined;

    if (!order || order.user_id !== req.authUser!.id) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status !== 'confirmed') {
      res.status(400).json({
        error: 'Only confirmed orders not yet in kitchen prep can be cancelled.',
      });
      return;
    }

    const payment = db
      .prepare('SELECT id, status FROM payments WHERE order_id = ?')
      .get(orderId) as { id: string; status: string } | undefined;

    const now = new Date().toISOString();
    const nextPaymentRecordStatus = payment?.status === 'paid' ? 'refunded' : 'pending_stall';

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        'cancelled',
        now,
        orderId,
      );
      if (payment) {
        db.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?').run(
          nextPaymentRecordStatus,
          now,
          payment.id,
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Cancel failed:', err);
      res.status(500).json({ error: 'Unable to cancel order.' });
      return;
    }

    const [updatedOrder] = fetchHydratedOrders('WHERE id = ?', [orderId], 1);
    res.json({ order: updatedOrder });
  });

  // --- Admin Endpoints ---
  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const orders = fetchHydratedOrders('', [], 60);
    res.json({ orders });
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    const stallRevenue = db
      .prepare('SELECT * FROM v_admin_stall_revenue ORDER BY gross_revenue_cents DESC')
      .all();
    res.json({ stallRevenue });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const orderId = String(req.params.id);
    const { status, paymentStatus } = req.body ?? {};
    const validStatuses = ['confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId) as
      | { id: string }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const payment = db
      .prepare('SELECT id, status FROM payments WHERE order_id = ?')
      .get(orderId) as { id: string; status: string } | undefined;

    const pmtRecordStatus =
      paymentStatus === 'paid'
        ? 'paid'
        : paymentStatus === 'refunded'
          ? 'refunded'
          : paymentStatus === 'pay_at_stall'
            ? 'pending_stall'
            : (payment?.status ?? 'pending_stall');

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        status,
        now,
        orderId,
      );
      if (payment) {
        db.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?').run(
          pmtRecordStatus,
          now,
          payment.id,
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Admin order update failed:', err);
      res.status(500).json({ error: 'Unable to update order.' });
      return;
    }

    const [updatedOrder] = fetchHydratedOrders('WHERE id = ?', [orderId], 1);
    res.json({ order: updatedOrder });
  });

  app.post('/api/admin/stalls', requireAdmin, (req, res) => {
    const { name, cuisine, description, boothNumber, prepMinutes } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof cuisine !== 'string' ||
      typeof boothNumber !== 'string' ||
      !name.trim() ||
      !cuisine.trim() ||
      !boothNumber.trim()
    ) {
      res.status(400).json({ error: 'Stall name, cuisine, and booth number are required.' });
      return;
    }

    const id = `stall_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const now = new Date().toISOString();
    const prep = Math.max(1, Math.min(120, Number(prepMinutes) || 10));
    const desc = typeof description === 'string' ? description.trim().slice(0, 280) : '';

    try {
      db.prepare(`
        INSERT INTO stalls (id, name, cuisine, description, booth_number, prep_minutes, is_open, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        id,
        name.trim().slice(0, 80),
        cuisine.trim().slice(0, 50),
        desc,
        boothNumber.trim().slice(0, 20),
        prep,
        now,
        now,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(409).json({ error: 'A stall with that name or booth number already exists.' });
        return;
      }
      throw err;
    }

    const created = db.prepare('SELECT * FROM stalls WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.status(201).json({ stall: mapStallRow(created) });
  });

  app.patch('/api/admin/stalls/:id', requireAdmin, (req, res) => {
    const stallId = String(req.params.id);
    const { isOpen } = req.body ?? {};
    if (typeof isOpen !== 'boolean') {
      res.status(400).json({ error: 'isOpen boolean is required.' });
      return;
    }
    const now = new Date().toISOString();
    const info = db
      .prepare('UPDATE stalls SET is_open = ?, updated_at = ? WHERE id = ?')
      .run(isOpen ? 1 : 0, now, stallId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Stall not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/upload-photo', requireAdmin, (req, res) => {
    const { dataUrl } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Image file data is required.' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
      return;
    }

    const mime = match[1];
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be under 3 MB.' });
      return;
    }

    const fileName = `dish_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}.${ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, fileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.status(201).json({ imageUrl: `/uploads/${fileName}` });
  });

  app.post('/api/admin/menu', requireAdmin, (req, res) => {
    const { stallId, name, category, description, priceCents, prepMinutes, imageUrl } =
      req.body ?? {};
    const validCategories = [
      'Noodles & Bowls',
      'Grill & Skewers',
      'Breads & Buns',
      'Drinks & Sweets',
    ];
    if (
      typeof stallId !== 'string' ||
      typeof name !== 'string' ||
      !validCategories.includes(category) ||
      typeof priceCents !== 'number' ||
      priceCents < 50
    ) {
      res.status(400).json({ error: 'Valid stall, dish name, category, and price are required.' });
      return;
    }

    const stall = db.prepare('SELECT id, name FROM stalls WHERE id = ?').get(stallId) as
      | { id: string; name: string }
      | undefined;
    if (!stall) {
      res.status(404).json({ error: 'Selected stall not found.' });
      return;
    }

    const categoryRow = db
      .prepare('SELECT id FROM categories WHERE name = ?')
      .get(category) as { id: string } | undefined;
    if (!categoryRow) {
      res.status(400).json({ error: 'Selected category not found.' });
      return;
    }

    const id = `item_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const now = new Date().toISOString();
    const prep = Math.max(1, Math.min(120, Number(prepMinutes) || 10));
    const desc = typeof description === 'string' ? description.trim().slice(0, 260) : '';
    const img =
      typeof imageUrl === 'string' && imageUrl.length <= 300
        ? imageUrl
        : '/src/assets/images/dish_tonkotsu_ramen_1796823639454.jpg';

    try {
      db.prepare(`
        INSERT INTO menu_items (id, stall_id, category_id, name, description, price_cents, prep_minutes, image_url, available, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        id,
        stall.id,
        categoryRow.id,
        name.trim().slice(0, 100),
        desc,
        Math.round(priceCents),
        prep,
        img,
        now,
        now,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(409).json({ error: 'This stall already has an item with that name.' });
        return;
      }
      throw err;
    }

    const created = db
      .prepare(
        `
        SELECT m.*, s.name AS stall_name, c.name AS category
        FROM menu_items m
        JOIN stalls s ON s.id = m.stall_id
        JOIN categories c ON c.id = m.category_id
        WHERE m.id = ?
        `,
      )
      .get(id) as Record<string, unknown>;
    res.status(201).json({ item: mapMenuItemRow(created) });
  });

  app.patch('/api/admin/menu/:id', requireAdmin, (req, res) => {
    const itemId = String(req.params.id);
    const { available } = req.body ?? {};
    if (typeof available !== 'boolean') {
      res.status(400).json({ error: 'available boolean is required.' });
      return;
    }
    const now = new Date().toISOString();
    const info = db
      .prepare('UPDATE menu_items SET available = ?, updated_at = ? WHERE id = ?')
      .run(available ? 1 : 0, now, itemId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/menu/:id', requireAdmin, (req, res) => {
    const itemId = String(req.params.id);
    try {
      db.prepare('DELETE FROM menu_items WHERE id = ?').run(itemId);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('FOREIGN KEY')) {
        res.status(409).json({
          error: 'Cannot delete a dish referenced by past orders. Mark it sold out instead.',
        });
        return;
      }
      throw err;
    }
  });

  app.get('/api/admin/payments', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `
        SELECT p.*, o.order_code, u.name AS customer_name
        FROM payments p
        JOIN orders o ON o.id = p.order_id
        JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC
        LIMIT 60
        `,
      )
      .all();
    res.json({ payments: rows.map((r) => mapPaymentRow(r as Record<string, unknown>)) });
  });

  app.patch('/api/admin/payments/:id', requireAdmin, (req, res) => {
    const paymentId = String(req.params.id);
    const { status } = req.body ?? {};
    if (!['paid', 'pending_stall', 'refunded'].includes(status)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }

    const payment = db.prepare('SELECT id FROM payments WHERE id = ?').get(paymentId) as
      | { id: string }
      | undefined;
    if (!payment) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?').run(
      status,
      now,
      paymentId,
    );

    res.json({ ok: true });
  });

  // --- Vite / Static Frontend ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hawker Lane server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
