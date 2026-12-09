import type { FoodStall, MenuCategory, MenuItem } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/hero_food_hall_1796823640421.jpg';

export const DISH_IMAGE_OPTIONS: { label: string; url: string }[] = [
  {
    label: 'Tonkotsu Ramen',
    url: '/src/assets/images/dish_tonkotsu_ramen_1796823639454.jpg',
  },
  {
    label: 'Dan Dan Noodles',
    url: '/src/assets/images/dish_dan_dan_noodles_1796825681685.jpg',
  },
  {
    label: 'Crispy Gyoza',
    url: '/src/assets/images/dish_crispy_gyoza_1796823643097.jpg',
  },
  {
    label: 'Pork Katsu Sando',
    url: '/src/assets/images/dish_katsu_sando_1796825680911.jpg',
  },
  {
    label: 'Pork Belly Banh Mi',
    url: '/src/assets/images/dish_banh_mi_1796823640785.jpg',
  },
  {
    label: 'Charcoal Chicken Satay',
    url: '/src/assets/images/dish_charcoal_satay_1796823640432.jpg',
  },
  {
    label: 'Grilled Calamari Skewers',
    url: '/src/assets/images/dish_charcoal_squid_1796825681145.jpg',
  },
  {
    label: 'Matcha Basque Cheesecake',
    url: '/src/assets/images/dish_matcha_tiramisu_1796823643447.jpg',
  },
  {
    label: 'Iced Uji Matcha Latte',
    url: '/src/assets/images/drink_iced_matcha_1796825680519.jpg',
  },
  {
    label: 'Spiced Thai Iced Tea',
    url: '/src/assets/images/drink_thai_iced_tea_1796825681475.jpg',
  },
  {
    label: 'Yuzu & Shiso Fizz',
    url: '/src/assets/images/drink_yuzu_sparkler_1796825679739.jpg',
  },
];

export const MENU_CATEGORIES: MenuCategory[] = [
  'Noodles & Bowls',
  'Grill & Skewers',
  'Breads & Buns',
  'Drinks & Sweets',
];

export const PICKUP_SLOTS = [
  'ASAP (15–20 min)',
  '11:30 AM – 11:45 AM',
  '12:00 PM – 12:15 PM',
  '12:30 PM – 12:45 PM',
  '1:00 PM – 1:15 PM',
  '5:30 PM – 5:45 PM',
  '6:00 PM – 6:15 PM',
  '6:30 PM – 6:45 PM',
];

export const STARTER_STALLS: Omit<FoodStall, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'stall_kuroda_noodle',
    name: 'Kuroda Noodle Bar',
    cuisine: 'Japanese Ramen & Gyoza',
    description:
      'Eighteen-hour simmered pork bone broth, house-milled alkaline noodles, and lacy skillet dumplings.',
    boothNumber: 'Booth A1',
    prepMinutes: 12,
    isOpen: true,
  },
  {
    id: 'stall_saigon_hearth',
    name: 'Saigon Hearth',
    cuisine: 'Vietnamese & Charcoal Grill',
    description:
      'Wood-fired lemongrass skewers, crisp rice-flour baguettes, and pickled market roots.',
    boothNumber: 'Booth B4',
    prepMinutes: 10,
    isOpen: true,
  },
  {
    id: 'stall_kyoto_creamery',
    name: 'Uji & Crumb',
    cuisine: 'Bakehouse & Tea Counter',
    description:
      'Single-origin Kyoto matcha pastries, blistered Basque tarts, and cold-pressed citrus tonics.',
    boothNumber: 'Booth C2',
    prepMinutes: 6,
    isOpen: true,
  },
];

