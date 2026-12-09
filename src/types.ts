export type UserRole = 'customer' | 'admin';

export type MenuCategory =
  | 'Noodles & Bowls'
  | 'Grill & Skewers'
  | 'Breads & Buns'
  | 'Drinks & Sweets';

export type OrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'card' | 'wallet' | 'cash_at_stall';

export type PaymentStatus = 'paid' | 'pay_at_stall' | 'refunded';

export type PaymentRecordStatus = 'paid' | 'pending_stall' | 'refunded';

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
}

export interface AdminSetupStatus {
  adminClaimed: boolean;
  envPasscodeActive: boolean;
}

export interface FoodStall {
  id: string;
  name: string;
  cuisine: string;
  description: string;
  boothNumber: string;
  prepMinutes: number;
  isOpen: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuItem {
  id: string;
  stallId: string;
  stallName: string;
  name: string;
  category: MenuCategory;
  description: string;
  priceCents: number;
  prepMinutes: number;
  imageUrl: string;
  available: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
}

export interface OrderItem {
  itemId: string;
  name: string;
  stallId: string;
  stallName: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  customerName: string;
  pickupSlot: string;
  notes: string;
  items: OrderItem[];
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  status: OrderStatus;
  paymentId: string;
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  paymentStatus: PaymentStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface Payment {
  id: string;
  orderId: string;
  orderCode: string;
  userId: string;
  customerName: string;
  method: PaymentMethod;
  providerLabel: string;
  last4: string;
  amountCents: number;
  currency: 'USD';
  status: PaymentRecordStatus;
  transactionRef: string;
  createdAt?: string;
  updatedAt?: string;
}

export const FIELD_LIMITS = {
  NAME_MAX: 80,
  ITEM_NAME_MAX: 100,
  STALL_DESC_MAX: 280,
  ITEM_DESC_MAX: 260,
  NOTES_MAX: 240,
  BOOTH_MAX: 20,
  CUISINE_MAX: 50,
  MAX_ORDER_ITEMS: 20,
  SERVICE_FEE_CENTS: 150,
} as const;
