import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Minus,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  ArrowDown,
} from 'lucide-react';
import { fetchMenus } from '../services/api';
import { useCart } from '../context/CartContext';
import { useToast } from '../components/Toast';
import { MenuVisual } from '../components/MenuVisual';
import { HERO_BANNER_IMAGE, formatRupiah, type MenuCategory, type MenuItem } from '../types';

type FilterCategory = 'Semua' | MenuCategory;

interface HomePageProps {
  refreshSignal?: number;
}

export function HomePage({ refreshSignal = 0 }: HomePageProps) {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<FilterCategory>('Semua');

  const { addItem, updateQuantity, getQuantity, totalItems, totalAmount, setDrawerOpen } = useCart();
  const { showToast } = useToast();

  const loadMenus = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMenus();
      setMenus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar menu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMenus();
  }, [refreshSignal]);

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menus.filter((m) => {
      const matchCategory = activeCategory === 'Semua' || m.category === activeCategory;
      const matchQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [menus, searchQuery, activeCategory]);

  const handleQuickAdd = (menu: MenuItem) => {
    addItem(menu);
    showToast(`${menu.name} ditambahkan ke keranjang.`, 'success');
  };

  return (
    <div className="pb-24 md:pb-12">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 md:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch rounded-2xl border border-stone-800/90 bg-[#181A1F] overflow-hidden">
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs sm:text-sm text-amber-400 font-medium tracking-wide mb-3">
                Buka Setiap Malam · 17.30 – 01.00 WIB
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold leading-[1.12] tracking-tight text-[#F5F2EB] text-balance">
                Bara Arang, Sate Kecap, &amp; Kopi Malam Tanpa Buru-buru.
              </h1>
              <p className="mt-4 text-sm sm:text-base text-stone-300 leading-relaxed max-w-xl">
                Pesan langsung dari meja lesehan atau bungkus bawa pulang. Pilihan sate bakaran,
                nasi bakar daun pisang, hingga minuman dingin khas Angkringan Mamakoe.
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href="#katalog"
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm transition-colors"
              >
                Lihat Daftar Menu
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </a>
              <Link
                to="/orders"
                className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl border border-stone-700 hover:border-stone-500 text-stone-200 font-medium text-sm transition-colors"
              >
                Lacak Pesanan
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[220px] sm:min-h-[280px] lg:min-h-[360px]">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Suasana malam gerobak Angkringan Mamakoe dengan lampu hangat dan bara arang"
              referrerPolicy="no-referrer"
              className="w-full h-full lg:h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#181A1F] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#181A1F]/80 lg:via-transparent"
            />
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <section id="katalog" className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 md:mt-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-800/80">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB]">
              Menu Angkringan Mamakoe
            </h2>
            <p className="text-sm text-stone-400 mt-1">
              Stok diperbarui langsung setiap kali pesanan dibuat.
            </p>
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sate, nasi bakar, es..."
                aria-label="Cari menu"
                className="w-full sm:w-64 min-h-[44px] rounded-xl bg-[#181A1F] border border-stone-700/80 focus:border-amber-500 focus:outline-none pl-10 pr-4 text-sm text-[#F5F2EB] placeholder:text-stone-500"
              />
            </div>

            <div
              role="group"
              aria-label="Filter kategori menu"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#181A1F] border border-stone-800"
            >
              {(['Semua', 'Makanan', 'Minuman/Es'] as FilterCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`flex-1 sm:flex-initial min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeCategory === cat
                      ? 'bg-amber-500 text-[#111214]'
                      : 'text-stone-300 hover:text-[#F5F2EB]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadMenus}
              disabled={loading}
              aria-label="Muat Ulang Menu"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-stone-700/80 hover:border-amber-500 bg-[#181A1F] text-xs font-medium text-stone-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Muat Ulang Menu</span>
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-stone-800 bg-[#181A1F] overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-stone-800/70" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-stone-800 rounded" />
                  <div className="h-5 w-44 bg-stone-800 rounded" />
                  <div className="h-4 w-full bg-stone-800 rounded" />
                  <div className="h-10 w-full bg-stone-800 rounded-xl mt-4" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="mt-8 rounded-2xl border border-red-500/30 bg-[#181A1F] p-8 text-center">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-medium text-red-200 mb-4">{error}</p>
            <button
              type="button"
              onClick={loadMenus}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Muat Ulang Menu
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredMenus.length === 0 && (
          <div className="mt-8 rounded-2xl border border-stone-800 bg-[#181A1F] p-10 text-center">
            <p className="text-base font-semibold text-[#F5F2EB]">
              {menus.length === 0 ? 'Belum ada menu tersimpan di database' : 'Menu tidak ditemukan'}
            </p>
            <p className="text-sm text-stone-400 mt-1 mb-5">
              {menus.length === 0
                ? 'Pastikan tabel menus sudah terisi atau tekan Muat Ulang Menu untuk memeriksa ulang.'
                : 'Coba hapus kata kunci pencarian atau pilih kategori "Semua".'}
            </p>
            {menus.length === 0 ? (
              <button
                type="button"
                onClick={loadMenus}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Muat Ulang Menu
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('Semua');
                }}
                className="px-4 py-2 rounded-xl border border-stone-700 hover:border-amber-500 text-sm text-stone-200 cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        )}

        {/* Menu Grid */}
        {!loading && !error && filteredMenus.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
            {filteredMenus.map((menu) => {
              const qtyInCart = getQuantity(menu.id);
              const outOfStock = !menu.is_available || menu.stock <= 0;

              return (
                <article
                  key={menu.id}
                  className="group rounded-2xl border border-stone-800/90 bg-[#181A1F] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-stone-700"
                >
                  <MenuVisual
                    src={menu.image_url}
                    alt={menu.name}
                    category={menu.category}
                    className="aspect-[4/3] w-full"
                  />

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-stone-400">
                        <span>{menu.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`tabular-nums ${
                            outOfStock
                              ? 'text-red-400 font-medium'
                              : menu.stock <= 10
                                ? 'text-amber-400 font-medium'
                                : 'text-stone-400'
                          }`}
                        >
                          {outOfStock ? 'Stok Habis' : `Stok ${menu.stock}`}
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-bold text-[#F5F2EB] mt-1.5">
                        {menu.name}
                      </h3>

                      <p className="text-sm text-stone-400 leading-relaxed mt-1.5 line-clamp-2">
                        {menu.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-stone-800/80">
                      <span className="font-mono text-base font-bold tabular-nums text-amber-400">
                        {formatRupiah(menu.price)}
                      </span>

                      {qtyInCart > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(menu.id, qtyInCart - 1)}
                            aria-label={`Kurangi ${menu.name}`}
                            className="w-10 h-10 rounded-xl border border-stone-700 bg-[#111214] hover:border-amber-500 text-stone-200 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-7 text-center font-mono text-sm font-bold tabular-nums">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(menu.id, qtyInCart + 1)}
                            disabled={qtyInCart >= menu.stock}
                            aria-label={`Tambah ${menu.name}`}
                            className="w-10 h-10 rounded-xl border border-stone-700 bg-[#111214] hover:border-amber-500 disabled:opacity-40 text-stone-200 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleQuickAdd(menu)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500 text-[#111214] font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          {outOfStock ? 'Habis' : 'Pesan'}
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

      {/* Floating Cart Bar on Mobile when cart has items (keeps sticky height minimal & above bottom nav) */}
      {totalItems > 0 && (
        <div className="md:hidden fixed bottom-16 left-4 right-4 z-30">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-500 text-[#111214] font-semibold text-sm shadow-xl flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span className="tabular-nums">{totalItems} Item di Keranjang</span>
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatRupiah(totalAmount)}
            </span>
          </button>
        </div>
      )}

      {/* Clean Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 mt-16 pt-8 border-t border-stone-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
        <p>© {new Date().getFullYear()} Angkringan Mamakoe · Buka Setiap Malam</p>
        <div className="flex items-center gap-5">
          <Link to="/orders" className="hover:text-stone-300 transition-colors">
            Riwayat Pesanan
          </Link>
          <Link to="/login" className="hover:text-stone-300 transition-colors">
            Akun Pelanggan
          </Link>
        </div>
      </footer>
    </div>
  );
}
