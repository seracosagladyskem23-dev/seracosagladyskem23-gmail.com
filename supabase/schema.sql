-- =============================================================================
-- HAWKER LANE — SUPABASE / POSTGRESQL 3NF DATABASE SCHEMA
-- Covers:
--   1) 7 Normalized Tables (3NF)
--   2) M:N Junction Table (order_items resolving orders <-> menu_items)
--   3) Explicit PK, FK (ON DELETE CASCADE / RESTRICT), UNIQUE, NOT NULL, CHECK
--   6) Supabase Auth + Row Level Security (RLS) on every application table
--   7) Triggers/Functions + Reporting Views
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES (3NF)
-- -----------------------------------------------------------------------------

-- 1) User Profiles (1:1 with Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 80),
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Food Stalls
CREATE TABLE IF NOT EXISTS public.stalls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  cuisine text NOT NULL CHECK (char_length(trim(cuisine)) BETWEEN 2 AND 60),
  description text NOT NULL DEFAULT '',
  booth_number text NOT NULL UNIQUE CHECK (char_length(trim(booth_number)) BETWEEN 1 AND 20),
  prep_minutes integer NOT NULL DEFAULT 10 CHECK (prep_minutes BETWEEN 1 AND 120),
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Dish & Drink Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) BETWEEN 2 AND 50),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0)
);

-- 4) Menu Items (Food & Drinks)
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stall_id uuid NOT NULL REFERENCES public.stalls(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  description text NOT NULL DEFAULT '',
  price_cents integer NOT NULL CHECK (price_cents >= 50),
  prep_minutes integer NOT NULL DEFAULT 10 CHECK (prep_minutes BETWEEN 1 AND 120),
  image_url text NOT NULL,
  available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (stall_id, name)
);

-- 5) Customer Pre-Orders (no repeating groups or derived totals stored)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE CHECK (order_code ~ '^HL-[A-Z0-9]{4,8}$'),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  pickup_slot text NOT NULL CHECK (char_length(trim(pickup_slot)) BETWEEN 2 AND 40),
  notes text NOT NULL DEFAULT '',
  fee_cents integer NOT NULL DEFAULT 150 CHECK (fee_cents >= 0),
  status text NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6) Order Items — M:N Junction Table resolving orders <-> menu_items
CREATE TABLE IF NOT EXISTS public.order_items (
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 50),
  PRIMARY KEY (order_id, menu_item_id)
);

