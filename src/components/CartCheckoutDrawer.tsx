import { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  detectCardBrand,
  formatCardInput,
  formatCents,
  isValidCardDigits,
  PICKUP_SLOTS,
} from '../lib/catalogData';
import {
  FIELD_LIMITS,
  type CartItem,
  type Order,
  type PaymentMethod,
} from '../types';
import { DishVisual } from './DishVisual';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onGoToOrders: () => void;
}

type DrawerStep = 'bag' | 'payment' | 'receipt';

interface ReceiptSummary {
  orderId: string;
  orderCode: string;
  pickupSlot: string;
  totalCents: number;
  paymentLabel: string;
  paymentStatus: 'paid' | 'pay_at_stall';
  transactionRef: string;
  stalls: string[];
}

export function CartCheckoutDrawer({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onGoToOrders,
}: CartCheckoutDrawerProps) {
  const { user, token, openAuthModal } = useAuth();
  const [step, setStep] = useState<DrawerStep>('bag');
  const [pickupSlot, setPickupSlot] = useState<string>(PICKUP_SLOTS[0]);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');

  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [walletProvider, setWalletProvider] = useState('Apple Pay');
  const [walletRef, setWalletRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptSummary | null>(null);

  if (!open) return null;

  const subtotalCents = cart.reduce(
    (sum, entry) => sum + entry.item.priceCents * entry.quantity,
    0,
  );
  const feeCents = cart.length > 0 ? FIELD_LIMITS.SERVICE_FEE_CENTS : 0;
  const totalCents = subtotalCents + feeCents;

  const handleClose = () => {
    if (step === 'receipt') {
      setStep('bag');
      setReceipt(null);
    }
    setErrorMsg(null);
    onClose();
  };

  const handleProceedToPayment = () => {
    setErrorMsg(null);
    if (cart.length === 0) return;
    if (!user || !token) {
      openAuthModal('Log in or sign up with your name and password to pay and reserve your pickup.');
      return;
    }
    if (!cardName && user.name) {
      setCardName(user.name.slice(0, 80));
    }
    setStep('payment');
  };

  const fillTestCard = () => {
    setCardName(user?.name || 'Market Guest');
    setCardNumber('4242 4242 4242 4242');
    setCardExpiry('08/28');
    setCardCvc('424');
    setErrorMsg(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user || !token) {
      openAuthModal('Please log in before completing payment.');
      return;
    }

    if (cart.length === 0 || cart.length > FIELD_LIMITS.MAX_ORDER_ITEMS) {
      setErrorMsg('Your pre-order must contain between 1 and 20 items.');
      return;
    }

    let providerLabel = '';
    let last4 = '';

    if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (!cardName.trim()) {
        setErrorMsg('Enter the cardholder name.');
        return;
      }
      if (!isValidCardDigits(digits)) {
        setErrorMsg('Enter a valid 13–16 digit card number.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setErrorMsg('Enter expiry as MM/YY.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc.trim())) {
        setErrorMsg('Enter a valid 3 or 4 digit CVC.');
        return;
      }
      const brand = detectCardBrand(digits);
      last4 = digits.slice(-4);
      providerLabel = `${brand} ending ${last4}`;
    } else if (paymentMethod === 'wallet') {
      last4 = walletRef.replace(/\D/g, '').slice(-4) || '0000';
      providerLabel = walletProvider;
    } else {
      last4 = '0000';
      providerLabel = 'Pay at Stall';
    }

    setSubmitting(true);

    try {
      const res = await apiRequest<{ order: Order; transactionRef: string }>(
        '/api/orders',
        {
          method: 'POST',
          token,
          body: {
            items: cart.map((c) => ({
              itemId: c.item.id,
              quantity: c.quantity,
            })),
            pickupSlot,
            notes: notes.trim(),
            paymentMethod,
            paymentLabel: providerLabel,
            last4,
          },
        },
      );

      const uniqueStalls = Array.from(
        new Set(res.order.items.map((item) => item.stallName)),
      );

      setReceipt({
        orderId: res.order.id,
        orderCode: res.order.orderCode,
        pickupSlot: res.order.pickupSlot,
        totalCents: res.order.totalCents,
        paymentLabel: res.order.paymentLabel,
        paymentStatus: res.order.paymentStatus === 'paid' ? 'paid' : 'pay_at_stall',
        transactionRef: res.transactionRef,
        stalls: uniqueStalls,
      });

      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setNotes('');
      onClearCart();
      setStep('receipt');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not complete payment. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-[#E5E3DE] flex flex-col">
        <div className="px-6 py-5 border-b border-[#E5E3DE] flex items-center justify-between gap-4">
          <div>
            <h2
              id="drawer-title"
              className="font-display text-xl font-semibold text-[#18181B]"
            >
              {step === 'bag' && 'Pre-Order Bag'}
              {step === 'payment' && 'Payment & Confirmation'}
              {step === 'receipt' && 'Order Confirmed'}
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              {step === 'bag' &&
                (cart.length === 0
                  ? 'Select dishes from any food stall'
                  : `${cart.reduce((s, c) => s + c.quantity, 0)} items across stalls`)}
              {step === 'payment' && `Pickup: ${pickupSlot}`}
              {step === 'receipt' && 'Your kitchen ticket has been sent'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close pre-order drawer"
            className="p-2 text-[#71717A] hover:text-[#18181B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'bag' && (
            <>
              {cart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <p className="text-base font-medium text-[#18181B]">
                    Your pre-order bag is empty
                  </p>
                  <p className="text-sm text-[#52525B] max-w-xs mx-auto">
                    Add bowls, skewers, sandwiches, or drinks from our stalls to
                    reserve a pickup time.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <ul className="divide-y divide-[#E5E3DE]">
                    {cart.map(({ item, quantity }) => (
                      <li key={item.id} className="py-4 first:pt-0 flex gap-4">
                        <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#E5E3DE] shrink-0">
                          <DishVisual imageUrl={item.imageUrl} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-[#52525B] truncate">
                            {item.stallName}
                          </p>
                          <p className="text-sm font-semibold text-[#18181B] truncate">
                            {item.name}
                          </p>
                          <p className="text-sm font-mono tabular-nums text-[#18181B] mt-1">
                            {formatCents(item.priceCents * quantity)}
                          </p>
                        </div>
                        <div className="flex flex-col items-end justify-between shrink-0">
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-[#71717A] hover:text-[#DC2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <div className="inline-flex items-center border border-[#E5E3DE] rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, -1)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="p-1.5 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-mono tabular-nums font-medium text-[#18181B]">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, 1)}
                              aria-label={`Increase quantity of ${item.name}`}
                              className="p-1.5 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-4 pt-4 border-t border-[#E5E3DE]">
                    <div>
                      <label
                        htmlFor="pickup-slot"
                        className="block text-xs font-medium text-[#18181B] mb-1.5"
                      >
                        Pickup Window
                      </label>
                      <select
                        id="pickup-slot"
                        value={pickupSlot}
                        onChange={(e) => setPickupSlot(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      >
                        {PICKUP_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="order-notes"
                        className="block text-xs font-medium text-[#18181B] mb-1.5"
                      >
                        Kitchen & Allergy Notes (Optional)
                      </label>
                      <textarea
                        id="order-notes"
                        rows={2}
                        maxLength={FIELD_LIMITS.NOTES_MAX}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="No peanuts, extra chili crisp on side..."
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'payment' && (
            <form id="payment-form" onSubmit={handleSubmitOrder} className="space-y-6">
              <div>
                <p className="text-xs font-medium text-[#18181B] mb-2.5">
                  Select Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'border-[#15803D] bg-[#15803D]/5 text-[#14532D]'
                        : 'border-[#E5E3DE] text-[#52525B] hover:border-[#18181B]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wallet')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      paymentMethod === 'wallet'
                        ? 'border-[#15803D] bg-[#15803D]/5 text-[#14532D]'
                        : 'border-[#E5E3DE] text-[#52525B] hover:border-[#18181B]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>E-Wallet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash_at_stall')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      paymentMethod === 'cash_at_stall'
                        ? 'border-[#15803D] bg-[#15803D]/5 text-[#14532D]'
                        : 'border-[#E5E3DE] text-[#52525B] hover:border-[#18181B]'
                    }`}
                  >
                    <Store className="w-4 h-4" />
                    <span>Pay at Stall</span>
                  </button>
                </div>
              </div>

              {paymentMethod === 'card' && (
                <div className="space-y-4 p-4 bg-[#FAF9F7] border border-[#E5E3DE] rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#18181B]">
                      Card Details
                    </span>
                    <button
                      type="button"
                      onClick={fillTestCard}
                      className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
                    >
                      Fill sample test card
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="card-name"
                      className="block text-xs text-[#52525B] mb-1"
                    >
                      Cardholder Name
                    </label>
                    <input
                      id="card-name"
                      type="text"
                      required
                      maxLength={80}
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-number"
                      className="block text-xs text-[#52525B] mb-1"
                    >
                      Card Number
                    </label>
                    <input
                      id="card-number"
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="card-expiry"
                        className="block text-xs text-[#52525B] mb-1"
                      >
                        Expiry (MM/YY)
                      </label>
                      <input
                        id="card-expiry"
                        type="text"
                        required
                        maxLength={5}
                        value={cardExpiry}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^\d/]/g, '');
                          if (v.length === 2 && !v.includes('/') && cardExpiry.length === 1) {
                            setCardExpiry(`${v}/`);
                          } else {
                            setCardExpiry(v.slice(0, 5));
                          }
                        }}
                        placeholder="08/28"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="card-cvc"
                        className="block text-xs text-[#52525B] mb-1"
                      >
                        Security Code
                      </label>
                      <input
                        id="card-cvc"
                        type="password"
                        inputMode="numeric"
                        required
                        maxLength={4}
                        value={cardCvc}
                        onChange={(e) =>
                          setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="424"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#52525B]">
                    <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span>Only masked last 4 digits are saved to your receipt.</span>
                  </div>
                </div>
              )}

              {paymentMethod === 'wallet' && (
                <div className="space-y-4 p-4 bg-[#FAF9F7] border border-[#E5E3DE] rounded-xl">
                  <div>
                    <label
                      htmlFor="wallet-provider"
                      className="block text-xs text-[#52525B] mb-1"
                    >
                      Digital Wallet Provider
                    </label>
                    <select
                      id="wallet-provider"
                      value={walletProvider}
                      onChange={(e) => setWalletProvider(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    >
                      <option value="Apple Pay">Apple Pay</option>
                      <option value="Google Pay">Google Pay</option>
                      <option value="GCash">GCash</option>
                      <option value="Maya">Maya</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="wallet-ref"
                      className="block text-xs text-[#52525B] mb-1"
                    >
                      Account Phone or Handle (Optional)
                    </label>
                    <input
                      id="wallet-ref"
                      type="text"
                      maxLength={32}
                      value={walletRef}
                      onChange={(e) => setWalletRef(e.target.value)}
                      placeholder="+1 555 0194"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E3DE] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'cash_at_stall' && (
                <div className="p-4 bg-[#FAF9F7] border border-[#E5E3DE] rounded-xl space-y-2">
                  <p className="text-sm font-medium text-[#18181B]">
                    Reserve now, pay at pickup counter
                  </p>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    Your order enters the kitchen prep queue immediately. Show
                    your pickup code at the stall counter and settle{' '}
                    <span className="font-mono font-medium text-[#18181B]">
                      {formatCents(totalCents)}
                    </span>{' '}
                    in cash or tap-to-pay upon collection.
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#DC2626]">
                  {errorMsg}
                </div>
              )}
            </form>
          )}

          {step === 'receipt' && receipt && (
            <div className="py-4 space-y-6">
              <div className="p-6 bg-[#FAF9F7] border border-[#E5E3DE] rounded-xl space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-[#15803D]">
                      Pre-Order Confirmed
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#18181B] font-mono tabular-nums">
                      #{receipt.orderCode}
                    </h3>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-y-3 gap-x-4 pt-4 border-t border-[#E5E3DE] text-xs">
                  <div>
                    <dt className="text-[#52525B]">Pickup Window</dt>
                    <dd className="font-medium text-[#18181B] mt-0.5">
                      {receipt.pickupSlot}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#52525B]">Payment</dt>
                    <dd className="font-medium text-[#18181B] mt-0.5">
                      {receipt.paymentLabel} ·{' '}
                      {receipt.paymentStatus === 'paid'
                        ? 'Paid'
                        : 'Pay at Stall'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#52525B]">Total Charged</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#18181B] mt-0.5">
                      {formatCents(receipt.totalCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#52525B]">Transaction Ref</dt>
                    <dd className="font-mono text-[#18181B] mt-0.5 truncate">
                      {receipt.transactionRef}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#52525B]">Pickup Stalls</dt>
                    <dd className="font-medium text-[#18181B] mt-0.5">
                      {receipt.stalls.join(' · ')}
                    </dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onGoToOrders();
                }}
                className="w-full py-3 px-4 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer"
              >
                Track Live Order Status
              </button>
            </div>
          )}
        </div>

        {step !== 'receipt' && cart.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E5E3DE] bg-[#FAF9F7] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCents(subtotalCents)}
                </span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>Hall Pre-Order Fee</span>
                <span className="font-mono tabular-nums">
                  {formatCents(feeCents)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#18181B] pt-2 border-t border-[#E5E3DE]">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCents(totalCents)}
                </span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={handleProceedToPayment}
                className="w-full py-3 px-5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer"
              >
                {user ? 'Continue to Payment' : 'Sign In & Continue to Payment'}
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('bag');
                  }}
                  className="px-4 py-3 text-sm font-medium text-[#18181B] bg-white border border-[#E5E3DE] hover:bg-[#F3F2EF] rounded-lg transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="payment-form"
                  disabled={submitting}
                  className="flex-1 py-3 px-5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Processing...'
                    : paymentMethod === 'cash_at_stall'
                      ? `Confirm Reservation · ${formatCents(totalCents)}`
                      : `Pay ${formatCents(totalCents)} & Place Order`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
