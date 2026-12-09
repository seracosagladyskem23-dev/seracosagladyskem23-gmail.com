import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActivePage } from './components/Header';
import { MyOrdersView } from './components/MyOrdersView';
import { Storefront } from './components/Storefront';
import { AuthProvider } from './context/AuthContext';
import { apiRequest } from './lib/api';
import { STARTER_MENU_ITEMS, STARTER_STALLS } from './lib/catalogData';
import { FIELD_LIMITS, type CartItem, type FoodStall, type MenuItem } from './types';

const CART_STORAGE_KEY = 'hawker_lane_cart_v1';

function HawkerLaneShell() {
  const [activePage, setActivePage] = useState<ActivePage>('storefront');
  const [cartOpen, setCartOpen] = useState(false);

  const [stalls, setStalls] = useState<FoodStall[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as CartItem[];
      }
    } catch {
      // Ignore invalid localStorage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const res = await apiRequest<{ stalls: FoodStall[]; menuItems: MenuItem[] }>(
        '/api/catalog',
      );
      setStalls(res.stalls);
      setMenuItems(res.menuItems);
    } catch {
      setStalls(STARTER_STALLS);
      setMenuItems(STARTER_MENU_ITEMS);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleNavigate = useCallback((page: ActivePage, anchorId?: string) => {
    setActivePage(page);
    if (anchorId) {
      setTimeout(() => {
        document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleAddToCart = useCallback((item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.item.id === item.id
            ? { ...c, quantity: Math.min(50, c.quantity + 1) }
            : c,
        );
      }
      if (prev.length >= FIELD_LIMITS.MAX_ORDER_ITEMS) {
        return prev;
      }
      return [...prev, { item, quantity: 1 }];
    });
  }, []);

  const handleUpdateQty = useCallback((itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.item.id === itemId
            ? { ...c, quantity: Math.min(50, c.quantity + delta) }
            : c,
        )
        .filter((c) => c.quantity > 0),
    );
  }, []);

  const handleRemoveItem = useCallback((itemId: string) => {
    setCart((prev) => prev.filter((c) => c.item.id !== itemId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#18181B]">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      {activePage === 'storefront' && (
        <Storefront
          stalls={stalls}
          menuItems={menuItems}
          catalogLoading={catalogLoading}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
          onOpenCart={() => setCartOpen(true)}
          onNavigate={handleNavigate}
        />
      )}

      {activePage === 'orders' && (
        <MyOrdersView onBackToMenu={() => handleNavigate('storefront', 'menu')} />
      )}

      {activePage === 'admin' && (
        <AdminDashboard
          stalls={stalls}
          menuItems={menuItems}
          onRefreshCatalog={loadCatalog}
        />
      )}

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onGoToOrders={() => handleNavigate('orders')}
      />

      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <HawkerLaneShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