-- 7) Payments (1:1 with orders via UNIQUE order_id)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method text NOT NULL CHECK (method IN ('card', 'wallet', 'cash_at_stall')),
  provider_label text NOT NULL,
  last4 char(4) NOT NULL DEFAULT '0000' CHECK (last4 ~ '^[0-9]{4}$'),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD')),
  status text NOT NULL CHECK (status IN ('paid', 'pending_stall', 'refunded')),
  transaction_ref text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES FOR FOREIGN KEYS & COMMON QUERIES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_menu_items_stall_id    ON public.menu_items(stall_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_category_id ON public.menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_id         ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_order_items_menu_item  ON public.order_items(menu_item_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id       ON public.payments(user_id);

-- -----------------------------------------------------------------------------
-- 3. SUPABASE AUTH HELPER & ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

ALTER TABLE public.profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stalls      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments    ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update own profile (cannot self-promote to admin); admin manages all
DROP POLICY IF EXISTS profiles_select ON public.profiles;
DROP POLICY IF EXISTS profiles_insert ON public.profiles;
DROP POLICY IF EXISTS profiles_update ON public.profiles;
DROP POLICY IF EXISTS profiles_delete ON public.profiles;

CREATE POLICY profiles_select ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY profiles_insert ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id AND role = 'customer');
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (public.is_admin() OR (auth.uid() = id AND role = 'customer'));
CREATE POLICY profiles_delete ON public.profiles
  FOR DELETE USING (public.is_admin());

-- Catalog (Stalls, Categories, Menu Items): public read, admin write
DROP POLICY IF EXISTS stalls_select ON public.stalls;
DROP POLICY IF EXISTS stalls_insert ON public.stalls;
DROP POLICY IF EXISTS stalls_update ON public.stalls;
DROP POLICY IF EXISTS stalls_delete ON public.stalls;

CREATE POLICY stalls_select ON public.stalls FOR SELECT USING (true);
CREATE POLICY stalls_insert ON public.stalls FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY stalls_update ON public.stalls FOR UPDATE USING (public.is_admin());
CREATE POLICY stalls_delete ON public.stalls FOR DELETE USING (public.is_admin());

DROP POLICY IF EXISTS categories_select ON public.categories;
DROP POLICY IF EXISTS categories_insert ON public.categories;
DROP POLICY IF EXISTS categories_update ON public.categories;
DROP POLICY IF EXISTS categories_delete ON public.categories;

CREATE POLICY categories_select ON public.categories FOR SELECT USING (true);
CREATE POLICY categories_insert ON public.categories FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY categories_update ON public.categories FOR UPDATE USING (public.is_admin());
CREATE POLICY categories_delete ON public.categories FOR DELETE USING (public.is_admin());

DROP POLICY IF EXISTS menu_items_select ON public.menu_items;
DROP POLICY IF EXISTS menu_items_insert ON public.menu_items;
DROP POLICY IF EXISTS menu_items_update ON public.menu_items;
DROP POLICY IF EXISTS menu_items_delete ON public.menu_items;

CREATE POLICY menu_items_select ON public.menu_items FOR SELECT USING (true);
CREATE POLICY menu_items_insert ON public.menu_items FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY menu_items_update ON public.menu_items FOR UPDATE USING (public.is_admin());
CREATE POLICY menu_items_delete ON public.menu_items FOR DELETE USING (public.is_admin());

-- Orders: customer sees/creates own orders; admin manages all
DROP POLICY IF EXISTS orders_select ON public.orders;
DROP POLICY IF EXISTS orders_insert ON public.orders;
DROP POLICY IF EXISTS orders_update ON public.orders;
DROP POLICY IF EXISTS orders_delete ON public.orders;

CREATE POLICY orders_select ON public.orders
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY orders_insert ON public.orders
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY orders_update ON public.orders
  FOR UPDATE USING (public.is_admin());
CREATE POLICY orders_delete ON public.orders
  FOR DELETE USING (public.is_admin());

-- Order Items (M:N Junction): scoped via parent order ownership
DROP POLICY IF EXISTS order_items_select ON public.order_items;
DROP POLICY IF EXISTS order_items_insert ON public.order_items;
DROP POLICY IF EXISTS order_items_update ON public.order_items;
DROP POLICY IF EXISTS order_items_delete ON public.order_items;

CREATE POLICY order_items_select ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_admin())
    )
  );
CREATE POLICY order_items_insert ON public.order_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid()
    )
  );
CREATE POLICY order_items_update ON public.order_items
  FOR UPDATE USING (public.is_admin());
CREATE POLICY order_items_delete ON public.order_items
  FOR DELETE USING (public.is_admin());

-- Payments: customer sees/creates own payment linked to own order; admin manages status/refunds
DROP POLICY IF EXISTS payments_select ON public.payments;
DROP POLICY IF EXISTS payments_insert ON public.payments;
DROP POLICY IF EXISTS payments_update ON public.payments;
DROP POLICY IF EXISTS payments_delete ON public.payments;

CREATE POLICY payments_select ON public.payments
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY payments_insert ON public.payments
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
  );
CREATE POLICY payments_update ON public.payments
  FOR UPDATE USING (public.is_admin());
CREATE POLICY payments_delete ON public.payments
  FOR DELETE USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. ADVANCED SQL OBJECTS (TRIGGERS, FUNCTIONS & DASHBOARD VIEWS)
