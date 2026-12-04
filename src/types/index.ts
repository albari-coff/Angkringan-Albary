export type UserRole = 'user' | 'admin';

export type MenuCategory = 'Makanan' | 'Minuman/Es';

export type OrderStatus =
  | 'Menunggu'
  | 'Diproses'
  | 'Siap Disajikan'
  | 'Selesai'
  | 'Dibatalkan';

export type PaymentMethod = 'Cash' | 'QRIS' | 'E-Wallet';

export type EWalletProvider = 'DANA' | 'GoPay' | 'OVO' | 'ShopeePay';

export type PaymentStatus = 'Belum Bayar' | 'Menunggu Konfirmasi' | 'Lunas';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  created_at?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  stock: number;
  is_available: boolean;
  image_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface CartItem {
  menu: MenuItem;
  quantity: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_id: string;
  menu_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: string;
  order_code: string;
  queue_number: number;
  queue_code: string;
  user_id: string;
  customer_name: string;
  table_or_type: string;
  notes: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_detail: string;
  payment_status: PaymentStatus;
  is_loss: boolean;
  cancel_reason: string;
  total_amount: number;
  created_at: string;
  order_items: OrderItem[];
}

export interface PaymentSettings {
  id: number;
  qris_image_url: string;
  qris_merchant_name: string;
  dana_number: string;
  gopay_number: string;
  ovo_number: string;
  shopeepay_number: string;
  account_holder_name: string;
  updated_at?: string;
}

export interface MenuFormPayload {
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  stock: number;
  is_available: boolean;
  image_url: string;
}

export const PRESET_MENU_IMAGES: { label: string; url: string }[] = [
  {
    label: 'Sate Angkringan (Usus / Kulit)',
    url: '/src/assets/images/menu_sate_angkringan_1796022787397.jpg',
  },
  {
    label: 'Nasi Bakar Daun Pisang',
    url: '/src/assets/images/menu_nasi_bakar_1796022788342.jpg',
  },
  {
    label: 'Es Milo',
    url: '/src/assets/images/menu_es_milo_1796361288883.jpg',
  },
  {
    label: 'Es Teh Manis / Es Jeruk',
    url: '/src/assets/images/menu_es_teh_jeruk_1796022788259.jpg',
  },
  {
    label: 'Pink Lava',
    url: '/src/assets/images/menu_pink_lava_1796022789102.jpg',
  },
  {
    label: 'Es Coffee Latte',
    url: '/src/assets/images/menu_es_coffee_latte_1796022789110.jpg',
  },
];

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_angkringan_night_1796022787216.jpg';

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDateTimeID(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
