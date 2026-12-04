import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  Loader2,
  Banknote,
  QrCode,
  Wallet,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import {
  EWalletInstructionBox,
  PaymentMethodLabel,
  PaymentStatusLabel,
  QrisPreviewCard,
  QueueCodeBadge,
} from './PaymentVisuals';
import { DEFAULT_PAYMENT_SETTINGS, EWALLET_PROVIDERS } from '../config/paymentConfig';
import { createOrder, fetchPaymentSettings } from '../services/api';
import {
  formatRupiah,
  type EWalletProvider,
  type Order,
  type PaymentMethod,
  type PaymentSettings,
} from '../types';

interface CartDrawerProps {
  onOrderSuccess?: () => void;
}

const TABLE_OPTIONS = [
  'Meja Lesehan 01',
  'Meja Lesehan 02',
  'Meja Lesehan 03',
  'Meja Kayu 01',
  'Meja Kayu 02',
  'Meja Gerobak 01',
  'Bungkus (Take Away)',
];

const PAYMENT_METHODS: {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  icon: typeof Banknote;
}[] = [
  {
    id: 'Cash',
    title: 'Cash',
    subtitle: 'Kasir / Meja',
    icon: Banknote,
  },
  {
    id: 'QRIS',
    title: 'QRIS',
    subtitle: 'Scan Kode QR',
    icon: QrCode,
  },
  {
    id: 'E-Wallet',
    title: 'E-Wallet',
    subtitle: 'DANA · GoPay · OVO',
    icon: Wallet,
  },
];

function isValidEWalletProvider(val: string): val is EWalletProvider {
  return (EWALLET_PROVIDERS as string[]).includes(val);
}

