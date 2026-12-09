import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  CreditCard,
  LayoutDashboard,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DishVisual } from './DishVisual';
import { apiRequest } from '../lib/api';
import {
  DISH_IMAGE_OPTIONS,
  formatCents,
  MENU_CATEGORIES,
} from '../lib/catalogData';
import {
  FIELD_LIMITS,
  type FoodStall,
  type MenuCategory,
  type MenuItem,
  type Order,
  type OrderStatus,
  type Payment,
  type PaymentRecordStatus,
  type PaymentStatus,
} from '../types';

interface AdminDashboardProps {
  stalls: FoodStall[];
  menuItems: MenuItem[];
  onRefreshCatalog: () => Promise<void>;
}

type AdminTab = 'overview' | 'orders' | 'catalog' | 'payments';

export function AdminDashboard({
  stalls,
  menuItems,
  onRefreshCatalog,
}: AdminDashboardProps) {
  const {
    user,
    token,
    isAdmin,
    adminStatus,
    authLoading,
    authError,
    loginWithCredentials,
    claimAdminAccount,
    clearAuthError,
    logOut,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Admin auth forms
  const [adminAuthMode, setAdminAuthMode] = useState<'claim' | 'login'>('login');
  const [adminNameInput, setAdminNameInput] = useState('Admin');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [adminFormError, setAdminFormError] = useState<string | null>(null);

  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Add Stall form
  const [showAddStall, setShowAddStall] = useState(false);
  const [stallName, setStallName] = useState('');
  const [stallCuisine, setStallCuisine] = useState('');
  const [stallBooth, setStallBooth] = useState('');
  const [stallPrep, setStallPrep] = useState('10');
  const [stallDesc, setStallDesc] = useState('');
  const [savingStall, setSavingStall] = useState(false);

  // Add Menu Item form
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemStallId, setItemStallId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<MenuCategory>('Noodles & Bowls');
  const [itemPriceUsd, setItemPriceUsd] = useState('14.00');
  const [itemPrep, setItemPrep] = useState('10');
  const [itemImageUrl, setItemImageUrl] = useState(DISH_IMAGE_OPTIONS[0].url);
  const [itemDesc, setItemDesc] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminStatus.adminClaimed && !adminStatus.envPasscodeActive) {
      setAdminAuthMode('claim');
    } else {
      setAdminAuthMode('login');
    }
  }, [adminStatus.adminClaimed, adminStatus.envPasscodeActive]);

  const loadOrders = useCallback(async () => {
    if (!token || !isAdmin) return;
    try {
      const res = await apiRequest<{ orders: Order[] }>('/api/admin/orders', {
        token,
      });
      setOrders(res.orders);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to load orders.',
      );
    } finally {
      setLoadingOrders(false);
    }
  }, [token, isAdmin]);

  const loadPayments = useCallback(async () => {
    if (!token || !isAdmin) return;
    setLoadingPayments(true);
    try {
      const res = await apiRequest<{ payments: Payment[] }>(
        '/api/admin/payments',
        { token },
      );
      setPayments(res.payments);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to load payments.',
      );
    } finally {
      setLoadingPayments(false);
    }
  }, [token, isAdmin]);

  useEffect(() => {
    if (!token || !isAdmin) {
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    loadOrders();
    const timer = window.setInterval(loadOrders, 8000);
    return () => window.clearInterval(timer);
  }, [token, isAdmin, loadOrders]);

  useEffect(() => {
    if (isAdmin && token && (activeTab === 'payments' || activeTab === 'overview')) {
      loadPayments();
    }
  }, [isAdmin, token, activeTab, loadPayments]);

  const metrics = useMemo(() => {
    let revenueCents = 0;
    let activeCount = 0;
    let completedCount = 0;
    for (const o of orders) {
      if (o.status !== 'cancelled') {
        revenueCents += o.totalCents;
      }
      if (o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready') {
        activeCount += 1;
      }
      if (o.status === 'completed') {
        completedCount += 1;
      }
    }
    return {
      revenueCents,
      activeCount,
      completedCount,
      menuCount: menuItems.length,
    };
  }, [orders, menuItems]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) {
        return false;
      }
      if (
        q &&
        !o.orderCode.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFormError(null);
    clearAuthError();

    const trimmedName = adminNameInput.trim();
    if (trimmedName.length < 2) {
      setAdminFormError('Name must be at least 2 characters.');
      return;
    }
    if (adminPassInput.length < 6) {
      setAdminFormError('Password must be at least 6 characters.');
      return;
    }

    if (adminAuthMode === 'claim') {
      if (adminPassInput !== adminPassConfirm) {
        setAdminFormError('Passwords do not match.');
        return;
      }
      const claimed = await claimAdminAccount(trimmedName, adminPassInput);
      if (claimed) {
        setAdminPassInput('');
        setAdminPassConfirm('');
      }
    } else {
      const logged = await loginWithCredentials(trimmedName, adminPassInput);
      if (logged) {
        setAdminPassInput('');
      }
    }
  };

  const handleUpdateOrderStatus = async (
    order: Order,
    nextStatus: OrderStatus,
    nextPaymentStatus?: PaymentStatus,
  ) => {
    if (!token) return;
    setUpdatingOrderId(order.id);
    setAdminError(null);
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/admin/orders/${order.id}`,
        {
          method: 'PATCH',
          token,
          body: {
            status: nextStatus,
            paymentStatus: nextPaymentStatus,
          },
        },
      );
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? res.order : o)),
      );
      if (activeTab === 'payments') {
        await loadPayments();
      }
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Failed to update order status.',
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCreateStall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAdminError(null);
    if (!stallName.trim() || !stallCuisine.trim() || !stallBooth.trim()) {
      setAdminError('Please complete stall name, cuisine, and booth number.');
      return;
    }
    setSavingStall(true);
    try {
      await apiRequest('/api/admin/stalls', {
        method: 'POST',
        token,
        body: {
          name: stallName.trim(),
          cuisine: stallCuisine.trim(),
          description: stallDesc.trim(),
          boothNumber: stallBooth.trim(),
          prepMinutes: Math.max(1, Math.min(120, parseInt(stallPrep, 10) || 10)),
        },
      });
      setStallName('');
      setStallCuisine('');
      setStallBooth('');
      setStallDesc('');
      setShowAddStall(false);
      await onRefreshCatalog();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not save stall.',
      );
    } finally {
      setSavingStall(false);
    }
  };

  const handleToggleStallOpen = async (stall: FoodStall) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/stalls/${stall.id}`, {
        method: 'PATCH',
        token,
        body: { isOpen: !stall.isOpen },
      });
      await onRefreshCatalog();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not update stall.',
      );
    }
  };

  const handleCreateMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAdminError(null);
    const targetStallId = itemStallId || stalls[0]?.id;
    if (!targetStallId) {
      setAdminError('Create a stall before adding dishes.');
      return;
    }
    const priceCents = Math.round(parseFloat(itemPriceUsd) * 100);
    if (!itemName.trim() || Number.isNaN(priceCents) || priceCents < 50) {
      setAdminError('Enter a valid dish name and price ($0.50+).');
      return;
    }
    setSavingItem(true);
    try {
      await apiRequest('/api/admin/menu', {
        method: 'POST',
        token,
        body: {
          stallId: targetStallId,
          name: itemName.trim(),
          category: itemCategory,
          description: itemDesc.trim(),
          priceCents,
          prepMinutes: Math.max(1, Math.min(120, parseInt(itemPrep, 10) || 10)),
          imageUrl: itemImageUrl,
        },
      });
      setItemName('');
      setItemDesc('');
      setShowAddItem(false);
      await onRefreshCatalog();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not add menu item.',
      );
    } finally {
      setSavingItem(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAdminError('Please upload a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setAdminError('Photo file must be under 3 MB.');
      return;
    }

    setUploadingPhoto(true);
    setAdminError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ imageUrl: string }>(
        '/api/admin/upload-photo',
        {
          method: 'POST',
          token,
          body: { dataUrl },
        },
      );
      setItemImageUrl(res.imageUrl);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to upload photo.',
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleToggleItemAvailable = async (item: MenuItem) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        token,
        body: { available: !item.available },
      });
      await onRefreshCatalog();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not update availability.',
      );
    }
  };

  const handleDeleteMenuItem = async (item: MenuItem) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/menu/${item.id}`, {
        method: 'DELETE',
        token,
      });
      await onRefreshCatalog();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not delete menu item.',
      );
    }
  };

  const handleMarkPaymentStatus = async (
    payment: Payment,
    nextStatus: PaymentRecordStatus,
  ) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/payments/${payment.id}`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
      await Promise.all([loadPayments(), loadOrders()]);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Could not update payment status.',
      );
    }
  };

  // Signed-out Admin Gate (First-run Claim or Admin Log In)
  if (!user) {
    const canClaim = !adminStatus.adminClaimed && !adminStatus.envPasscodeActive;
    const displayedAuthError = adminFormError || authError;

    return (
      <main className="max-w-[520px] mx-auto px-6 py-14">
        <div className="bg-white border border-[#E5E3DE] rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#15803D] shrink-0" />
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              {adminAuthMode === 'claim' && canClaim
                ? 'Set Up Market Admin Account'
                : 'Admin Console Log In'}
            </h1>
          </div>

          <p className="text-sm text-[#52525B] leading-relaxed">
            {adminAuthMode === 'claim' && canClaim
              ? 'No administrator password has been configured yet. Create your first admin name and password below to secure the market console.'
              : 'Enter your administrator name and password to manage stalls, dishes, live kitchen queues, and payments.'}
          </p>

          {canClaim && (
            <div className="inline-flex p-1 bg-[#F3F2EF] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAdminAuthMode('claim');
                  setAdminFormError(null);
                  clearAuthError();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  adminAuthMode === 'claim'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B]'
                }`}
              >
                First-Run Setup
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminAuthMode('login');
                  setAdminFormError(null);
                  clearAuthError();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  adminAuthMode === 'login'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B]'
                }`}
              >
                Existing Admin Log In
              </button>
            </div>
          )}

          {displayedAuthError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#DC2626]">
              {displayedAuthError}
            </div>
          )}

          <form onSubmit={handleAdminAuthSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-name-input"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                Admin Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-name-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={adminNameInput}
                  onChange={(e) => setAdminNameInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E5E3DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-pass-input"
                className="block text-xs font-medium text-[#18181B] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-pass-input"
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E5E3DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>
            </div>

            {adminAuthMode === 'claim' && canClaim && (
              <div>
                <label
                  htmlFor="admin-pass-confirm"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-pass-confirm"
                    type="password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={adminPassConfirm}
                    onChange={(e) => setAdminPassConfirm(e.target.value)}
                    placeholder="Re-enter admin password"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E5E3DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 px-5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {authLoading
                ? 'Verifying...'
                : adminAuthMode === 'claim' && canClaim
                  ? 'Create Admin Account & Enter'
                  : 'Log In to Admin Console'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Signed in as non-admin Customer
  if (!isAdmin) {
    return (
      <main className="max-w-[760px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#E5E3DE] rounded-xl p-10 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-6 h-6 text-[#D97706] shrink-0" />
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              Administrator Access Required
            </h1>
          </div>
          <p className="text-sm text-[#52525B] leading-relaxed">
            You are currently logged in as{' '}
            <span className="font-medium text-[#18181B]">{user.name}</span>{' '}
            (Customer account). Log out and sign in with your administrator name
            and password to access the stall management console.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={logOut}
              className="px-4 py-2 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-lg transition-colors cursor-pointer"
            >
              Log Out & Switch to Admin
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 grid lg:grid-cols-[240px_1fr] gap-8 items-start">
      <aside className="bg-white border border-[#E5E3DE] rounded-xl p-4 space-y-1">
        <div className="px-3 py-2 mb-2 border-b border-[#E5E3DE]">
          <p className="text-xs font-medium text-[#52525B]">Market Admin</p>
          <p className="text-xs font-semibold text-[#18181B] truncate mt-0.5">
            {user.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#15803D] text-white'
              : 'text-[#52525B] hover:bg-[#F3F2EF] hover:text-[#18181B]'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
            activeTab === 'orders'
              ? 'bg-[#15803D] text-white'
              : 'text-[#52525B] hover:bg-[#F3F2EF] hover:text-[#18181B]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <ChefHat className="w-4 h-4 shrink-0" />
            <span>Live Orders</span>
          </span>
          <span className="font-mono tabular-nums text-xs">
            {metrics.activeCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
            activeTab === 'catalog'
              ? 'bg-[#15803D] text-white'
              : 'text-[#52525B] hover:bg-[#F3F2EF] hover:text-[#18181B]'
          }`}
        >
          <Store className="w-4 h-4 shrink-0" />
          <span>Stalls & Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
            activeTab === 'payments'
              ? 'bg-[#15803D] text-white'
              : 'text-[#52525B] hover:bg-[#F3F2EF] hover:text-[#18181B]'
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>Payments Ledger</span>
        </button>
      </aside>

      <main className="space-y-6 min-w-0">
        {adminError && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#DC2626]">
            {adminError}
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              Operations Overview
            </h1>

            <div className="grid sm:grid-cols-2 xl:grid-cols-4 border border-[#E5E3DE] bg-white rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E3DE]">
              <div className="p-5">
                <p className="text-xs text-[#52525B]">Gross Pre-Order Volume</p>
                <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#18181B]">
                  {formatCents(metrics.revenueCents)}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-[#52525B]">Active Kitchen Queue</p>
                <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#15803D]">
                  {metrics.activeCount}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-[#52525B]">Completed Pickups</p>
                <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#18181B]">
                  {metrics.completedCount}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-[#52525B]">Active Menu Dishes</p>
                <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#18181B]">
                  {metrics.menuCount}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E5E3DE] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E3DE] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Recent Pre-Orders
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
                >
                  Manage Queue
                </button>
              </div>

              {loadingOrders ? (
                <div className="p-6 text-xs text-[#52525B]">
                  Loading live orders...
                </div>
              ) : orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#52525B]">
                  No pre-orders placed yet. Orders appear here as soon as
                  customers submit checkout.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9F7] border-b border-[#E5E3DE] text-[#52525B]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Order</th>
                        <th className="py-3 px-4 font-medium">Customer</th>
                        <th className="py-3 px-4 font-medium">Pickup</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DE]">
                      {orders.slice(0, 6).map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#18181B]">
                            #{o.orderCode}
                          </td>
                          <td className="py-3 px-4 text-[#18181B]">
                            {o.customerName}
                          </td>
                          <td className="py-3 px-4 text-[#52525B]">
                            {o.pickupSlot}
                          </td>
                          <td className="py-3 px-4 font-medium capitalize text-[#18181B]">
                            {o.status}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right text-[#18181B]">
                            {formatCents(o.totalCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-display text-2xl font-semibold text-[#18181B]">
                Live Kitchen Queue
              </h1>
              <div className="relative w-64">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order # or customer"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E5E3DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>
            </div>

            <div className="inline-flex flex-wrap gap-1 p-1 bg-[#F3F2EF] rounded-lg">
              {(
                ['all', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                    orderStatusFilter === st
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white border border-[#E5E3DE] rounded-xl p-10 text-center text-sm text-[#52525B]">
                No orders match the selected filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white border border-[#E5E3DE] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5 text-xs text-[#52525B]">
                          <span className="font-mono tabular-nums font-semibold text-sm text-[#18181B]">
                            #{order.orderCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.pickupSlot}</span>
                        </div>
                        <p className="text-xs text-[#52525B] mt-1">
                          {order.items
                            .map((i) => `${i.quantity}× ${i.name}`)
                            .join(', ')}
                        </p>
                        {order.notes && (
                          <p className="text-xs text-[#D97706] mt-1">
                            Note: {order.notes}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="font-mono tabular-nums font-semibold text-sm text-[#18181B]">
                          {formatCents(order.totalCents)}
                        </p>
                        <p className="text-xs text-[#52525B] capitalize">
                          {order.status} ·{' '}
                          {order.paymentStatus === 'paid'
                            ? 'Paid'
                            : order.paymentStatus === 'refunded'
                              ? 'Refunded'
                              : 'Pay at Stall'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E5E3DE] flex flex-wrap items-center gap-2">
                      {order.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(order, 'preparing')
                          }
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#D97706] hover:bg-[#B45309] rounded-lg cursor-pointer"
                        >
                          Start Preparing
                        </button>
                      )}
                      {(order.status === 'confirmed' ||
                        order.status === 'preparing') && (
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() => handleUpdateOrderStatus(order, 'ready')}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer"
                        >
                          Mark Ready for Pickup
                        </button>
                      )}
                      {order.status === 'ready' && (
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(
                              order,
                              'completed',
                              order.paymentStatus === 'pay_at_stall'
                                ? 'paid'
                                : undefined,
                            )
                          }
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-lg cursor-pointer"
                        >
                          {order.paymentStatus === 'pay_at_stall'
                            ? 'Collect Payment & Complete'
                            : 'Complete Pickup'}
                        </button>
                      )}
                      {order.status !== 'completed' &&
                        order.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={updatingOrderId === order.id}
                            onClick={() =>
                              handleUpdateOrderStatus(
                                order,
                                'cancelled',
                                order.paymentStatus === 'paid'
                                  ? 'refunded'
                                  : undefined,
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            {order.paymentStatus === 'paid'
                              ? 'Cancel & Refund'
                              : 'Cancel Order'}
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'catalog' && (
          <div className="space-y-8">
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-2xl font-semibold text-[#18181B]">
                  Food Stalls
                </h1>
                <button
                  type="button"
                  onClick={() => setShowAddStall((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Food Stall</span>
                </button>
              </div>

              {showAddStall && (
                <form
                  onSubmit={handleCreateStall}
                  className="bg-white border border-[#E5E3DE] rounded-xl p-5 grid sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Stall Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.NAME_MAX}
                      value={stallName}
                      onChange={(e) => setStallName(e.target.value)}
                      placeholder="Manila Grill"
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Cuisine Type
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.CUISINE_MAX}
                      value={stallCuisine}
                      onChange={(e) => setStallCuisine(e.target.value)}
                      placeholder="Charcoal BBQ"
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Booth Number
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.BOOTH_MAX}
                      value={stallBooth}
                      onChange={(e) => setStallBooth(e.target.value)}
                      placeholder="Booth D2"
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Est. Prep (Minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={stallPrep}
                      onChange={(e) => setStallPrep(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#52525B] mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.STALL_DESC_MAX}
                      value={stallDesc}
                      onChange={(e) => setStallDesc(e.target.value)}
                      placeholder="Short description of kitchen specialty..."
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddStall(false)}
                      className="px-4 py-2 text-xs font-medium text-[#52525B] border border-[#E5E3DE] rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingStall}
                      className="px-4 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg cursor-pointer"
                    >
                      {savingStall ? 'Saving...' : 'Save Stall'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid md:grid-cols-3 gap-4">
                {stalls.map((stall) => (
                  <div
                    key={stall.id}
                    className="bg-white border border-[#E5E3DE] rounded-xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#52525B] truncate">
                        {stall.boothNumber} · {stall.cuisine}
                      </p>
                      <p className="text-sm font-semibold text-[#18181B] truncate">
                        {stall.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleStallOpen(stall)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border shrink-0 cursor-pointer ${
                        stall.isOpen
                          ? 'border-[#15803D] text-[#15803D] hover:bg-[#15803D]/5'
                          : 'border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2]'
                      }`}
                    >
                      {stall.isOpen ? 'Open' : 'Closed'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-xl font-semibold text-[#18181B]">
                  Menu Inventory
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    if (!itemStallId && stalls[0]) {
                      setItemStallId(stalls[0].id);
                    }
                    setShowAddItem((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#15803D] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Dish</span>
                </button>
              </div>

              {showAddItem && (
                <form
                  onSubmit={handleCreateMenuItem}
                  className="bg-white border border-[#E5E3DE] rounded-xl p-5 grid sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Stall
                    </label>
                    <select
                      value={itemStallId || stalls[0]?.id || ''}
                      onChange={(e) => setItemStallId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg bg-white"
                    >
                      {stalls.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Dish Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.ITEM_NAME_MAX}
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Spicy Miso Maze-men"
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">
                      Category
                    </label>
                    <select
                      value={itemCategory}
                      onChange={(e) =>
                        setItemCategory(e.target.value as MenuCategory)
                      }
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg bg-white"
                    >
                      {MENU_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">
                        Price (USD)
                      </label>
                      <input
                        type="number"
                        step="0.50"
                        min="0.50"
                        required
                        value={itemPriceUsd}
                        onChange={(e) => setItemPriceUsd(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-[#E5E3DE] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">
                        Prep (Min)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="120"
                        required
                        value={itemPrep}
                        onChange={(e) => setItemPrep(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-[#E5E3DE] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-medium text-[#52525B]">
                        Food / Drink Photo
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-[#FAF9F7] border border-[#E5E3DE] hover:border-[#18181B] rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingPhoto}
                          onChange={handlePhotoUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    <div className="grid sm:grid-cols-[140px_1fr] gap-4 items-start">
                      <div className="aspect-4/3 w-full rounded-lg overflow-hidden border border-[#E5E3DE] bg-[#F3F2EF]">
                        <DishVisual
                          imageUrl={itemImageUrl}
                          alt={itemName || 'Selected dish preview'}
                        />
                      </div>
                      <div className="space-y-2">
                        <select
                          aria-label="Food or drink photo preset"
                          value={
                            DISH_IMAGE_OPTIONS.some((o) => o.url === itemImageUrl)
                              ? itemImageUrl
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) setItemImageUrl(e.target.value);
                          }}
                          className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg bg-white"
                        >
                          {!DISH_IMAGE_OPTIONS.some(
                            (o) => o.url === itemImageUrl,
                          ) && (
                            <option value="">Custom Uploaded Photo</option>
                          )}
                          {DISH_IMAGE_OPTIONS.map((opt) => (
                            <option key={opt.url} value={opt.url}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <p className="text-xs text-[#71717A]">
                          Select a studio food or drink photograph, or upload your own JPEG, PNG, or WebP image.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#52525B] mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.ITEM_DESC_MAX}
                      value={itemDesc}
                      onChange={(e) => setItemDesc(e.target.value)}
                      placeholder="Key ingredients and preparation notes..."
                      className="w-full px-3 py-2 text-sm border border-[#E5E3DE] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddItem(false)}
                      className="px-4 py-2 text-xs font-medium text-[#52525B] border border-[#E5E3DE] rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingItem}
                      className="px-4 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg cursor-pointer"
                    >
                      {savingItem ? 'Adding...' : 'Save Dish'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-[#E5E3DE] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9F7] border-b border-[#E5E3DE] text-[#52525B]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Dish</th>
                        <th className="py-3 px-4 font-medium">Stall</th>
                        <th className="py-3 px-4 font-medium">Category</th>
                        <th className="py-3 px-4 font-medium text-right">
                          Price
                        </th>
                        <th className="py-3 px-4 font-medium">Availability</th>
                        <th className="py-3 px-4 font-medium text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DE]">
                      {menuItems.map((item) => (
                        <tr key={item.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4 font-medium text-[#18181B]">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-8 rounded overflow-hidden border border-[#E5E3DE] shrink-0">
                                <DishVisual
                                  imageUrl={item.imageUrl}
                                  alt={item.name}
                                />
                              </div>
                              <span>{item.name}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#52525B]">
                            {item.stallName}
                          </td>
                          <td className="py-3 px-4 text-[#52525B]">
                            {item.category}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right text-[#18181B]">
                            {formatCents(item.priceCents)}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleToggleItemAvailable(item)}
                              className={`font-medium cursor-pointer ${
                                item.available
                                  ? 'text-[#15803D]'
                                  : 'text-[#DC2626]'
                              }`}
                            >
                              {item.available ? 'In Stock' : 'Sold Out'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteMenuItem(item)}
                              aria-label={`Delete ${item.name}`}
                              className="p-1 text-[#71717A] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-2xl font-semibold text-[#18181B]">
                Payments Ledger
              </h1>
              <button
                type="button"
                onClick={loadPayments}
                className="px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#E5E3DE] hover:bg-[#F3F2EF] rounded-lg cursor-pointer"
              >
                Refresh Ledger
              </button>
            </div>

            <div className="bg-white border border-[#E5E3DE] rounded-xl overflow-hidden">
              {loadingPayments ? (
                <div className="p-6 text-xs text-[#52525B]">
                  Loading payments...
                </div>
              ) : payments.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#52525B]">
                  No payment transactions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9F7] border-b border-[#E5E3DE] text-[#52525B]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Reference</th>
                        <th className="py-3 px-4 font-medium">Order</th>
                        <th className="py-3 px-4 font-medium">Customer</th>
                        <th className="py-3 px-4 font-medium">Method</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">
                          Amount
                        </th>
                        <th className="py-3 px-4 font-medium text-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E3DE]">
                      {payments.map((pmt) => (
                        <tr key={pmt.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4 font-mono text-[#52525B]">
                            {pmt.transactionRef}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#18181B]">
                            #{pmt.orderCode}
                          </td>
                          <td className="py-3 px-4 text-[#18181B]">
                            {pmt.customerName}
                          </td>
                          <td className="py-3 px-4 text-[#52525B]">
                            {pmt.providerLabel}
                          </td>
                          <td className="py-3 px-4 font-medium">
                            {pmt.status === 'paid' && (
                              <span className="text-[#15803D]">Paid</span>
                            )}
                            {pmt.status === 'pending_stall' && (
                              <span className="text-[#D97706]">
                                Pending Stall
                              </span>
                            )}
                            {pmt.status === 'refunded' && (
                              <span className="text-[#DC2626]">Refunded</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right font-medium text-[#18181B]">
                            {formatCents(pmt.amountCents)}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            {pmt.status === 'pending_stall' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleMarkPaymentStatus(pmt, 'paid')
                                }
                                className="text-[#15803D] font-medium hover:underline cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                            {pmt.status === 'paid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleMarkPaymentStatus(pmt, 'refunded')
                                }
                                className="text-[#DC2626] font-medium hover:underline cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
