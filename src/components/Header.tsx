import { ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type ActivePage = 'storefront' | 'orders' | 'admin';

interface HeaderProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage, anchorId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
}

export function Header({
  activePage,
  onNavigate,
  cartCount,
  onOpenCart,
}: HeaderProps) {
  const { user, openAuthModal, logOut } = useAuth();

  return (
    <header className="sticky top-0 z-30 bg-[#FAF9F7]/95 backdrop-blur-sm border-b border-[#E5E3DE]">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('storefront')}
          className="font-display text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded"
        >
          Hawker Lane
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#52525B]"
        >
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'stalls')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] cursor-pointer ${
              activePage === 'storefront' ? 'text-[#18181B]' : ''
            }`}
          >
            Stalls
          </button>
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'menu')}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] cursor-pointer"
          >
            Menu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] cursor-pointer ${
              activePage === 'orders'
                ? 'text-[#15803D] underline underline-offset-4'
                : ''
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] cursor-pointer ${
              activePage === 'admin'
                ? 'text-[#15803D] underline underline-offset-4'
                : ''
            }`}
          >
            Admin
          </button>
          {user ? (
            <button
              type="button"
              onClick={logOut}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#DC2626] cursor-pointer"
            >
              Log Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#18181B] cursor-pointer"
            >
              Log In
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          {user || cartCount > 0 ? (
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Pre-Order ({cartCount})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* Mobile secondary bar (compact single row, strictly <= 15% viewport height combined) */}
      <div className="md:hidden border-t border-[#E5E3DE] px-4 py-2 flex items-center justify-between gap-2 text-xs font-medium text-[#52525B] overflow-x-auto">
        <button
          type="button"
          onClick={() => onNavigate('storefront', 'menu')}
          className="whitespace-nowrap shrink-0 px-2 py-1 text-[#18181B]"
        >
          Menu
        </button>
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="whitespace-nowrap shrink-0 px-2 py-1"
        >
          My Orders
        </button>
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="whitespace-nowrap shrink-0 px-2 py-1"
        >
          Admin
        </button>
        {user ? (
          <button
            type="button"
            onClick={logOut}
            className="whitespace-nowrap shrink-0 px-2 py-1 text-[#DC2626]"
          >
            Log Out
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="whitespace-nowrap shrink-0 px-2 py-1 text-[#15803D]"
          >
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}