-- -----------------------------------------------------------------------------

-- Function + Trigger 1: Auto-create a profiles row whenever a user signs up in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), 'Hawker Guest'),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function + Trigger 2: Automatically maintain updated_at columns
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stalls_updated     ON public.stalls;
DROP TRIGGER IF EXISTS trg_menu_items_updated ON public.menu_items;
DROP TRIGGER IF EXISTS trg_orders_updated     ON public.orders;
DROP TRIGGER IF EXISTS trg_payments_updated   ON public.payments;

CREATE TRIGGER trg_stalls_updated     BEFORE UPDATE ON public.stalls     FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_menu_items_updated BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_orders_updated     BEFORE UPDATE ON public.orders     FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_payments_updated   BEFORE UPDATE ON public.payments   FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- View 1: Dynamic order totals (keeps subtotal/total out of orders table for strict 3NF)
CREATE OR REPLACE VIEW public.v_order_summaries
WITH (security_invoker = true) AS
SELECT
  o.id,
  o.order_code,
  o.user_id,
  p.full_name AS customer_name,
  o.pickup_slot,
  o.notes,
  o.status,
  COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) AS subtotal_cents,
  o.fee_cents,
  COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) + o.fee_cents AS total_cents,
  pay.id AS payment_id,
  pay.method AS payment_method,
  pay.provider_label AS payment_label,
  pay.status AS payment_status,
  o.created_at,
  o.updated_at
FROM public.orders o
JOIN public.profiles p ON p.id = o.user_id
LEFT JOIN public.order_items oi ON oi.order_id = o.id
LEFT JOIN public.payments pay ON pay.order_id = o.id
GROUP BY o.id, p.full_name, pay.id, pay.method, pay.provider_label, pay.status;

-- View 2: Admin Overview summary by stall
CREATE OR REPLACE VIEW public.v_admin_stall_revenue
WITH (security_invoker = true) AS
SELECT
  s.id AS stall_id,
  s.name AS stall_name,
  s.booth_number,
  s.is_open,
  COUNT(DISTINCT o.id) AS total_orders,
  COALESCE(SUM(oi.quantity), 0) AS units_sold,
  COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) AS gross_revenue_cents
FROM public.stalls s
LEFT JOIN public.menu_items m ON m.stall_id = s.id
LEFT JOIN public.order_items oi ON oi.menu_item_id = m.id
LEFT JOIN public.orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
GROUP BY s.id, s.name, s.booth_number, s.is_open;

