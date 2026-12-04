import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  UtensilsCrossed,
  ClipboardList,
  ShieldCheck,
  LogIn,
  LogOut,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from './Toast';

export function Navbar() {
  const { user, logout } = useAuth();
  const { totalItems, setDrawerOpen } = useCart();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    showToast('Anda telah keluar dari akun.', 'info');
    navigate('/');
  };

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <>
      {/* Desktop & Mobile Top Bar */}
      <header className="sticky top-0 z-30 h-12 md:h-16 bg-[#111214]/90 backdrop-blur-md border-b border-stone-800/80">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="font-display text-lg md:text-xl font-bold tracking-tight text-[#F5F2EB] hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            Angkringan Mamakoe
          </Link>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <Link
              to="/"
              className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                isActive('/')
                  ? 'text-amber-400 border-amber-400'
                  : 'text-stone-300 border-transparent hover:text-[#F5F2EB]'
              }`}
            >
              Menu
            </Link>
            <Link
              to="/orders"
              className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                isActive('/orders')
                  ? 'text-amber-400 border-amber-400'
                  : 'text-stone-300 border-transparent hover:text-[#F5F2EB]'
              }`}
            >
              Riwayat Pesanan
            </Link>
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  isActive('/admin')
                    ? 'text-amber-400 border-amber-400'
                    : 'text-stone-300 border-transparent hover:text-[#F5F2EB]'
                }`}
              >
                Kelola Toko
              </Link>
            )}
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="whitespace-nowrap shrink-0 text-stone-400 hover:text-red-300 transition-colors py-1 cursor-pointer"
              >
                Keluar ({user.full_name.split(' ')[0]})
              </button>
            ) : (
              <Link
                to="/login"
                className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  isActive('/login') || isActive('/register')
                    ? 'text-amber-400 border-amber-400'
                    : 'text-stone-300 border-transparent hover:text-[#F5F2EB]'
                }`}
              >
                Masuk
              </Link>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 md:px-4 md:py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#111214] text-xs md:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] md:min-h-[40px]"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Keranjang</span>
              <span className="tabular-nums font-mono font-semibold">
                ({totalItems})
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Navigasi bawah seluler"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-[#181A1F]/95 backdrop-blur-md border-t border-stone-800"
      >
        <div
          className={`grid h-full max-w-md mx-auto ${
            user?.role === 'admin' ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <Link
            to="/"
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              isActive('/') ? 'text-amber-400' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">Menu</span>
          </Link>

          <Link
            to="/orders"
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              isActive('/orders') ? 'text-amber-400' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">Pesanan</span>
          </Link>

          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                isActive('/admin') ? 'text-amber-400' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">Kelola</span>
            </Link>
          )}

          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-col items-center justify-center min-h-[44px] text-stone-400 hover:text-red-300 transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">Keluar</span>
            </button>
          ) : (
            <Link
              to="/login"
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                isActive('/login') || isActive('/register')
                  ? 'text-amber-400'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <LogIn className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">Masuk</span>
            </Link>
          )}
        </div>
      </nav>
    </>
  );
}
