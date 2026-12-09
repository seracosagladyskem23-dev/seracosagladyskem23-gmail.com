import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  formatCents,
  HERO_IMAGE_PATH,
  MENU_CATEGORIES,
} from '../lib/catalogData';
import type { CartItem, FoodStall, MenuCategory, MenuItem } from '../types';
import { DishVisual } from './DishVisual';
import type { ActivePage } from './Header';

interface StorefrontProps {
  stalls: FoodStall[];
  menuItems: MenuItem[];
  catalogLoading: boolean;
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onOpenCart: () => void;
  onNavigate: (page: ActivePage, anchorId?: string) => void;
}

export function Storefront({
  stalls,
  menuItems,
  catalogLoading,
  cart,
  onAddToCart,
  onUpdateQty,
  onOpenCart,
  onNavigate,
}: StorefrontProps) {
  const { user, openAuthModal, logOut } = useAuth();
  const [selectedStallId, setSelectedStallId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | MenuCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.item.id, entry.quantity);
    }
    return map;
  }, [cart]);

  const totalCartItems = cart.reduce((sum, c) => sum + c.quantity, 0);
  const totalCartCents = cart.reduce(
    (sum, c) => sum + c.item.priceCents * c.quantity,
    0,
  );

  const openStallIds = useMemo(
    () => new Set(stalls.filter((s) => s.isOpen).map((s) => s.id)),
    [stalls],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedStallId !== 'all' && item.stallId !== selectedStallId) {
        return false;
      }
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.stallName.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [menuItems, selectedStallId, selectedCategory, searchQuery]);

  const avgPrep = useMemo(() => {
    if (stalls.length === 0) return 10;
    const sum = stalls.reduce((acc, s) => acc + s.prepMinutes, 0);
    return Math.round(sum / stalls.length);
  }, [stalls]);

  return (
    <main>
      {/* Hero Split */}
      <section className="max-w-[1280px] mx-auto px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div className="space-y-5">
              <p className="text-xs font-medium text-[#52525B] tracking-wide">
                Curated Market Hall · Same-Day Pickup
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#18181B] leading-[1.08] [text-wrap:balance]">
                Pre-order from every kitchen, pick up hot on arrival.
              </h1>
              <p className="text-base text-[#52525B] leading-relaxed max-w-md">
                Combine ramen, wood-fired skewers, banh mi, and Kyoto bakehouse
                sweets in one checkout. Skip the lunch queue and collect straight
                at the counter.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <a
                  href="#menu"
                  className="px-5 py-3 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Browse Full Menu
                </a>
                {user ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('orders')}
                    className="px-4 py-3 text-sm font-medium text-[#18181B] bg-white border border-[#E5E3DE] hover:bg-[#F3F2EF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View My Orders
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal()}
                    className="px-4 py-3 text-sm font-medium text-[#18181B] bg-white border border-[#E5E3DE] hover:bg-[#F3F2EF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sign In / Log In
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#E5E3DE] bg-[#F3F2EF]">
              <img
                src={HERO_IMAGE_PATH}
                alt="Hawker Lane open kitchen counter with bowls ready for pickup"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Hall Summary Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-[#E5E3DE] bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E5E3DE]">
          <div className="p-5">
            <p className="text-xs text-[#52525B]">Kitchen Stalls</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#18181B]">
              {stalls.filter((s) => s.isOpen).length} / {stalls.length} Open
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#52525B]">Average Prep Time</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#18181B]">
              {avgPrep} min
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#52525B]">Payment Options</p>
            <p className="mt-1 text-xl font-semibold text-[#18181B]">
              Card · Wallet · Stall
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#52525B]">Market Hall Hours</p>
            <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#18181B]">
              11:00 – 21:00
            </p>
          </div>
        </div>
      </section>

      {/* Food Stalls Directory */}
      <section
        id="stalls"
        className="max-w-[1280px] mx-auto px-6 py-12 border-t border-[#E5E3DE]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
              Active Kitchen Stalls
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Select a stall to filter its dishes below, or mix across counters.
            </p>
          </div>
          {selectedStallId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedStallId('all')}
              className="text-sm font-medium text-[#15803D] hover:underline cursor-pointer"
            >
              Show all stalls
            </button>
          )}
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {stalls.map((stall) => {
            const active = selectedStallId === stall.id;
            return (
              <button
                key={stall.id}
                type="button"
                onClick={() => {
                  setSelectedStallId(active ? 'all' : stall.id);
                  document
                    .getElementById('menu')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`text-left p-6 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-white border-[#15803D] ring-1 ring-[#15803D]'
                    : 'bg-white border-[#E5E3DE] hover:border-[#18181B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#52525B]">
                  <span>
                    {stall.boothNumber} · {stall.cuisine}
                  </span>
                  <span
                    className={`font-medium ${
                      stall.isOpen ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {stall.isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#18181B]">
                  {stall.name}
                </h3>
                <p className="mt-2 text-sm text-[#52525B] leading-relaxed line-clamp-2">
                  {stall.description}
                </p>
                <p className="mt-4 text-xs font-mono tabular-nums text-[#52525B]">
                  Est. {stall.prepMinutes} min prep
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Pre-Order Menu Grid */}
      <section
        id="menu"
        className="max-w-[1280px] mx-auto px-6 py-12 border-t border-[#E5E3DE]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
              Today&apos;s Pre-Order Menu
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Prepared fresh for your selected pickup slot.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes or stalls..."
                aria-label="Search dishes or stalls"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
              />
            </div>

            {totalCartItems > 0 && (
              <button
                type="button"
                onClick={onOpenCart}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span className="font-mono tabular-nums">
                  {totalCartItems} · {formatCents(totalCartCents)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Category & Stall Filter Tabs */}
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F3F2EF] rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              All Dishes
            </button>
            {MENU_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {stalls.length > 0 && (
            <select
              aria-label="Filter by stall"
              value={selectedStallId}
              onChange={(e) => setSelectedStallId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            >
              <option value="all">All Kitchen Stalls</option>
              {stalls.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {catalogLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-[#E5E3DE] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-4/3 bg-[#F3F2EF]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-32 bg-[#F3F2EF] rounded" />
                  <div className="h-5 w-48 bg-[#F3F2EF] rounded" />
                  <div className="h-4 w-full bg-[#F3F2EF] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center bg-white border border-[#E5E3DE] rounded-xl">
            <p className="text-base font-medium text-[#18181B]">
              No dishes match your filter
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedStallId('all');
                setSearchQuery('');
              }}
              className="mt-3 text-sm font-medium text-[#15803D] hover:underline cursor-pointer"
            >
              Reset menu filters
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredItems.map((item) => {
              const qtyInCart = cartQtyMap.get(item.id) || 0;
              const stallOpen = openStallIds.has(item.stallId);
              const canOrder = item.available && stallOpen;

              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E5E3DE] rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="aspect-4/3 w-full bg-[#F3F2EF] overflow-hidden">
                    <DishVisual imageUrl={item.imageUrl} alt={item.name} />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#52525B]">
                        <span className="truncate">
                          {item.stallName} · {item.prepMinutes} min
                        </span>
                        {!canOrder && (
                          <span className="text-[#DC2626] font-medium shrink-0">
                            {!stallOpen ? 'Stall Closed' : 'Sold Out'}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1.5 text-base font-semibold text-[#18181B] leading-snug">
                        {item.name}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#E5E3DE] flex items-center justify-between gap-3">
                      <span className="font-mono tabular-nums text-base font-semibold text-[#18181B]">
                        {formatCents(item.priceCents)}
                      </span>

                      {qtyInCart > 0 ? (
                        <div className="inline-flex items-center border border-[#15803D] rounded-lg">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            aria-label={`Remove one ${item.name}`}
                            className="p-2 text-[#15803D] hover:bg-[#15803D]/10 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-mono tabular-nums font-semibold text-[#14532D]">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            aria-label={`Add one more ${item.name}`}
                            className="p-2 text-[#15803D] hover:bg-[#15803D]/10 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canOrder}
                          onClick={() => onAddToCart(item)}
                          className="px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#15803D] disabled:bg-[#E5E3DE] disabled:text-[#71717A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {canOrder ? 'Add to Order' : 'Unavailable'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-[#E5E3DE] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52525B]">
          <div>
            <span className="font-display text-sm font-semibold text-[#18181B]">
              Hawker Lane
            </span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>Daily Market Hall Pre-Order & Counter Pickup</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              My Orders
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:text-[#18181B] cursor-pointer"
            >
              Admin Console
            </button>
            {user ? (
              <button
                type="button"
                onClick={logOut}
                className="hover:text-[#DC2626] cursor-pointer"
              >
                Log Out ({user.name})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="hover:text-[#15803D] cursor-pointer"
              >
                Sign In / Log In
              </button>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
}