-- -----------------------------------------------------------------------------
-- 5. STARTER SEED DATA (3 Stalls, 4 Categories, 11 Food & Drink Items)
-- -----------------------------------------------------------------------------
INSERT INTO public.categories (name, sort_order) VALUES
  ('Noodles & Bowls', 1),
  ('Grill & Skewers', 2),
  ('Breads & Buns', 3),
  ('Drinks & Sweets', 4)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.stalls (name, cuisine, description, booth_number, prep_minutes, is_open) VALUES
  ('Kuroda Noodle Bar', 'Japanese Ramen & Gyoza', 'Eighteen-hour simmered pork bone broth, house-milled alkaline noodles, and lacy skillet dumplings.', 'Booth A1', 12, true),
  ('Saigon Hearth', 'Vietnamese & Charcoal Grill', 'Wood-fired lemongrass skewers, crisp rice-flour baguettes, and pickled market roots.', 'Booth B4', 10, true),
  ('Uji & Crumb', 'Bakehouse & Tea Counter', 'Single-origin Kyoto matcha pastries, blistered Basque tarts, and cold-pressed citrus tonics.', 'Booth C2', 6, true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.menu_items (stall_id, category_id, name, description, price_cents, prep_minutes, image_url, available)
SELECT s.id, c.id, v.name, v.description, v.price_cents, v.prep_minutes, v.image_url, true
FROM (VALUES
  ('Kuroda Noodle Bar', 'Noodles & Bowls', 'Black Garlic Tonkotsu Ramen', 'Rich 18-hour pork broth, torched chashu belly, marinated soft-boiled egg, scallions, and roasted black garlic oil.', 1650, 12, '/src/assets/images/dish_tonkotsu_ramen_1796823639454.jpg'),
  ('Kuroda Noodle Bar', 'Noodles & Bowls', 'Sesame Chili Dan Dan Noodles', 'Hand-pulled wheat noodles tossed in toasted sesame tare, crispy spiced pork, baby bok choy, and roasted chili oil.', 1500, 11, '/src/assets/images/dish_dan_dan_noodles_1796825681685.jpg'),
  ('Kuroda Noodle Bar', 'Noodles & Bowls', 'Lacy Skillet Pork Gyoza (6 pcs)', 'Hand-pleated heritage pork and ginger dumplings seared with a crisp starch skirt and house chili crisp soy.', 950, 9, '/src/assets/images/dish_crispy_gyoza_1796823643097.jpg'),
  ('Kuroda Noodle Bar', 'Breads & Buns', 'Crispy Pork Katsu Milk-Bread Sando', 'Thick golden panko-crusted pork loin cutlet layered on toasted Japanese shokupan with shredded cabbage and house glaze.', 1550, 10, '/src/assets/images/dish_katsu_sando_1796825680911.jpg'),
  ('Saigon Hearth', 'Breads & Buns', 'Caramelized Pork Belly Banh Mi', 'Crackling hearth-baked baguette layered with five-spice pork belly, pickled daikon, cucumber, cilantro, and pate.', 1350, 8, '/src/assets/images/dish_banh_mi_1796823640785.jpg'),
  ('Saigon Hearth', 'Grill & Skewers', 'Charcoal Chicken Satay Platter', 'Four binchotan-grilled marinated chicken skewers with roasted peanut glaze, cucumber relish, and steamed jasmine rice.', 1500, 14, '/src/assets/images/dish_charcoal_satay_1796823640432.jpg'),
  ('Saigon Hearth', 'Grill & Skewers', 'Binchotan Grilled Calamari Skewers', 'Smoky charcoal-seared squid skewers brushed with caramelized soy glaze, served with lime and chili-garlic dipping sauce.', 1450, 11, '/src/assets/images/dish_charcoal_squid_1796825681145.jpg'),
  ('Saigon Hearth', 'Drinks & Sweets', 'Spiced Thai Iced Tea & Cream', 'Slow-brewed Ceylon black tea infused with star anise and cardamom, poured over crushed ice with cold sweet cream.', 550, 3, '/src/assets/images/drink_thai_iced_tea_1796825681475.jpg'),
  ('Uji & Crumb', 'Drinks & Sweets', 'Uji Matcha Burnt Basque Slice', 'Custardy caramelized cheesecake dusted generously with ceremonial stone-milled Uji green tea.', 850, 5, '/src/assets/images/dish_matcha_tiramisu_1796823643447.jpg'),
  ('Uji & Crumb', 'Drinks & Sweets', 'Ceremonial Iced Uji Matcha Latte', 'Hand-whisked first-harvest Uji green tea layered over chilled oat milk and crystal ice cubes.', 650, 4, '/src/assets/images/drink_iced_matcha_1796825680519.jpg'),
  ('Uji & Crumb', 'Drinks & Sweets', 'Cold-Pressed Yuzu & Shiso Fizz', 'Bright Kochi yuzu juice, wildflower honey, bruised red shiso leaf, and crisp mineral sparkling water over clear ice.', 600, 4, '/src/assets/images/drink_yuzu_sparkler_1796825679739.jpg')
) AS v(stall_name, category_name, name, description, price_cents, prep_minutes, image_url)
JOIN public.stalls s ON s.name = v.stall_name
JOIN public.categories c ON c.name = v.category_name
ON CONFLICT (stall_id, name) DO NOTHING;
