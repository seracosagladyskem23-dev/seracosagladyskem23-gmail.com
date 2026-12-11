# Hawker Lane — Database Normalization Proof & Data Dictionary

## 1. Normalization Proof (UNF -> 1NF -> 2NF -> 3NF)

### Step 0: Unnormalized Form (UNF)
Starting from a single flat pre-order transaction receipt:

`OrderReceipt(order_id, order_code, user_id, customer_name, pickup_slot, notes, items_list[{menu_item_id, item_name, stall_id, stall_name, stall_booth, category_name, unit_price_cents, quantity}], subtotal_cents, fee_cents, total_cents, payment_id, method, provider_label, last4, payment_status, transaction_ref)`

**Problems in UNF:**
- `items_list` is a repeating multi-valued group (violates atomicity).
- `subtotal_cents` and `total_cents` are redundant calculated fields derivable from `SUM(quantity * unit_price_cents) + fee_cents`.
- Customer, stall, category, and payment attributes are mixed into the order record.

---

### Step 1: First Normal Form (1NF)
- Eliminate repeating groups by moving line items into their own table with atomic columns and a composite primary key `(order_id, menu_item_id)`.
- Remove derived totals (`subtotal_cents`, `total_cents`) — these are computed dynamically via the `v_order_summaries` SQL view.

**1NF Relations:**
- `Orders_1NF(order_id [PK], order_code, user_id, customer_name, pickup_slot, notes, fee_cents, status, payment_id, method, provider_label, last4, payment_status, transaction_ref)`
- `OrderLines_1NF(order_id [PK], menu_item_id [PK], item_name, stall_id, stall_name, stall_booth, category_name, unit_price_cents, quantity)`

---

### Step 2: Second Normal Form (2NF)
In `OrderLines_1NF`, the primary key is composite: `(order_id, menu_item_id)`.
- `quantity` and `unit_price_cents` (the price snapshot at checkout) depend on the **full** composite key `(order_id, menu_item_id)`.
- `item_name`, `stall_id`, `stall_name`, `stall_booth`, and `category_name` depend **only on `menu_item_id`** (a partial dependency).

Splitting out the catalog attributes removes all partial dependencies:
- `OrderItems(order_id [PK, FK], menu_item_id [PK, FK], quantity, unit_price_cents)` — M:N junction table.
- `MenuItems_2NF(menu_item_id [PK], stall_id, stall_name, stall_booth, category_name, item_name, price_cents, prep_minutes, image_url, available)`

---

### Step 3: Third Normal Form (3NF)
Eliminate transitive dependencies (where a non-key attribute determines another non-key attribute):
1. In `Orders_1NF`:
   - `user_id -> customer_name` (`customer_name` depends on `user_id`, not `order_id`) => extracted to `profiles` (or `users` in SQLite).
   - `payment_id / order_id -> method, provider_label, last4, amount_cents, currency, status, transaction_ref` => extracted to `payments` with `order_id UNIQUE FK`.
2. In `MenuItems_2NF`:
   - `stall_id -> stall_name, stall_booth, cuisine` => extracted to `stalls`.
   - `category_id -> category_name` => extracted to `categories`.

**Final 3NF Tables (7 Tables):**
1. `profiles` (`id PK`, `full_name`, `role`, `created_at`)
2. `stalls` (`id PK`, `name`, `cuisine`, `description`, `booth_number`, `prep_minutes`, `is_open`, `created_at`, `updated_at`)
3. `categories` (`id PK`, `name`, `sort_order`)
4. `menu_items` (`id PK`, `stall_id FK`, `category_id FK`, `name`, `description`, `price_cents`, `prep_minutes`, `image_url`, `available`, `created_at`, `updated_at`)
5. `orders` (`id PK`, `order_code`, `user_id FK`, `pickup_slot`, `notes`, `fee_cents`, `status`, `created_at`, `updated_at`)
6. `order_items` (`order_id PK/FK`, `menu_item_id PK/FK`, `quantity`, `unit_price_cents`) — **M:N Junction**
7. `payments` (`id PK`, `order_id UNIQUE FK`, `user_id FK`, `method`, `provider_label`, `last4`, `amount_cents`, `currency`, `status`, `transaction_ref`, `created_at`, `updated_at`)

---

## 2. Complete Data Dictionary

### Table: `profiles`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY`, `FK -> auth.users(id) ON DELETE CASCADE` | Authenticated user ID |
| `full_name` | `text` | NO | `CHECK (char_length(trim(full_name)) BETWEEN 2 AND 80)` | Customer or admin display name |
| `role` | `text` | NO | `DEFAULT 'customer'`, `CHECK (role IN ('customer', 'admin'))` | Authorization role |
| `created_at` | `timestamptz` | NO | `DEFAULT now()` | Profile creation timestamp |