export const STARTER_MENU_ITEMS: Omit<MenuItem, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'item_tonkotsu_ramen',
    stallId: 'stall_kuroda_noodle',
    stallName: 'Kuroda Noodle Bar',
    name: 'Black Garlic Tonkotsu Ramen',
    category: 'Noodles & Bowls',
    description:
      'Rich 18-hour pork broth, torched chashu belly, marinated soft-boiled egg, scallions, and roasted black garlic oil.',
    priceCents: 1650,
    prepMinutes: 12,
    imageUrl: '/src/assets/images/dish_tonkotsu_ramen_1796823639454.jpg',
    available: true,
  },
  {
    id: 'item_dan_dan_noodles',
    stallId: 'stall_kuroda_noodle',
    stallName: 'Kuroda Noodle Bar',
    name: 'Sesame Chili Dan Dan Noodles',
    category: 'Noodles & Bowls',
    description:
      'Hand-pulled wheat noodles tossed in toasted sesame tare, crispy spiced pork, baby bok choy, and roasted chili oil.',
    priceCents: 1500,
    prepMinutes: 11,
    imageUrl: '/src/assets/images/dish_dan_dan_noodles_1796825681685.jpg',
    available: true,
  },
  {
    id: 'item_crispy_gyoza',
    stallId: 'stall_kuroda_noodle',
    stallName: 'Kuroda Noodle Bar',
    name: 'Lacy Skillet Pork Gyoza (6 pcs)',
    category: 'Noodles & Bowls',
    description:
      'Hand-pleated heritage pork and ginger dumplings seared with a crisp starch skirt and house chili crisp soy.',
    priceCents: 950,
    prepMinutes: 9,
    imageUrl: '/src/assets/images/dish_crispy_gyoza_1796823643097.jpg',
    available: true,
  },
  {
    id: 'item_katsu_sando',
    stallId: 'stall_kuroda_noodle',
    stallName: 'Kuroda Noodle Bar',
    name: 'Crispy Pork Katsu Milk-Bread Sando',
    category: 'Breads & Buns',
    description:
      'Thick golden panko-crusted pork loin cutlet layered on toasted Japanese shokupan with shredded cabbage and house glaze.',
    priceCents: 1550,
    prepMinutes: 10,
    imageUrl: '/src/assets/images/dish_katsu_sando_1796825680911.jpg',
    available: true,
  },
  {
    id: 'item_pork_banh_mi',
    stallId: 'stall_saigon_hearth',
    stallName: 'Saigon Hearth',
    name: 'Caramelized Pork Belly Banh Mi',
    category: 'Breads & Buns',
    description:
      'Crackling hearth-baked baguette layered with five-spice pork belly, pickled daikon, cucumber, cilantro, and pate.',
    priceCents: 1350,
    prepMinutes: 8,
    imageUrl: '/src/assets/images/dish_banh_mi_1796823640785.jpg',
    available: true,
  },
  {
    id: 'item_charcoal_satay',
    stallId: 'stall_saigon_hearth',
    stallName: 'Saigon Hearth',
    name: 'Charcoal Chicken Satay Platter',
    category: 'Grill & Skewers',
    description:
      'Four binchotan-grilled marinated chicken skewers with roasted peanut glaze, cucumber relish, and steamed jasmine rice.',
    priceCents: 1500,
    prepMinutes: 14,
    imageUrl: '/src/assets/images/dish_charcoal_satay_1796823640432.jpg',
    available: true,
  },
  {
    id: 'item_charcoal_squid',
    stallId: 'stall_saigon_hearth',
    stallName: 'Saigon Hearth',
    name: 'Binchotan Grilled Calamari Skewers',
    category: 'Grill & Skewers',
    description:
      'Smoky charcoal-seared squid skewers brushed with caramelized soy glaze, served with lime and chili-garlic dipping sauce.',
    priceCents: 1450,
    prepMinutes: 11,
    imageUrl: '/src/assets/images/dish_charcoal_squid_1796825681145.jpg',
    available: true,
  },
  {
    id: 'item_thai_iced_tea',
    stallId: 'stall_saigon_hearth',
    stallName: 'Saigon Hearth',
    name: 'Spiced Thai Iced Tea & Cream',
    category: 'Drinks & Sweets',
    description:
      'Slow-brewed Ceylon black tea infused with star anise and cardamom, poured over crushed ice with cold sweet cream.',
    priceCents: 550,
    prepMinutes: 3,
    imageUrl: '/src/assets/images/drink_thai_iced_tea_1796825681475.jpg',
    available: true,
  },
  {
    id: 'item_matcha_basque',
    stallId: 'stall_kyoto_creamery',
    stallName: 'Uji & Crumb',
    name: 'Uji Matcha Burnt Basque Slice',
    category: 'Drinks & Sweets',
    description:
      'Custardy caramelized cheesecake dusted generously with ceremonial stone-milled Uji green tea.',
    priceCents: 850,
    prepMinutes: 5,
    imageUrl: '/src/assets/images/dish_matcha_tiramisu_1796823643447.jpg',
    available: true,
  },
  {
    id: 'item_iced_matcha',
    stallId: 'stall_kyoto_creamery',
    stallName: 'Uji & Crumb',
    name: 'Ceremonial Iced Uji Matcha Latte',
    category: 'Drinks & Sweets',
    description:
      'Hand-whisked first-harvest Uji green tea layered over chilled oat milk and crystal ice cubes.',
    priceCents: 650,
    prepMinutes: 4,
    imageUrl: '/src/assets/images/drink_iced_matcha_1796825680519.jpg',
    available: true,
  },
  {
    id: 'item_yuzu_sparkler',
    stallId: 'stall_kyoto_creamery',
    stallName: 'Uji & Crumb',
    name: 'Cold-Pressed Yuzu & Shiso Fizz',
    category: 'Drinks & Sweets',
    description:
      'Bright Kochi yuzu juice, wildflower honey, bruised red shiso leaf, and crisp mineral sparkling water over clear ice.',
    priceCents: 600,
    prepMinutes: 4,
    imageUrl: '/src/assets/images/drink_yuzu_sparkler_1796825679739.jpg',
    available: true,
  },
];

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function detectCardBrand(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

export function isValidCardDigits(digits: string): boolean {
  if (digits.length < 13 || digits.length > 16) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function generateOrderCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `HL-${suffix}`;
}
