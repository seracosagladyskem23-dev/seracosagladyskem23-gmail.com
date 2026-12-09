import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Receipt, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatCents } from '../lib/catalogData';
import type { Order, OrderStatus } from '../types';

interface MyOrdersViewProps {
  onBackToMenu: () => void;
}

const ORDER_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready for Pickup' },
  { key: 'completed', label: 'Picked Up' },
];

function formatDateLabel(iso?: string): string {
  if (!iso) return 'Just now';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Just now';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function statusDisplay(status: OrderStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'confirmed':
      return { label: 'Confirmed', colorClass: 'text-[#15803D]' };
    case 'preparing':
      return { label: 'Preparing in Kitchen', colorClass: 'text-[#D97706]' };
    case 'ready':
      return { label: 'Ready at Counter', colorClass: 'text-[#15803D]' };
    case 'completed':
      return { label: 'Completed', colorClass: 'text-[#52525B]' };
    case 'cancelled':
      return { label: 'Cancelled', colorClass: 'text-[#DC2626]' };
  }
}

export function MyOrdersView({ onBackToMenu }: MyOrdersViewProps) {
  const { user, token, openAuthModal } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ orders: Order[] }>('/api/orders', { token });
      setOrders(res.orders);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!user || !token) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadOrders();
    const timer = window.setInterval(loadOrders, 8000);
    return () => window.clearInterval(timer);
  }, [user, token, loadOrders]);

  const handleCancelOrder = async (order: Order) => {
    if (order.status !== 'confirmed' || !token) return;
    setCancellingId(order.id);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/${order.id}/cancel`,
        { method: 'POST', token },
      );
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? res.order : o)),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <main className="max-w-[960px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#E5E3DE] rounded-xl p-10 text-center space-y-4">
          <h1 className="font-display text-3xl font-semibold text-[#18181B]">
            Log in to view your pre-orders
          </h1>
          <p className="text-sm text-[#52525B] max-w-md mx-auto">
            Track real-time kitchen preparation, view payment receipts, and
            access your pickup codes after logging in with your name and password.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('Log in to access your order history.')}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer"
            >
              Sign In / Log In
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              className="px-5 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-[#E5E3DE] hover:bg-[#F3F2EF] rounded-lg transition-colors cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1040px] mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#18181B] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Menu</span>
          </button>
          <h1 className="font-display text-3xl font-semibold text-[#18181B]">
            My Pre-Orders
          </h1>
          <p className="text-sm text-[#52525B] mt-1">
            Signed in as {user.name} · Live kitchen status updates
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#DC2626]">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 bg-white border border-[#E5E3DE] rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E5E3DE] rounded-xl p-12 text-center space-y-3">
          <Receipt className="w-8 h-8 text-[#71717A] mx-auto" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-semibold text-[#18181B]">
            No pre-orders yet
          </h2>
          <p className="text-sm text-[#52525B] max-w-sm mx-auto">
            Choose dishes from Kuroda Noodle Bar, Saigon Hearth, or Uji & Crumb
            to schedule your first pickup.
          </p>
          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer"
          >
            Explore Stalls & Menu
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const st = statusDisplay(order.status);
            const activeStepIdx = ORDER_STEPS.findIndex(
              (s) => s.key === order.status,
            );

            return (
              <section
                key={order.id}
                className="bg-white border border-[#E5E3DE] rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E3DE]">
                  <div>
                    <div className="flex items-center gap-3 text-xs text-[#52525B]">
                      <span className="font-mono tabular-nums font-semibold text-[#18181B]">
                        #{order.orderCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateLabel(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${st.colorClass}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-[#18181B]">
                      Pickup Window: {order.pickupSlot}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#18181B]">
                      {formatCents(order.totalCents)}
                    </p>
                    <p className="text-xs text-[#52525B]">
                      {order.paymentLabel} ·{' '}
                      {order.paymentStatus === 'paid'
                        ? 'Paid'
                        : order.paymentStatus === 'refunded'
                          ? 'Refunded'
                          : 'Pay at Stall'}
                    </p>
                  </div>
                </div>

                {order.status !== 'cancelled' ? (
                  <div className="grid grid-cols-4 gap-2">
                    {ORDER_STEPS.map((step, idx) => {
                      const done = idx <= activeStepIdx;
                      return (
                        <div key={step.key} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? 'bg-[#15803D]' : 'bg-[#E5E3DE]'
                            }`}
                          />
                          <div className="flex items-center gap-1 text-xs">
                            {done ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                done
                                  ? 'font-medium text-[#18181B]'
                                  : 'text-[#71717A]'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[#DC2626]">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>This pre-order was cancelled.</span>
                  </div>
                )}

                <ul className="divide-y divide-[#E5E3DE] text-sm">
                  {order.items.map((item) => (
                    <li
                      key={`${order.id}-${item.itemId}`}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <span className="font-mono tabular-nums font-medium text-[#18181B] mr-2">
                          {item.quantity}×
                        </span>
                        <span className="text-[#18181B]">{item.name}</span>
                        <span className="text-xs text-[#52525B] ml-2">
                          ({item.stallName})
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[#18181B]">
                        {formatCents(item.unitPriceCents * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.notes && (
                  <p className="text-xs text-[#52525B] bg-[#FAF9F7] border border-[#E5E3DE] rounded-lg px-3 py-2">
                    Kitchen Note: {order.notes}
                  </p>
                )}

                {order.status === 'confirmed' && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={cancellingId === order.id}
                      onClick={() => handleCancelOrder(order)}
                      className="px-3.5 py-2 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                    >
                      {cancellingId === order.id
                        ? 'Cancelling...'
                        : 'Cancel Pre-Order'}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