export function CartDrawer({ onOrderSuccess }: CartDrawerProps) {
  const { items, isDrawerOpen, setDrawerOpen, updateQuantity, removeItem, clearCart, totalAmount } =
    useCart();
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tableOrType, setTableOrType] = useState(TABLE_OPTIONS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [eWalletProvider, setEWalletProvider] = useState<EWalletProvider>('DANA');
  const [qrisConfirmed, setQrisConfirmed] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(
    DEFAULT_PAYMENT_SETTINGS
  );
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Muat pengaturan pembayaran terbaru dari database setiap kali keranjang dibuka
  useEffect(() => {
    if (!isDrawerOpen) return;
    let active = true;
    fetchPaymentSettings().then((s) => {
      if (active) setPaymentSettings(s);
    });
    return () => {
      active = false;
    };
  }, [isDrawerOpen]);

  if (!isDrawerOpen && !confirmedOrder) return null;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (items.length === 0) {
      setErrorMsg('Keranjang masih kosong. Pilih menu terlebih dahulu.');
      return;
    }

    if (!user) {
      setDrawerOpen(false);
      showToast('Silakan masuk atau daftar akun untuk mengirim pesanan.', 'info');
      navigate('/login');
      return;
    }

    setSubmitting(true);
    try {
      const paymentDetail =
        paymentMethod === 'E-Wallet'
          ? eWalletProvider
          : paymentMethod === 'QRIS'
            ? paymentSettings.qris_merchant_name || 'QRIS Angkringan Mamakoe'
            : '';

      const order = await createOrder(
        {
          table_or_type: tableOrType,
          notes: notes.trim(),
          payment_method: paymentMethod,
          payment_detail: paymentDetail,
          items: items.map((i) => ({
            menu_id: i.menu.id,
            quantity: i.quantity,
          })),
        },
        token
      );
      clearCart();
      setNotes('');
      setQrisConfirmed(false);
      setDrawerOpen(false);
      setConfirmedOrder(order);
      onOrderSuccess?.();
      showToast(`Pesanan ${order.order_code} (${order.queue_code}) berhasil dibuat!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat pesanan.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Popup Konfirmasi Pesanan Berhasil menonjolkan Nomor Antrean (queue_code)
  if (confirmedOrder) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Konfirmasi Pesanan Berhasil"
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <div
          onClick={() => setConfirmedOrder(null)}
          className="fixed inset-0 bg-black/80 backdrop-blur-xs"
        />
        <div className="relative z-10 w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#181A1F] p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-300">Pesanan Terkirim ke Dapur</p>
                <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
                  Menunggu Diproses Sesuai Antrean
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedOrder(null)}
              aria-label="Tutup konfirmasi pesanan"
              className="min-h-[40px] min-w-[40px] rounded-xl text-stone-400 hover:text-[#F5F2EB] hover:bg-stone-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Highlight Nomor Antrean */}
          <div className="rounded-xl border border-amber-500/40 bg-[#111214] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <QueueCodeBadge queueCode={confirmedOrder.queue_code} size="lg" />
            <div className="sm:text-right">
              <p className="text-xs text-stone-400">
                Kode: <span className="font-mono text-stone-200">{confirmedOrder.order_code}</span>
              </p>
              <p className="text-xs text-stone-400 mt-0.5">{confirmedOrder.table_or_type}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-y border-stone-800">
            <div className="flex flex-wrap items-center gap-2">
              <PaymentMethodLabel
                method={confirmedOrder.payment_method}
                detail={confirmedOrder.payment_detail}
              />
              <span className="text-stone-600" aria-hidden="true">·</span>
              <PaymentStatusLabel status={confirmedOrder.payment_status} />
            </div>
            <span className="font-mono text-base font-bold tabular-nums text-amber-400">
              {formatRupiah(confirmedOrder.total_amount)}
            </span>
          </div>

          {confirmedOrder.payment_method === 'Cash' && (
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Silakan tunjukkan nomor antrean{' '}
              <span className="font-mono font-bold text-amber-400">
                {confirmedOrder.queue_code}
              </span>{' '}
              dan bayar tunai langsung ke kasir Angkringan Mamakoe saat pesanan diantar/diambil.
            </p>
          )}

          {confirmedOrder.payment_method === 'QRIS' && (
            <QrisPreviewCard
              totalAmount={confirmedOrder.total_amount}
              settings={paymentSettings}
              compact
            />
          )}

          {confirmedOrder.payment_method === 'E-Wallet' &&
            isValidEWalletProvider(confirmedOrder.payment_detail) && (
              <EWalletInstructionBox
                provider={confirmedOrder.payment_detail}
                totalAmount={confirmedOrder.total_amount}
                settings={paymentSettings}
                onCopied={(prov) =>
                  showToast(`Nomor tujuan ${prov} disalin ke clipboard.`, 'success')
                }
              />
            )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                const orderToPass = confirmedOrder;
                setConfirmedOrder(null);
                navigate('/orders', { state: { latestOrder: orderToPass } });
              }}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              <span>Lihat Riwayat Pesanan</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmedOrder(null)}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-stone-700 hover:border-stone-500 text-stone-200 text-sm font-medium transition-colors cursor-pointer"
            >
              Kembali ke Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Pesanan"
      className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch"
    >
      {/* Backdrop */}
      <div
        onClick={() => setDrawerOpen(false)}
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
      />

      {/* Drawer / Bottom Sheet */}
      <div className="relative z-10 w-full md:max-w-lg max-h-[90vh] md:max-h-full bg-[#181A1F] border-t md:border-t-0 md:border-l border-stone-800 rounded-t-3xl md:rounded-none flex flex-col shadow-2xl">
        {/* Mobile grab handle */}
        <div className="md:hidden w-10 h-1.5 bg-stone-700 rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
              Keranjang Pesanan
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup keranjang"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-400 hover:text-[#F5F2EB] hover:bg-stone-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-stone-800/80 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6 text-stone-500" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-stone-300">Keranjang masih kosong</p>
              <p className="text-xs text-stone-500 mt-1">
                Tambahkan Sate Usus, Nasi Bakar, atau Es Coffee Latte dari katalog menu.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-stone-800/80">
                {items.map(({ menu, quantity }) => (
                  <li key={menu.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F5F2EB] truncate">
                        {menu.name}
                      </p>
                      <p className="text-xs text-stone-400 tabular-nums mt-0.5">
                        {formatRupiah(menu.price)} × {quantity} ={' '}
                        <span className="text-amber-400 font-medium">
                          {formatRupiah(menu.price * quantity)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQuantity(menu.id, quantity - 1)}
                        aria-label={`Kurangi ${menu.name}`}
                        className="w-9 h-9 rounded-lg border border-stone-700 bg-[#111214] hover:border-amber-500/60 flex items-center justify-center text-stone-200 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-mono tabular-nums font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(menu.id, quantity + 1)}
                        disabled={quantity >= menu.stock}
                        aria-label={`Tambah ${menu.name}`}
                        className="w-9 h-9 rounded-lg border border-stone-700 bg-[#111214] hover:border-amber-500/60 disabled:opacity-40 flex items-center justify-center text-stone-200 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(menu.id)}
                        aria-label={`Hapus ${menu.name}`}
                        className="w-9 h-9 rounded-lg text-stone-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4 pt-3 border-t border-stone-800">
                <div>
                  <label
                    htmlFor="tableOrType"
                    className="block text-xs font-medium text-stone-300 mb-1.5"
                  >
                    Pilihan Meja / Cara Penyajian
                  </label>
                  <select
                    id="tableOrType"
                    value={tableOrType}
                    onChange={(e) => setTableOrType(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 py-2.5 text-sm text-[#F5F2EB]"
                  >
                    {TABLE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Metode Pembayaran */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-medium text-stone-300">
                    Metode Pembayaran
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Pilih metode pembayaran"
                    className="grid grid-cols-3 gap-2"
                  >
                    {PAYMENT_METHODS.map((opt) => {
                      const Icon = opt.icon;
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setPaymentMethod(opt.id);
                            if (opt.id !== 'QRIS') setQrisConfirmed(false);
                          }}
                          className={`min-h-[68px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                            active
                              ? 'bg-amber-500/15 border-amber-500 text-[#F5F2EB]'
                              : 'bg-[#111214] border-stone-800 text-stone-300 hover:border-stone-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <Icon
                              className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-stone-400'}`}
                              aria-hidden="true"
                            />
                            {active && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <div className="mt-1.5">
                            <p className="text-xs font-bold leading-tight">{opt.title}</p>
                            <p className="text-[10px] text-stone-400 truncate mt-0.5">
                              {opt.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Detail & Instruksi per Metode Pembayaran */}
                  {paymentMethod === 'Cash' && (
                    <div className="rounded-xl border border-stone-800 bg-[#111214] p-3.5 space-y-1">
                      <p className="text-xs font-semibold text-amber-400">
                        Cash (Bayar di Kasir / Meja)
                      </p>
                      <p className="text-xs text-stone-300 leading-relaxed">
                        Bayar tunai langsung ke kasir Angkringan Mamakoe saat pesanan
                        diantar/diambil.
                      </p>
                    </div>
                  )}

                  {paymentMethod === 'QRIS' && (
                    <QrisPreviewCard
                      totalAmount={totalAmount}
                      settings={paymentSettings}
                      confirmed={qrisConfirmed}
                      onToggleConfirm={() => setQrisConfirmed((v) => !v)}
                      compact
                    />
                  )}

                  {paymentMethod === 'E-Wallet' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {EWALLET_PROVIDERS.map((prov) => {
                          const selected = eWalletProvider === prov;
                          return (
                            <button
                              key={prov}
                              type="button"
                              onClick={() => setEWalletProvider(prov)}
                              className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-amber-500 border-amber-500 text-[#111214]'
                                  : 'bg-[#111214] border-stone-700 text-stone-300 hover:border-stone-500'
                              }`}
                            >
                              {prov}
                            </button>
                          );
                        })}
                      </div>
                      <EWalletInstructionBox
                        provider={eWalletProvider}
                        totalAmount={totalAmount}
                        settings={paymentSettings}
                        onCopied={(prov) =>
                          showToast(`Nomor tujuan ${prov} disalin ke clipboard.`, 'success')
                        }
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="orderNotes"
                    className="block text-xs font-medium text-stone-300 mb-1.5"
                  >
                    Catatan Tambahan (opsional)
                  </label>
                  <textarea
                    id="orderNotes"
                    rows={2}
                    maxLength={200}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Sate dibakar agak kering, sambal pisah..."
                    className="w-full rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder:text-stone-600 resize-none"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200">
                    {errorMsg}
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {/* Footer CTA */}
        {items.length > 0 && (
          <div className="p-5 border-t border-stone-800 bg-[#14161A] space-y-3 pb-safe">
            <div className="flex items-center justify-between">
              <div className="text-xs text-stone-400">
                <span>Total Pembayaran</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="text-stone-300 font-medium">
                  {paymentMethod === 'E-Wallet' ? `${paymentMethod} (${eWalletProvider})` : paymentMethod}
                </span>
              </div>
              <span className="text-lg font-mono font-bold tabular-nums text-amber-400">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#111214] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Memproses Pesanan...
                </>
              ) : user ? (
                <>
                  Kirim Pesanan Sekarang
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  Masuk untuk Kirim Pesanan
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