### Table: `stalls`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY` | Unique stall identifier |
| `name` | `text` | NO | `UNIQUE` | Stall brand name |
| `cuisine` | `text` | NO | `NOT NULL` | Culinary specialty |
| `description` | `text` | NO | `DEFAULT ''` | Short stall summary |
| `booth_number` | `text` | NO | `UNIQUE` | Physical counter location (e.g. `Booth A1`) |
| `prep_minutes` | `integer` | NO | `CHECK (prep_minutes BETWEEN 1 AND 120)` | Baseline prep time in minutes |
| `is_open` | `boolean` | NO | `DEFAULT true` | Whether stall accepts pre-orders |
| `created_at` | `timestamptz` | NO | `DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NO | `DEFAULT now()` | Last modified timestamp (trigger-maintained) |

### Table: `categories`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY` | Unique category identifier |
| `name` | `text` | NO | `UNIQUE` | Category label (e.g. `Noodles & Bowls`) |
| `sort_order` | `integer` | NO | `CHECK (sort_order >= 0)` | Display sort order |

### Table: `menu_items`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY` | Unique dish or drink identifier |
| `stall_id` | `uuid` | NO | `FK -> stalls(id) ON DELETE CASCADE`, `UNIQUE(stall_id, name)` | Owning food stall |
| `category_id` | `uuid` | NO | `FK -> categories(id) ON DELETE RESTRICT` | Dish or drink category |
| `name` | `text` | NO | `NOT NULL` | Dish or drink title |
| `description` | `text` | NO | `DEFAULT ''` | Menu description |
| `price_cents` | `integer` | NO | `CHECK (price_cents >= 50)` | Unit price in cents |
| `prep_minutes` | `integer` | NO | `CHECK (prep_minutes BETWEEN 1 AND 120)` | Dish prep estimate in minutes |
| `image_url` | `text` | NO | `NOT NULL` | Photo asset path or uploaded image URL |
| `available` | `boolean` | NO | `DEFAULT true` | In-stock toggle |
| `created_at` | `timestamptz` | NO | `DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NO | `DEFAULT now()` | Last modified timestamp |

### Table: `orders`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY` | Unique order identifier |
| `order_code` | `text` | NO | `UNIQUE`, `CHECK (order_code ~ '^HL-[A-Z0-9]{4,8}$')` | Human-readable pickup code |
| `user_id` | `uuid` | NO | `FK -> profiles(id) ON DELETE RESTRICT` | Customer placing the pre-order |
| `pickup_slot` | `text` | NO | `NOT NULL` | Chosen pickup window |
| `notes` | `text` | NO | `DEFAULT ''` | Optional kitchen instructions |
| `fee_cents` | `integer` | NO | `CHECK (fee_cents >= 0)` | Platform service fee in cents |
| `status` | `text` | NO | `CHECK (status IN ('confirmed','preparing','ready','completed','cancelled'))` | Fulfillment lifecycle status |
| `created_at` | `timestamptz` | NO | `DEFAULT now()` | Order placement timestamp |
| `updated_at` | `timestamptz` | NO | `DEFAULT now()` | Last modified timestamp |

### Table: `order_items` (M:N Junction)
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `order_id` | `uuid` | NO | `PRIMARY KEY (part 1)`, `FK -> orders(id) ON DELETE CASCADE` | Parent order |
| `menu_item_id` | `uuid` | NO | `PRIMARY KEY (part 2)`, `FK -> menu_items(id) ON DELETE RESTRICT` | Ordered dish or drink |
| `quantity` | `integer` | NO | `CHECK (quantity BETWEEN 1 AND 50)` | Quantity ordered |
| `unit_price_cents` | `integer` | NO | `CHECK (unit_price_cents >= 50)` | Historical price snapshot at checkout |

### Table: `payments`
| Column | Data Type | Nullable | Constraints / Keys | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | NO | `PRIMARY KEY` | Unique payment record ID |
| `order_id` | `uuid` | NO | `UNIQUE`, `FK -> orders(id) ON DELETE CASCADE` | 1:1 link to parent order |
| `user_id` | `uuid` | NO | `FK -> profiles(id) ON DELETE RESTRICT` | Paying user |
| `method` | `text` | NO | `CHECK (method IN ('card','wallet','cash_at_stall'))` | Payment channel |
| `provider_label` | `text` | NO | `NOT NULL` | Card/wallet brand or stall label |
| `last4` | `char(4)` | NO | `CHECK (last4 ~ '^[0-9]{4}$')` | Last 4 digits or `'0000'` for counter pay |
| `amount_cents` | `integer` | NO | `CHECK (amount_cents > 0)` | Total charged amount in cents |
| `currency` | `char(3)` | NO | `CHECK (currency IN ('USD'))` | ISO currency code |
| `status` | `text` | NO | `CHECK (status IN ('paid','pending_stall','refunded'))` | Payment settlement status |
| `transaction_ref` | `text` | NO | `UNIQUE` | Unique receipt reference (`TXN-...`) |
| `created_at` | `timestamptz` | NO | `DEFAULT now()` | Payment timestamp |
| `updated_at` | `timestamptz` | NO | `DEFAULT now()` | Last modified timestamp |
