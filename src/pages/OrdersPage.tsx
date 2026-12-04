import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Clock,
  Flame,
  BellRing,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ClipboardList,
  LogIn,
  ChevronDown,
  ChevronUp,
  Receipt,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  EWalletInstructionBox,
  PaymentMethodLabel,
  PaymentStatusLabel,
  QrisPreviewCard,
  QueueCodeBadge,
} from '../components/PaymentVisuals';
import { DEFAULT_PAYMENT_SETTINGS, EWALLET_PROVIDERS } from '../config/paymentConfig';
import { fetchMyOrders, fetchPaymentSettings } from '../services/api';
import {
  formatDateTimeID,
  formatRupiah,
  type EWalletProvider,
  type Order,
  type OrderStatus,
  type PaymentSettings,
} from '../types';

export function OrderStatusLabel({ status }: { status: OrderStatus }) {
  const config: Record<OrderStatus, { icon: typeof Clock; className: string }> = {
    Menunggu: { icon: Clock, className: 'text-amber-300' },
    Diproses: { icon: Flame, className: 'text-orange-300' },
    'Siap Disajikan': { icon: BellRing, className: 'text-sky-300' },
    Selesai: { icon: CheckCircle2, className: 'text-emerald-300' },
    Dibatalkan: { icon: XCircle, className: 'text-red-300' },
  };
  const { icon: Icon, className } = config[status] || config.Menunggu;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${className}`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

function isValidEWalletProvider(val: string): val is EWalletProvider {
  return (EWALLET_PROVIDERS as string[]).includes(val);
}

export function OrdersPage() {
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();

  const stateOrder = (location.state as { latestOrder?: Order } | null)?.latestOrder || null;
  const [latestOrder, setLatestOrder] = useState<Order | null>(stateOrder);
  const [orders, setOrders] = useState<Order[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(
    DEFAULT_PAYMENT_SETTINGS
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedInstructionId, setExpandedInstructionId] = useState<string | null>(null);

  useEffect(() => {
    if (stateOrder) {
      setLatestOrder(stateOrder);
    }
  }, [stateOrder?.id]);

  const loadOrders = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [data, settings] = await Promise.all([
        fetchMyOrders(token),
        fetchPaymentSettings(),
      ]);
      setOrders(data);
      setPaymentSettings(settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadOrders();
    }
  }, [user?.id, token]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 pb-24 text-center">
        <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-8">
          <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <ClipboardList className="w-6 h-6 text-amber-400" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#F5F2EB]">
            Riwayat Pesanan Anda
          </h1>
          <p className="text-sm text-stone-400 mt-2 mb-6 leading-relaxed">
            Silakan masuk terlebih dahulu untuk melihat daftar pesanan, nomor antrean, serta status
            pembayaran dan penyiapannya.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm transition-colors"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Masuk ke Akun
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB]">
            Riwayat Pesanan Saya
          </h1>
          <p className="text-sm text-stone-400 mt-1">
            Masuk sebagai {user.full_name} · {user.email}
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-stone-700 hover:border-amber-500 text-sm text-stone-200 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Perbarui Status
        </button>
      </div>

      {/* Ringkasan & Instruksi Pembayaran setelah Checkout */}
      {latestOrder && (
        <section
          aria-label="Ringkasan Pembayaran Pesanan Baru"
          className="mt-6 rounded-2xl border border-amber-500/40 bg-[#181A1F] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5 text-amber-400" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-amber-400">
                  Pesanan Berhasil Dibuat · Struk Pembayaran
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5F2EB] mt-0.5">
                  Kode Pesanan {latestOrder.order_code}
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  {latestOrder.table_or_type} · {formatDateTimeID(latestOrder.created_at)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <QueueCodeBadge queueCode={latestOrder.queue_code} size="lg" />
              <button
                type="button"
                onClick={() => setLatestOrder(null)}
                aria-label="Tutup ringkasan pembayaran"
                className="min-h-[40px] min-w-[40px] rounded-xl text-stone-400 hover:text-[#F5F2EB] hover:bg-stone-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-stone-800">
            <div className="flex flex-wrap items-center gap-3">
              <PaymentMethodLabel
                method={latestOrder.payment_method}
                detail={latestOrder.payment_detail}
              />
              <span className="text-stone-600" aria-hidden="true">·</span>
              <PaymentStatusLabel status={latestOrder.payment_status} />
            </div>
            <span className="font-mono text-lg font-bold tabular-nums text-amber-400">
              {formatRupiah(latestOrder.total_amount)}
            </span>
          </div>

          {latestOrder.payment_method === 'Cash' && (
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Bayar tunai langsung ke kasir Angkringan Mamakoe sebesar{' '}
              <span className="font-mono font-semibold text-[#F5F2EB]">
                {formatRupiah(latestOrder.total_amount)}
              </span>{' '}
              saat pesanan diantar atau diambil di gerobak.
            </p>
          )}

          {latestOrder.payment_method === 'QRIS' && (
            <QrisPreviewCard
              totalAmount={latestOrder.total_amount}
              settings={paymentSettings}
            />
          )}

          {latestOrder.payment_method === 'E-Wallet' &&
            isValidEWalletProvider(latestOrder.payment_detail) && (
              <EWalletInstructionBox
                provider={latestOrder.payment_detail}
                totalAmount={latestOrder.total_amount}
                settings={paymentSettings}
                onCopied={(prov) =>
                  showToast(`Nomor tujuan ${prov} disalin ke clipboard.`, 'success')
                }
              />
            )}
        </section>
      )}

      {loading && orders.length === 0 && (
        <div className="space-y-4 mt-6">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-stone-800 bg-[#181A1F] p-6 animate-pulse space-y-3"
            >
              <div className="h-4 w-40 bg-stone-800 rounded" />
              <div className="h-4 w-64 bg-stone-800 rounded" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="mt-6 rounded-2xl border border-red-500/30 bg-[#181A1F] p-6 text-sm text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="mt-8 rounded-2xl border border-stone-800 bg-[#181A1F] p-10 text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-stone-800/80 flex items-center justify-center">
            <ClipboardList className="w-6 h-6 text-stone-500" aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-[#F5F2EB]">Belum ada pesanan</p>
          <p className="text-sm text-stone-400 mt-1 mb-5 max-w-md mx-auto">
            Pilih menu bakaran, nasi bakar, dan minuman dingin di katalog untuk memulai pesanan
            pertama Anda.
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm transition-colors"
          >
            Pesan Menu Sekarang
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-5 mt-6">
          {orders.map((order) => {
            const canShowInstruction =
              order.status !== 'Dibatalkan' &&
              order.payment_status !== 'Lunas' &&
              (order.payment_method === 'QRIS' ||
                (order.payment_method === 'E-Wallet' &&
                  isValidEWalletProvider(order.payment_detail)));
            const isExpanded = expandedInstructionId === order.id;

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-stone-800 bg-[#181A1F] p-5 sm:p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800/80">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <QueueCodeBadge queueCode={order.queue_code} />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                      <span className="font-mono font-semibold text-[#F5F2EB]">
                        {order.order_code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTimeID(order.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{order.table_or_type}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {order.status === 'Dibatalkan' && order.is_loss && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        Rugi / Hangus
                      </span>
                    )}
                    <OrderStatusLabel status={order.status} />
                  </div>
                </div>

                <ul className="divide-y divide-stone-800/60 my-3">
                  {(order.order_items ?? []).map((item) => (
                    <li
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="text-stone-200">
                        <span className="font-medium">{item.menu_name}</span>
                        <span className="text-stone-500 ml-2 font-mono tabular-nums">
                          ×{item.quantity}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-stone-300">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.notes && (
                  <p className="text-xs text-stone-400 mt-2 mb-3">
                    Catatan: <span className="text-stone-300">{order.notes}</span>
                  </p>
                )}

                {order.status === 'Dibatalkan' && order.cancel_reason && (
                  <p className="text-xs text-rose-300/90 mt-1 mb-3">
                    Alasan Pembatalan: {order.cancel_reason}
                  </p>
                )}

                <div className="pt-3 border-t border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <PaymentMethodLabel
                      method={order.payment_method}
                      detail={order.payment_detail}
                    />
                    <span className="text-stone-600" aria-hidden="true">·</span>
                    <PaymentStatusLabel status={order.payment_status} />

                    {canShowInstruction && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedInstructionId((cur) => (cur === order.id ? null : order.id))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer ml-1"
                      >
                        <span>{isExpanded ? 'Tutup Cara Bayar' : 'Lihat Cara Bayar'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs text-stone-400">Total Transaksi</span>
                    <span className="font-mono text-base font-bold tabular-nums text-amber-400">
                      {formatRupiah(order.total_amount)}
                    </span>
                  </div>
                </div>

                {isExpanded && canShowInstruction && (
                  <div className="mt-4 pt-4 border-t border-stone-800/80">
                    {order.payment_method === 'QRIS' && (
                      <QrisPreviewCard
                        totalAmount={order.total_amount}
                        settings={paymentSettings}
                        compact
                      />
                    )}
                    {order.payment_method === 'E-Wallet' &&
                      isValidEWalletProvider(order.payment_detail) && (
                        <EWalletInstructionBox
                          provider={order.payment_detail}
                          totalAmount={order.total_amount}
                          settings={paymentSettings}
                          onCopied={(prov) =>
                            showToast(`Nomor tujuan ${prov} disalin ke clipboard.`, 'success')
                          }
                        />
                      )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
