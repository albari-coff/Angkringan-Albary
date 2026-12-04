import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Loader2,
  X,
  Search,
  AlertTriangle,
  CheckCircle2,
  Upload,
  Save,
  ListOrdered,
  Flame,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  PaymentMethodLabel,
  PaymentStatusLabel,
  QrisPreviewCard,
  QueueCodeBadge,
} from '../components/PaymentVisuals';
import { DEFAULT_PAYMENT_SETTINGS } from '../config/paymentConfig';
import {
  createMenu,
  deleteMenu,
  fetchAllOrdersAdmin,
  fetchMenus,
  fetchPaymentSettings,
  updateMenu,
  updateOrderPaymentStatusAdmin,
  updateOrderStatusAdmin,
  updatePaymentSettingsAdmin,
  uploadQrisImage,
} from '../services/api';
import {
  PRESET_MENU_IMAGES,
  formatDateTimeID,
  formatRupiah,
  type MenuCategory,
  type MenuFormPayload,
  type MenuItem,
  type Order,
  type OrderStatus,
  type PaymentSettings,
  type PaymentStatus,
} from '../types';
import { OrderStatusLabel } from './OrdersPage';

type AdminTab = 'menus' | 'orders' | 'payment-settings';
type OrderQueueFilter = 'Antrean Aktif' | 'Semua' | OrderStatus;

const STATUS_OPTIONS: OrderStatus[] = [
  'Menunggu',
  'Diproses',
  'Siap Disajikan',
  'Selesai',
  'Dibatalkan',
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  'Belum Bayar',
  'Menunggu Konfirmasi',
  'Lunas',
];

const EMPTY_FORM: MenuFormPayload = {
  name: '',
  category: 'Makanan',
  description: '',
  price: 5000,
  stock: 20,
  is_available: true,
  image_url: PRESET_MENU_IMAGES[0].url,
};

interface AdminDashboardPageProps {
  onMenuMutated?: () => void;
}

function isActiveOrderStatus(status: OrderStatus): boolean {
  return status === 'Menunggu' || status === 'Diproses' || status === 'Siap Disajikan';
}

export function AdminDashboardPage({ onMenuMutated }: AdminDashboardPageProps) {
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();

  const initialTab: AdminTab = location.pathname.includes('/admin/orders') ? 'orders' : 'menus';
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchMenu, setSearchMenu] = useState('');
  const [filterOrderStatus, setFilterOrderStatus] = useState<OrderQueueFilter>('Antrean Aktif');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<'Semua' | PaymentStatus>('Semua');

  // Modal Form state (Create / Edit Menu)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);
  const [formData, setFormData] = useState<MenuFormPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [savingMenu, setSavingMenu] = useState(false);

  // Custom Delete Confirmation Dialog
  const [deletingMenu, setDeletingMenu] = useState<MenuItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Cancellation Loss Confirmation Dialog
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  // Order status & payment status update loading ID
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(null);

  // Payment Settings State
  const [paymentForm, setPaymentForm] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [savingPayment, setSavingPayment] = useState(false);
  const [uploadingQris, setUploadingQris] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [menuList, orderList, paySettings] = await Promise.all([
        fetchMenus(),
        fetchAllOrdersAdmin(token),
        fetchPaymentSettings(),
      ]);
      setMenus(menuList);
      setOrders(orderList);
      setPaymentForm(paySettings);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data admin.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  // Dashboard Summary Metrics
  const summary = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
    const totalRevenue = validOrders.reduce((sum, o) => sum + o.total_amount, 0);
    const activeOrders = orders.filter((o) => isActiveOrderStatus(o.status)).length;
    const lossOrders = orders.filter((o) => o.status === 'Dibatalkan' && o.is_loss === true);
    const totalLossAmount = lossOrders.reduce((sum, o) => sum + o.total_amount, 0);

    return {
      totalRevenue,
      totalOrders: orders.length,
      activeOrders,
      totalLossAmount,
      lossOrderCount: lossOrders.length,
    };
  }, [orders]);

  // Active Queue Sorted by queue_number ASC (Anti-Serobot)
  const activeQueueStats = useMemo(() => {
    const activeSorted = [...orders]
      .filter((o) => isActiveOrderStatus(o.status))
      .sort((a, b) => a.queue_number - b.queue_number);
    return {
      firstInQueue: activeSorted[0] || null,
      inProgressCount: activeSorted.filter((o) => o.status === 'Diproses').length,
      waitingCount: activeSorted.filter((o) => o.status === 'Menunggu').length,
      readyCount: activeSorted.filter((o) => o.status === 'Siap Disajikan').length,
    };
  }, [orders]);

  const filteredMenus = useMemo(() => {
    const q = searchMenu.trim().toLowerCase();
    if (!q) return menus;
    return menus.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [menus, searchMenu]);

  const filteredOrders = useMemo(() => {
    const list = orders.filter((o) => {
      const matchOrderStatus =
        filterOrderStatus === 'Semua'
          ? true
          : filterOrderStatus === 'Antrean Aktif'
            ? isActiveOrderStatus(o.status)
            : o.status === filterOrderStatus;
      const matchPaymentStatus =
        filterPaymentStatus === 'Semua' || o.payment_status === filterPaymentStatus;
      return matchOrderStatus && matchPaymentStatus;
    });

    const isQueueSortView =
      filterOrderStatus === 'Antrean Aktif' ||
      filterOrderStatus === 'Menunggu' ||
      filterOrderStatus === 'Diproses' ||
      filterOrderStatus === 'Siap Disajikan';

    return [...list].sort((a, b) => {
      if (isQueueSortView) {
        if (a.queue_number !== b.queue_number) return a.queue_number - b.queue_number;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (b.queue_number !== a.queue_number) return b.queue_number - a.queue_number;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [orders, filterOrderStatus, filterPaymentStatus]);

  // Menu Form Handlers
  const openCreateModal = () => {
    setEditingMenu(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (menu: MenuItem) => {
    setEditingMenu(menu);
    setFormData({
      name: menu.name,
      category: menu.category,
      description: menu.description,
      price: menu.price,
      stock: menu.stock,
      is_available: menu.is_available,
      image_url: menu.image_url || PRESET_MENU_IMAGES[0].url,
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (formData.name.trim().length < 2) {
      setFormError('Nama menu minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(Number(formData.price)) || Number(formData.price) < 500) {
      setFormError('Harga minimal Rp 500.');
      return;
    }
    if (!Number.isInteger(Number(formData.stock)) || Number(formData.stock) < 0) {
      setFormError('Stok harus berupa bilangan bulat >= 0.');
      return;
    }

    setSavingMenu(true);
    try {
      const payload: MenuFormPayload = {
        ...formData,
        name: formData.name.trim(),
        description: formData.description.trim(),
        price: Math.round(Number(formData.price)),
        stock: Number(formData.stock),
      };

      if (editingMenu) {
        const updated = await updateMenu(editingMenu.id, payload, token);
        setMenus((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        showToast(`Menu "${updated.name}" diperbarui.`, 'success');
      } else {
        const created = await createMenu(payload, token);
        setMenus((prev) => [created, ...prev]);
        showToast(`Menu "${created.name}" berhasil ditambahkan.`, 'success');
      }
      setIsFormOpen(false);
      onMenuMutated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan menu.';
      setFormError(msg);
    } finally {
      setSavingMenu(false);
    }
  };

  const handleQuickStock = async (menu: MenuItem, delta: number) => {
    const nextStock = Math.max(0, menu.stock + delta);
    try {
      const updated = await updateMenu(
        menu.id,
        { stock: nextStock, is_available: nextStock > 0 },
        token
      );
      setMenus((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      onMenuMutated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui stok.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMenu) return;
    setDeletingBusy(true);
    try {
      await deleteMenu(deletingMenu.id, token);
      setMenus((prev) => prev.filter((m) => m.id !== deletingMenu.id));
      showToast(`Menu "${deletingMenu.name}" telah dihapus.`, 'info');
      setDeletingMenu(null);
      onMenuMutated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus menu.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const applyOrderStatusChange = async (
    orderId: string,
    nextStatus: OrderStatus,
    options?: { is_loss?: boolean; cancel_reason?: string }
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const updated = await updateOrderStatusAdmin(orderId, nextStatus, token, options);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (nextStatus === 'Dibatalkan' && options?.is_loss) {
        showToast(
          `Pesanan ${updated.order_code} (${updated.queue_code}) dibatalkan dan dicatat sebagai Kerugian.`,
          'info'
        );
      } else {
        showToast(
          `Status pesanan ${updated.order_code} (${updated.queue_code}) diubah ke "${nextStatus}".`,
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status pesanan.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleOrderStatusSelect = (order: Order, nextStatus: OrderStatus) => {
    if (nextStatus === order.status) return;
    if (
      nextStatus === 'Dibatalkan' &&
      (order.status === 'Diproses' || order.status === 'Siap Disajikan')
    ) {
      setCancellingOrder(order);
      setCancelReasonInput('');
      return;
    }
    applyOrderStatusChange(order.id, nextStatus, {
      is_loss: false,
      cancel_reason: nextStatus === 'Dibatalkan' ? 'Dibatalkan sebelum diproses' : '',
    });
  };

  const handlePaymentStatusChange = async (orderId: string, nextPaymentStatus: PaymentStatus) => {
    setUpdatingPaymentId(orderId);
    try {
      const updated = await updateOrderPaymentStatusAdmin(orderId, nextPaymentStatus, token);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast(
        `Status pembayaran ${updated.order_code} diubah ke "${nextPaymentStatus}".`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengubah status pembayaran.',
        'error'
      );
    } finally {
      setUpdatingPaymentId(null);
    }
  };

  const handleQrisFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingQris(true);
    setPaymentFeedback(null);
    try {
      const publicUrl = await uploadQrisImage(file);
      setPaymentForm((prev) => ({ ...prev, qris_image_url: publicUrl }));
      showToast('Gambar QRIS berhasil diunggah. Jangan lupa klik Simpan Pengaturan.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah gambar QRIS.';
      setPaymentFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setUploadingQris(false);
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPayment) return;
    setSavingPayment(true);
    setPaymentFeedback(null);

    try {
      const saved = await updatePaymentSettingsAdmin(
        {
          qris_image_url: paymentForm.qris_image_url,
          qris_merchant_name: paymentForm.qris_merchant_name,
          dana_number: paymentForm.dana_number,
          gopay_number: paymentForm.gopay_number,
          ovo_number: paymentForm.ovo_number,
          shopeepay_number: paymentForm.shopeepay_number,
          account_holder_name: paymentForm.account_holder_name,
        },
        token
      );
      setPaymentForm(saved);
      setPaymentFeedback({
        type: 'success',
        text: 'Pengaturan QRIS dan nomor tujuan E-Wallet berhasil disimpan dan aktif di halaman Checkout pelanggan.',
      });
      showToast('Pengaturan pembayaran berhasil disimpan!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan pembayaran.';
      setPaymentFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-800">
        <div>
          <p className="text-xs font-medium text-amber-400 mb-1">
            Panel Pengelola · {user?.full_name}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB]">
            Dashboard Angkringan Mamakoe
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-700 hover:border-amber-500 text-sm text-stone-200 inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Menu
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-5">
          <p className="text-xs text-stone-400">Pendapatan Aktif</p>
          <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-amber-400 mt-1.5">
            {formatRupiah(summary.totalRevenue)}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">Tidak termasuk pesanan dibatalkan</p>
        </div>
        <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-5">
          <p className="text-xs text-stone-400">Total Transaksi</p>
          <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-[#F5F2EB] mt-1.5">
            {summary.totalOrders}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">Seluruh pesanan masuk</p>
        </div>
        <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-5">
          <p className="text-xs text-stone-400">Pesanan Berjalan</p>
          <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-sky-300 mt-1.5">
            {summary.activeOrders}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">
            {activeQueueStats.firstInQueue
              ? `Berikutnya: ${activeQueueStats.firstInQueue.queue_code}`
              : 'Antrean kosong'}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-500/35 bg-[#181A1F] p-5">
          <p className="text-xs font-medium text-rose-300">Total Kerugian (Batal)</p>
          <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-rose-400 mt-1.5">
            {formatRupiah(summary.totalLossAmount)}
          </p>
          <p className="text-[11px] text-rose-300/80 mt-1 tabular-nums">
            {summary.lossOrderCount} pesanan hangus
          </p>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mt-8 mb-6">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#181A1F] border border-stone-800 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('menus')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'menus'
                ? 'bg-amber-500 text-[#111214]'
                : 'text-stone-300 hover:text-[#F5F2EB]'
            }`}
          >
            Kelola Menu &amp; Stok ({menus.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'orders'
                ? 'bg-amber-500 text-[#111214]'
                : 'text-stone-300 hover:text-[#F5F2EB]'
            }`}
          >
            Kelola Pesanan ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payment-settings')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'payment-settings'
                ? 'bg-amber-500 text-[#111214]'
                : 'text-stone-300 hover:text-[#F5F2EB]'
            }`}
          >
            Pengaturan Pembayaran
          </button>
        </div>

        {activeTab === 'menus' && (
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchMenu}
              onChange={(e) => setSearchMenu(e.target.value)}
              placeholder="Cari nama menu..."
              className="w-full min-h-[42px] rounded-xl bg-[#181A1F] border border-stone-700 focus:border-amber-500 focus:outline-none pl-10 pr-4 text-sm text-[#F5F2EB]"
            />
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter status pembayaran"
              value={filterPaymentStatus}
              onChange={(e) => setFilterPaymentStatus(e.target.value as 'Semua' | PaymentStatus)}
              className="min-h-[42px] rounded-xl bg-[#181A1F] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
            >
              <option value="Semua">Semua Pembayaran</option>
              {PAYMENT_STATUS_OPTIONS.map((pst) => (
                <option key={pst} value={pst}>
                  {pst}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status pesanan"
              value={filterOrderStatus}
              onChange={(e) => setFilterOrderStatus(e.target.value as OrderQueueFilter)}
              className="min-h-[42px] rounded-xl bg-[#181A1F] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
            >
              <option value="Antrean Aktif">Antrean Aktif (Urut Terawal)</option>
              <option value="Semua">Semua Status Pesanan</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: MENUS CRUD */}
      {activeTab === 'menus' && (
        <div className="rounded-2xl border border-stone-800 bg-[#181A1F] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-800 text-xs text-stone-400">
                  <th className="py-3.5 px-4 font-medium">Menu</th>
                  <th className="py-3.5 px-4 font-medium">Kategori</th>
                  <th className="py-3.5 px-4 font-medium">Harga</th>
                  <th className="py-3.5 px-4 font-medium">Stok</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70 text-sm">
                {filteredMenus.map((menu) => (
                  <tr key={menu.id} className="hover:bg-[#1E2128]/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#F5F2EB]">{menu.name}</p>
                      <p className="text-xs text-stone-500 line-clamp-1 max-w-xs">
                        {menu.description}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-stone-300 whitespace-nowrap">
                      {menu.category}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-amber-400 whitespace-nowrap">
                      {formatRupiah(menu.price)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickStock(menu, -1)}
                          className="w-8 h-8 rounded-lg border border-stone-700 hover:border-amber-500 text-xs font-mono cursor-pointer"
                          aria-label={`Kurangi stok ${menu.name}`}
                        >
                          -1
                        </button>
                        <span className="font-mono tabular-nums w-8 text-center font-semibold">
                          {menu.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickStock(menu, 5)}
                          className="w-8 h-8 rounded-lg border border-stone-700 hover:border-amber-500 text-xs font-mono cursor-pointer"
                          aria-label={`Tambah stok ${menu.name}`}
                        >
                          +5
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      {menu.is_available && menu.stock > 0 ? (
                        <span className="text-emerald-400 font-medium">Tersedia</span>
                      ) : (
                        <span className="text-red-400 font-medium">Nonaktif / Habis</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(menu)}
                          aria-label={`Edit ${menu.name}`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-stone-700 hover:border-amber-500 text-stone-200 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMenu(menu)}
                          aria-label={`Hapus ${menu.name}`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-stone-700 hover:border-red-500 text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS MANAGEMENT (Anti-Serobot Queue + Loss Confirmation) */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Indikator Antrean Aktif */}
          <div className="rounded-2xl border border-amber-500/30 bg-[#181A1F] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <ListOrdered className="w-5 h-5 text-amber-400" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-amber-400">
                  Urutan Antrean Dapur &amp; Kasir (Urut Nomor Terkecil)
                </p>
                <p className="text-xs sm:text-sm text-stone-300 mt-0.5">
                  {activeQueueStats.firstInQueue ? (
                    <>
                      Prioritas utama sekarang:{' '}
                      <span className="font-mono font-bold text-[#F5F2EB]">
                        {activeQueueStats.firstInQueue.queue_code}
                      </span>{' '}
                      ({activeQueueStats.firstInQueue.customer_name} ·{' '}
                      {activeQueueStats.firstInQueue.status})
                    </>
                  ) : (
                    'Belum ada pesanan aktif yang menunggu di antrean.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-stone-300 tabular-nums shrink-0">
              <span>Menunggu: {activeQueueStats.waitingCount}</span>
              <span aria-hidden="true">·</span>
              <span className="text-orange-300 font-medium">
                Diproses: {activeQueueStats.inProgressCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300 font-medium">
                Siap: {activeQueueStats.readyCount}
              </span>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-10 text-center text-sm text-stone-400">
              Tidak ada pesanan dengan filter ini.
            </div>
          ) : (
            filteredOrders.map((order) => {
              const isHeadOfActiveQueue =
                activeQueueStats.firstInQueue?.id === order.id &&
                isActiveOrderStatus(order.status);

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border bg-[#181A1F] p-5 ${
                    order.status === 'Dibatalkan' && order.is_loss
                      ? 'border-rose-500/40'
                      : isHeadOfActiveQueue
                        ? 'border-amber-500/50'
                        : 'border-stone-800'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-stone-800/80">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-400">
                        <QueueCodeBadge queueCode={order.queue_code} />
                        {isHeadOfActiveQueue && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                            Urutan #1 · Layani Pertama
                          </span>
                        )}
                        {order.status === 'Dibatalkan' && order.is_loss && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            Rugi / Hangus
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                        <span className="font-mono font-bold text-[#F5F2EB]">
                          {order.order_code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-stone-200 font-medium">{order.customer_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.table_or_type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTimeID(order.created_at)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <PaymentMethodLabel
                          method={order.payment_method}
                          detail={order.payment_detail}
                        />
                        <span className="text-stone-600" aria-hidden="true">·</span>
                        <PaymentStatusLabel status={order.payment_status} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {order.status !== 'Dibatalkan' && order.payment_status !== 'Lunas' && (
                        <button
                          type="button"
                          disabled={updatingPaymentId === order.id}
                          onClick={() => handlePaymentStatusChange(order.id, 'Lunas')}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 hover:bg-emerald-500/25 disabled:opacity-50 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tandai Lunas</span>
                        </button>
                      )}

                      <select
                        aria-label={`Ubah status pembayaran ${order.order_code}`}
                        value={order.payment_status}
                        disabled={updatingPaymentId === order.id}
                        onChange={(e) =>
                          handlePaymentStatusChange(order.id, e.target.value as PaymentStatus)
                        }
                        className="min-h-[40px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-xs font-medium text-[#F5F2EB]"
                      >
                        {PAYMENT_STATUS_OPTIONS.map((pst) => (
                          <option key={pst} value={pst}>
                            Bayar: {pst}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <OrderStatusLabel status={order.status} />
                        <select
                          aria-label={`Ubah status pesanan ${order.order_code}`}
                          value={order.status}
                          disabled={updatingOrderId === order.id}
                          onChange={(e) =>
                            handleOrderStatusSelect(order, e.target.value as OrderStatus)
                          }
                          className="min-h-[40px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-xs font-medium text-[#F5F2EB]"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 py-3 text-xs">
                    {(order.order_items ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-lg bg-[#111214] px-3 py-2 border border-stone-800/80"
                      >
                        <span className="text-stone-200 truncate pr-2">
                          {item.menu_name} <span className="text-stone-500">×{item.quantity}</span>
                        </span>
                        <span className="font-mono tabular-nums text-stone-300 shrink-0">
                          {formatRupiah(item.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                    <div className="space-y-0.5 text-stone-400">
                      <p>{order.notes ? `Catatan: ${order.notes}` : 'Tanpa catatan tambahan'}</p>
                      {order.status === 'Dibatalkan' && order.cancel_reason && (
                        <p className="text-rose-300">
                          Alasan batal: {order.cancel_reason}
                        </p>
                      )}
                    </div>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        order.status === 'Dibatalkan' && order.is_loss
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      Total: {formatRupiah(order.total_amount)}
                    </span>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: PAYMENT SETTINGS (QRIS & E-WALLET) */}
      {activeTab === 'payment-settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePaymentSettings}
            className="lg:col-span-7 rounded-2xl border border-stone-800 bg-[#181A1F] p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
                Pengaturan QRIS &amp; E-Wallet Toko
              </h2>
              <p className="text-xs text-stone-400 mt-1">
                Perubahan yang disimpan langsung diterapkan pada halaman Checkout pelanggan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="qrisMerchantName"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nama Merchant QRIS
                </label>
                <input
                  id="qrisMerchantName"
                  type="text"
                  required
                  value={paymentForm.qris_merchant_name}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, qris_merchant_name: e.target.value }))
                  }
                  placeholder="Angkringan Mamakoe"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="accountHolderName"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Atas Nama Penerima E-Wallet
                </label>
                <input
                  id="accountHolderName"
                  type="text"
                  required
                  value={paymentForm.account_holder_name}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, account_holder_name: e.target.value }))
                  }
                  placeholder="Angkringan Mamakoe"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="danaNumber"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nomor DANA
                </label>
                <input
                  id="danaNumber"
                  type="text"
                  required
                  value={paymentForm.dana_number}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, dana_number: e.target.value }))
                  }
                  placeholder="0812-xxxx-xxxx"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm font-mono text-[#F5F2EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="gopayNumber"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nomor GoPay
                </label>
                <input
                  id="gopayNumber"
                  type="text"
                  required
                  value={paymentForm.gopay_number}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, gopay_number: e.target.value }))
                  }
                  placeholder="0812-xxxx-xxxx"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm font-mono text-[#F5F2EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="ovoNumber"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nomor OVO
                </label>
                <input
                  id="ovoNumber"
                  type="text"
                  required
                  value={paymentForm.ovo_number}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, ovo_number: e.target.value }))
                  }
                  placeholder="0813-xxxx-xxxx"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm font-mono text-[#F5F2EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="shopeepayNumber"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nomor ShopeePay
                </label>
                <input
                  id="shopeepayNumber"
                  type="text"
                  required
                  value={paymentForm.shopeepay_number}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, shopeepay_number: e.target.value }))
                  }
                  placeholder="0813-xxxx-xxxx"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm font-mono text-[#F5F2EB]"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-stone-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="qrisImageUrl"
                  className="block text-xs font-medium text-stone-300"
                >
                  Gambar Kode QRIS (Upload ke Storage atau Tempel URL)
                </label>

                <label className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingQris ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload Gambar QRIS</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingQris}
                    onChange={handleQrisFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="qrisImageUrl"
                  type="url"
                  value={paymentForm.qris_image_url}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, qris_image_url: e.target.value }))
                  }
                  placeholder="https://... (kosongkan untuk menggunakan QR bawaan)"
                  className="flex-1 min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
                />
                {paymentForm.qris_image_url && (
                  <button
                    type="button"
                    onClick={() => setPaymentForm((f) => ({ ...f, qris_image_url: '' }))}
                    className="min-h-[44px] px-3 rounded-xl border border-stone-700 hover:border-red-500 text-xs text-stone-300 hover:text-red-300 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <p className="text-[11px] text-stone-500">
                File gambar diunggah ke bucket <span className="font-mono">menu-images/qris/</span>{' '}
                (PNG/JPG/WEBP maks 2 MB).
              </p>
            </div>

            {paymentFeedback && (
              <div
                role={paymentFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
                  paymentFeedback.type === 'error'
                    ? 'bg-red-500/10 border-red-500/30 text-red-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                }`}
              >
                {paymentFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPayment || uploadingQris}
              className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#111214] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {savingPayment ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan Pengaturan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan Pengaturan Pembayaran</span>
                </>
              )}
            </button>
          </form>

          {/* Live Preview Panel */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-amber-400">Pratinjau Tampilan Pelanggan</p>
                <p className="text-xs text-stone-400 mt-0.5">
                  Beginilah kartu QRIS dan rincian E-Wallet terlihat saat pelanggan checkout.
                </p>
              </div>

              <QrisPreviewCard totalAmount={25000} settings={paymentForm} compact />

              <div className="rounded-xl border border-stone-800 bg-[#111214] p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#F5F2EB]">
                  Ringkasan Nomor E-Wallet · {paymentForm.account_holder_name}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-stone-300 tabular-nums">
                  <div>
                    <span className="text-stone-500 block font-sans text-[11px]">DANA</span>
                    <span>{paymentForm.dana_number}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block font-sans text-[11px]">GoPay</span>
                    <span>{paymentForm.gopay_number}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block font-sans text-[11px]">OVO</span>
                    <span>{paymentForm.ovo_number}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block font-sans text-[11px]">ShopeePay</span>
                    <span>{paymentForm.shopeepay_number}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Menu */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingMenu ? 'Edit Menu' : 'Tambah Menu Baru'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setIsFormOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-stone-800 bg-[#181A1F] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-800">
              <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
                {editingMenu ? `Edit Menu: ${editingMenu.name}` : 'Tambah Menu Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMenu} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">
                  Nama Menu
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Contoh: Sate Ati Ampela"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    Kategori
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, category: e.target.value as MenuCategory }))
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-sm text-[#F5F2EB]"
                  >
                    <option value="Makanan">Makanan</option>
                    <option value="Minuman/Es">Minuman/Es</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    required
                    value={formData.price}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, price: Number(e.target.value) }))
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-sm font-mono text-[#F5F2EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    Stok
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formData.stock}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, stock: Number(e.target.value) }))
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-sm font-mono text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Jelaskan cita rasa atau cara penyajian..."
                  className="w-full rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none p-3 text-sm text-[#F5F2EB] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">
                  Foto Menu (Preset Angkringan)
                </label>
                <select
                  value={formData.image_url}
                  onChange={(e) =>
                    setFormData((f) => ({ ...f, image_url: e.target.value }))
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3 text-sm text-[#F5F2EB]"
                >
                  {PRESET_MENU_IMAGES.map((img) => (
                    <option key={img.label} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                  <option value="">Tanpa Foto (Ikon Kartu)</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-stone-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formData.is_available}
                  onChange={(e) =>
                    setFormData((f) => ({ ...f, is_available: e.target.checked }))
                  }
                  className="w-4 h-4 accent-amber-500 rounded"
                />
                <span>Tampilkan menu tersedia untuk dipesan pelanggan</span>
              </label>

              {formError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-700 text-sm text-stone-300 hover:text-[#F5F2EB] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#111214] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  {savingMenu && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingMenu ? 'Simpan Perubahan' : 'Tambahkan Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Dialog */}
      {deletingMenu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Menu"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setDeletingMenu(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-stone-800 bg-[#181A1F] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-400" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#F5F2EB]">
                  Hapus Menu &ldquo;{deletingMenu.name}&rdquo;?
                </h3>
                <p className="text-sm text-stone-400 mt-1 leading-relaxed">
                  Menu yang sudah dihapus tidak akan muncul lagi di katalog pelanggan.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingMenu(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-700 text-sm text-stone-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={handleConfirmDelete}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-500 hover:bg-red-400 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {deletingBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Ya, Hapus Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Pembatalan & Kerugian (untuk Diproses / Siap Disajikan) */}
      {cancellingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Pembatalan Pesanan"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setCancellingOrder(null)}
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#181A1F] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#F5F2EB]">
                  Batalkan Pesanan {cancellingOrder.queue_code} ({cancellingOrder.order_code})?
                </h3>
                <p className="text-xs sm:text-sm text-stone-300 mt-1 leading-relaxed">
                  Pesanan ini sudah berstatus{' '}
                  <span className="font-semibold text-amber-300">{cancellingOrder.status}</span>{' '}
                  dengan nilai{' '}
                  <span className="font-mono font-bold text-[#F5F2EB]">
                    {formatRupiah(cancellingOrder.total_amount)}
                  </span>
                  . Pilih apakah pembatalan dicatat sebagai kerugian bahan/makanan hangus.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="cancelReason"
                className="block text-xs font-medium text-stone-300 mb-1.5"
              >
                Alasan Pembatalan (opsional)
              </label>
              <input
                id="cancelReason"
                type="text"
                maxLength={200}
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder="Contoh: Pembeli pulang setelah sate selesai dibakar"
                className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB]"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-700 text-xs sm:text-sm text-stone-300 hover:text-[#F5F2EB] cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = cancellingOrder;
                  const reason = cancelReasonInput;
                  setCancellingOrder(null);
                  applyOrderStatusChange(target.id, 'Dibatalkan', {
                    is_loss: false,
                    cancel_reason: reason,
                  });
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-xs sm:text-sm font-semibold text-amber-300 cursor-pointer"
              >
                Batal Biasa (Tanpa Kerugian)
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = cancellingOrder;
                  const reason = cancelReasonInput;
                  setCancellingOrder(null);
                  applyOrderStatusChange(target.id, 'Dibatalkan', {
                    is_loss: true,
                    cancel_reason: reason,
                  });
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs sm:text-sm font-semibold text-white cursor-pointer"
              >
                Hitung sebagai Kerugian
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
