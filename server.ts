import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import type {
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentSettings,
  PaymentStatus,
  UserProfile,
  UserRole,
} from './src/types/index.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredUser extends UserProfile {
  passwordHash: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

// ---------------------------------------------------------------------------
// Password Hashing & HMAC Session Token Helpers
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload: { sub: string; role: UserRole; exp: number }): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): { sub: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Seed Data (Preview Database: 10 Menu Utama, 10 Orders)
// ---------------------------------------------------------------------------
const initialMenus: MenuItem[] = [
  {
    id: 'm-es-milo',
    name: 'Es Milo',
    category: 'Minuman/Es',
    description: 'Minuman cokelat malt dingin dengan taburan bubuk Milo melimpah dan es batu kristal.',
    price: 8000,
    stock: 30,
    is_available: true,
    image_url: '/src/assets/images/menu_es_milo_1796361288883.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-coffee-latte',
    name: 'Es Coffee Latte',
    category: 'Minuman/Es',
    description: 'Espresso house blend dengan susu segar dingin dan sentuhan gula aren untuk teman begadang.',
    price: 12000,
    stock: 22,
    is_available: true,
    image_url: '/src/assets/images/menu_es_coffee_latte_1796022789110.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-pink-lava',
    name: 'Pink Lava',
    category: 'Minuman/Es',
    description: 'Minuman susu dingin creamy berpadu sirup cocopandan mawar yang segar dan legit.',
    price: 8000,
    stock: 25,
    is_available: true,
    image_url: '/src/assets/images/menu_pink_lava_1796022789102.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-es-jeruk',
    name: 'Es Jeruk',
    category: 'Minuman/Es',
    description: 'Perasan jeruk peras segar manis-asam seimbang, disajikan dingin untuk menemani bakaran.',
    price: 5000,
    stock: 45,
    is_available: true,
    image_url: '/src/assets/images/menu_es_teh_jeruk_1796022788259.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-es-teh',
    name: 'Es Teh Manis',
    category: 'Minuman/Es',
    description: 'Seduhan teh melati tubruk khas Jawa dengan gula pasir asli dan es batu kristal dingin.',
    price: 4000,
    stock: 60,
    is_available: true,
    image_url: '/src/assets/images/menu_es_teh_jeruk_1796022788259.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-nasi-hati',
    name: 'Nasi Bakar Isi Hati',
    category: 'Makanan',
    description: 'Nasi gurih santan daun salam dengan isian hati ampela bumbu pedas manis, dibungkus daun pisang bakar.',
    price: 10000,
    stock: 18,
    is_available: true,
    image_url: '/src/assets/images/menu_nasi_bakar_1796022788342.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-nasi-ayam',
    name: 'Nasi Bakar Ayam Suwir',
    category: 'Makanan',
    description: 'Nasi wangi kemangi dengan suwiran daging ayam bumbu rempah dan cabai rawit utuh.',
    price: 11000,
    stock: 24,
    is_available: true,
    image_url: '/src/assets/images/menu_nasi_bakar_1796022788342.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-sate-usus',
    name: 'Sate Usus',
    category: 'Makanan',
    description: 'Usus ayam ungkep bumbu kuning lalu dibakar arang dengan olesan kecap manis gurih.',
    price: 3000,
    stock: 42,
    is_available: true,
    image_url: '/src/assets/images/menu_sate_angkringan_1796022787397.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-sate-kulit',
    name: 'Sate Kulit',
    category: 'Makanan',
    description: 'Kulit ayam pilihan dibakar garing-kenyal di atas bara arang dengan sambal kecap rawit.',
    price: 3500,
    stock: 36,
    is_available: true,
    image_url: '/src/assets/images/menu_sate_angkringan_1796022787397.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
  {
    id: 'm-nasi-polos',
    name: 'Nasi Bakar Polos',
    category: 'Makanan',
    description: 'Nasi gurih berbumbu rempah khas angkringan dibakar wangi daun pisang, pas dipadukan dengan aneka sate.',
    price: 6000,
    stock: 28,
    is_available: true,
    image_url: '/src/assets/images/menu_nasi_bakar_1796022788342.jpg',
    created_at: '2026-11-28T18:00:00.000Z',
  },
];

const initialOrders: Order[] = [
  {
    id: 'ord-1001',
    order_code: 'MK-261129-0101',
    queue_number: 1,
    queue_code: 'A-001',
    user_id: 'cust-raka',
    customer_name: 'Raka Wijaya',
    table_or_type: 'Meja Lesehan 02',
    notes: 'Sate dibakar agak kering, sambal pisah',
    status: 'Selesai',
    payment_method: 'QRIS',
    payment_detail: 'QRIS Angkringan Mamakoe',
    payment_status: 'Lunas',
    is_loss: false,
    cancel_reason: '',
    total_amount: 21500,
    created_at: '2026-11-29T19:15:00.000Z',
    order_items: [
      { id: 'oi-1', order_id: 'ord-1001', menu_id: 'm-nasi-ayam', menu_name: 'Nasi Bakar Ayam Suwir', unit_price: 11000, quantity: 1, subtotal: 11000 },
      { id: 'oi-2', order_id: 'ord-1001', menu_id: 'm-sate-kulit', menu_name: 'Sate Kulit', unit_price: 3500, quantity: 1, subtotal: 3500 },
      { id: 'oi-3', order_id: 'ord-1001', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 1, subtotal: 3000 },
      { id: 'oi-4', order_id: 'ord-1001', menu_id: 'm-es-teh', menu_name: 'Es Teh Manis', unit_price: 4000, quantity: 1, subtotal: 4000 },
    ],
  },
  {
    id: 'ord-1002',
    order_code: 'MK-261129-0102',
    queue_number: 2,
    queue_code: 'A-002',
    user_id: 'cust-bima',
    customer_name: 'Bima Pratama',
    table_or_type: 'Meja Kayu 04',
    notes: 'Es Coffee Latte es batu sedang',
    status: 'Selesai',
    payment_method: 'Cash',
    payment_detail: '',
    payment_status: 'Lunas',
    is_loss: false,
    cancel_reason: '',
    total_amount: 28000,
    created_at: '2026-11-29T19:38:00.000Z',
    order_items: [
      { id: 'oi-5', order_id: 'ord-1002', menu_id: 'm-nasi-hati', menu_name: 'Nasi Bakar Isi Hati', unit_price: 10000, quantity: 1, subtotal: 10000 },
      { id: 'oi-6', order_id: 'ord-1002', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 2, subtotal: 6000 },
      { id: 'oi-7', order_id: 'ord-1002', menu_id: 'm-coffee-latte', menu_name: 'Es Coffee Latte', unit_price: 12000, quantity: 1, subtotal: 12000 },
    ],
  },
  {
    id: 'ord-1003',
    order_code: 'MK-261129-0103',
    queue_number: 3,
    queue_code: 'A-003',
    user_id: 'cust-dimas',
    customer_name: 'Dimas Saputra',
    table_or_type: 'Bungkus (Take Away)',
    notes: 'Minta tusukan dan tisu tambahan',
    status: 'Selesai',
    payment_method: 'E-Wallet',
    payment_detail: 'GoPay',
    payment_status: 'Lunas',
    is_loss: false,
    cancel_reason: '',
    total_amount: 20500,
    created_at: '2026-11-29T20:05:00.000Z',
    order_items: [
      { id: 'oi-8', order_id: 'ord-1003', menu_id: 'm-nasi-polos', menu_name: 'Nasi Bakar Polos', unit_price: 6000, quantity: 1, subtotal: 6000 },
      { id: 'oi-9', order_id: 'ord-1003', menu_id: 'm-sate-kulit', menu_name: 'Sate Kulit', unit_price: 3500, quantity: 1, subtotal: 3500 },
      { id: 'oi-10', order_id: 'ord-1003', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 1, subtotal: 3000 },
      { id: 'oi-11', order_id: 'ord-1003', menu_id: 'm-pink-lava', menu_name: 'Pink Lava', unit_price: 8000, quantity: 1, subtotal: 8000 },
    ],
  },
  {
    id: 'ord-1004',
    order_code: 'MK-261129-0104',
    queue_number: 4,
    queue_code: 'A-004',
    user_id: 'cust-fajar',
    customer_name: 'Fajar Nugroho',
    table_or_type: 'Meja Gerobak 01',
    notes: 'Tanpa kecap berlebih',
    status: 'Siap Disajikan',
    payment_method: 'E-Wallet',
    payment_detail: 'DANA',
    payment_status: 'Menunggu Konfirmasi',
    is_loss: false,
    cancel_reason: '',
    total_amount: 19000,
    created_at: '2026-11-29T20:42:00.000Z',
    order_items: [
      { id: 'oi-12', order_id: 'ord-1004', menu_id: 'm-nasi-ayam', menu_name: 'Nasi Bakar Ayam Suwir', unit_price: 11000, quantity: 1, subtotal: 11000 },
      { id: 'oi-13', order_id: 'ord-1004', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 1, subtotal: 3000 },
      { id: 'oi-14', order_id: 'ord-1004', menu_id: 'm-es-jeruk', menu_name: 'Es Jeruk', unit_price: 5000, quantity: 1, subtotal: 5000 },
    ],
  },
  {
    id: 'ord-1005',
    order_code: 'MK-261129-0105',
    queue_number: 5,
    queue_code: 'A-005',
    user_id: 'cust-bagas',
    customer_name: 'Bagas Ramadhan',
    table_or_type: 'Meja Lesehan 01',
    notes: 'Nasi bakar dipanaskan lagi ya Mas',
    status: 'Diproses',
    payment_method: 'QRIS',
    payment_detail: 'QRIS Angkringan Mamakoe',
    payment_status: 'Menunggu Konfirmasi',
    is_loss: false,
    cancel_reason: '',
    total_amount: 25000,
    created_at: '2026-11-29T21:10:00.000Z',
    order_items: [
      { id: 'oi-15', order_id: 'ord-1005', menu_id: 'm-nasi-hati', menu_name: 'Nasi Bakar Isi Hati', unit_price: 10000, quantity: 1, subtotal: 10000 },
      { id: 'oi-16', order_id: 'ord-1005', menu_id: 'm-sate-kulit', menu_name: 'Sate Kulit', unit_price: 3500, quantity: 2, subtotal: 7000 },
      { id: 'oi-17', order_id: 'ord-1005', menu_id: 'm-es-milo', menu_name: 'Es Milo', unit_price: 8000, quantity: 1, subtotal: 8000 },
    ],
  },
  {
    id: 'ord-1006',
    order_code: 'MK-261129-0106',
    queue_number: 6,
    queue_code: 'A-006',
    user_id: 'cust-gilang',
    customer_name: 'Gilang Permana',
    table_or_type: 'Meja Kayu 03',
    notes: '',
    status: 'Menunggu',
    payment_method: 'Cash',
    payment_detail: '',
    payment_status: 'Belum Bayar',
    is_loss: false,
    cancel_reason: '',
    total_amount: 23000,
    created_at: '2026-11-29T21:28:00.000Z',
    order_items: [
      { id: 'oi-19', order_id: 'ord-1006', menu_id: 'm-nasi-ayam', menu_name: 'Nasi Bakar Ayam Suwir', unit_price: 11000, quantity: 1, subtotal: 11000 },
      { id: 'oi-20', order_id: 'ord-1006', menu_id: 'm-coffee-latte', menu_name: 'Es Coffee Latte', unit_price: 12000, quantity: 1, subtotal: 12000 },
    ],
  },
  {
    id: 'ord-1007',
    order_code: 'MK-261129-0107',
    queue_number: 7,
    queue_code: 'A-007',
    user_id: 'cust-reza',
    customer_name: 'Reza Kurniawan',
    table_or_type: 'Bungkus (Take Away)',
    notes: 'Pink Lava tanpa gula tambahan',
    status: 'Dibatalkan',
    payment_method: 'Cash',
    payment_detail: '',
    payment_status: 'Belum Bayar',
    is_loss: true,
    cancel_reason: 'Pelanggan batal setelah nasi bakar dan sate selesai dibakar',
    total_amount: 17000,
    created_at: '2026-11-29T21:40:00.000Z',
    order_items: [
      { id: 'oi-21', order_id: 'ord-1007', menu_id: 'm-nasi-polos', menu_name: 'Nasi Bakar Polos', unit_price: 6000, quantity: 1, subtotal: 6000 },
      { id: 'oi-22', order_id: 'ord-1007', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 1, subtotal: 3000 },
      { id: 'oi-23', order_id: 'ord-1007', menu_id: 'm-pink-lava', menu_name: 'Pink Lava', unit_price: 8000, quantity: 1, subtotal: 8000 },
    ],
  },
  {
    id: 'ord-1008',
    order_code: 'MK-261129-0108',
    queue_number: 8,
    queue_code: 'A-008',
    user_id: 'cust-arif',
    customer_name: 'Arif Hidayat',
    table_or_type: 'Meja Lesehan 03',
    notes: 'Es Milo bubuk extra di atas',
    status: 'Selesai',
    payment_method: 'Cash',
    payment_detail: '',
    payment_status: 'Lunas',
    is_loss: false,
    cancel_reason: '',
    total_amount: 17500,
    created_at: '2026-11-29T22:02:00.000Z',
    order_items: [
      { id: 'oi-24', order_id: 'ord-1008', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 2, subtotal: 6000 },
      { id: 'oi-25', order_id: 'ord-1008', menu_id: 'm-sate-kulit', menu_name: 'Sate Kulit', unit_price: 3500, quantity: 1, subtotal: 3500 },
      { id: 'oi-26', order_id: 'ord-1008', menu_id: 'm-es-milo', menu_name: 'Es Milo', unit_price: 8000, quantity: 1, subtotal: 8000 },
    ],
  },
  {
    id: 'ord-1009',
    order_code: 'MK-261129-0109',
    queue_number: 9,
    queue_code: 'A-009',
    user_id: 'cust-yoga',
    customer_name: 'Yoga Santoso',
    table_or_type: 'Meja Kayu 02',
    notes: '',
    status: 'Diproses',
    payment_method: 'E-Wallet',
    payment_detail: 'ShopeePay',
    payment_status: 'Menunggu Konfirmasi',
    is_loss: false,
    cancel_reason: '',
    total_amount: 21000,
    created_at: '2026-11-29T22:20:00.000Z',
    order_items: [
      { id: 'oi-27', order_id: 'ord-1009', menu_id: 'm-nasi-hati', menu_name: 'Nasi Bakar Isi Hati', unit_price: 10000, quantity: 1, subtotal: 10000 },
      { id: 'oi-28', order_id: 'ord-1009', menu_id: 'm-sate-kulit', menu_name: 'Sate Kulit', unit_price: 3500, quantity: 2, subtotal: 7000 },
      { id: 'oi-29', order_id: 'ord-1009', menu_id: 'm-es-teh', menu_name: 'Es Teh Manis', unit_price: 4000, quantity: 1, subtotal: 4000 },
    ],
  },
  {
    id: 'ord-1010',
    order_code: 'MK-261129-0110',
    queue_number: 10,
    queue_code: 'A-010',
    user_id: 'cust-ilham',
    customer_name: 'Ilham Maulana',
    table_or_type: 'Meja Gerobak 02',
    notes: 'Pedas mantap',
    status: 'Menunggu',
    payment_method: 'Cash',
    payment_detail: '',
    payment_status: 'Belum Bayar',
    is_loss: false,
    cancel_reason: '',
    total_amount: 25000,
    created_at: '2026-11-29T22:45:00.000Z',
    order_items: [
      { id: 'oi-30', order_id: 'ord-1010', menu_id: 'm-nasi-ayam', menu_name: 'Nasi Bakar Ayam Suwir', unit_price: 11000, quantity: 1, subtotal: 11000 },
      { id: 'oi-31', order_id: 'ord-1010', menu_id: 'm-sate-usus', menu_name: 'Sate Usus', unit_price: 3000, quantity: 2, subtotal: 6000 },
      { id: 'oi-32', order_id: 'ord-1010', menu_id: 'm-pink-lava', menu_name: 'Pink Lava', unit_price: 8000, quantity: 1, subtotal: 8000 },
    ],
  },
];

// In-memory store (zero hardcoded passwords or unreachable boot credentials)
const users = new Map<string, StoredUser>();
const menus: MenuItem[] = structuredClone(initialMenus);
const orders: Order[] = structuredClone(initialOrders);
let nextQueueNumber = 11;
let paymentSettings: PaymentSettings = {
  id: 1,
  qris_image_url: '',
  qris_merchant_name: 'Angkringan Mamakoe',
  dana_number: '0812-0000-1122',
  gopay_number: '0812-0000-1122',
  ovo_number: '0813-0000-3344',
  shopeepay_number: '0813-0000-3344',
  account_holder_name: 'Angkringan Mamakoe (Admin)',
  updated_at: new Date().toISOString(),
};

function hasAdminAccount(): boolean {
  for (const u of users.values()) {
    if (u.role === 'admin') return true;
  }
  return false;
}

function sanitizeUser(u: StoredUser): UserProfile {
  return {
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    created_at: u.created_at,
  };
}

// ---------------------------------------------------------------------------
// Auth & RBAC Middleware
// ---------------------------------------------------------------------------
function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi kedaluwarsa atau tidak valid. Silakan masuk ulang.' });
    return;
  }
  const user = users.get(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus pengelola (Admin) Angkringan Mamakoe.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // -------------------------------------------------------------------------
  // Auth Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      adminClaimed: hasAdminAccount(),
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    if (hasAdminAccount()) {
      res.status(403).json({ error: 'Akun Admin sudah terdaftar. Gunakan menu Masuk atau hubungkan Supabase.' });
      return;
    }
    const { full_name, email, phone, password } = req.body || {};
    const cleanName = typeof full_name === 'string' ? full_name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Nama pengelola minimal 2 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    for (const existing of users.values()) {
      if (existing.email === cleanEmail) {
        res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
        return;
      }
    }

    const newAdmin: StoredUser = {
      id: `adm-${crypto.randomUUID()}`,
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'admin',
      created_at: new Date().toISOString(),
      passwordHash: hashPassword(cleanPass),
    };
    users.set(newAdmin.id, newAdmin);

    const token = signToken({
      sub: newAdmin.id,
      role: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });
    res.status(201).json({ user: sanitizeUser(newAdmin), token });
  });

  app.post('/api/auth/register', (req, res) => {
    const { full_name, email, phone, password } = req.body || {};
    const cleanName = typeof full_name === 'string' ? full_name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    for (const existing of users.values()) {
      if (existing.email === cleanEmail) {
        res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk dengan akun Anda.' });
        return;
      }
    }

    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'user',
      created_at: new Date().toISOString(),
      passwordHash: hashPassword(cleanPass),
    };
    users.set(newUser.id, newUser);

    const token = signToken({
      sub: newUser.id,
      role: 'user',
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });
    res.status(201).json({ user: sanitizeUser(newUser), token });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (!cleanEmail || !cleanPass) {
      res.status(400).json({ error: 'Email dan password wajib diisi.' });
      return;
    }

    let found: StoredUser | undefined;
    for (const u of users.values()) {
      if (u.email === cleanEmail) {
        found = u;
        break;
      }
    }

    if (!found || !verifyPassword(cleanPass, found.passwordHash)) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const token = signToken({
      sub: found.id,
      role: found.role,
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });
    res.json({ user: sanitizeUser(found), token });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  // -------------------------------------------------------------------------
  // Public Menu Read
  // -------------------------------------------------------------------------
  app.get('/api/menus', (_req, res) => {
    res.json({ menus });
  });

  // -------------------------------------------------------------------------
  // Admin Menu CRUD (Protected: Admin Only)
  // -------------------------------------------------------------------------
  app.post('/api/admin/menus', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { name, category, description, price, stock, is_available, image_url } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanCat: MenuCategory = category === 'Minuman/Es' ? 'Minuman/Es' : 'Makanan';
    const cleanDesc = typeof description === 'string' ? description.trim() : '';
    const numPrice = Number(price);
    const numStock = Number(stock);

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Nama menu minimal 2 karakter.' });
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 500) {
      res.status(400).json({ error: 'Harga menu minimal Rp 500.' });
      return;
    }
    if (!Number.isInteger(numStock) || numStock < 0) {
      res.status(400).json({ error: 'Stok harus bilangan bulat >= 0.' });
      return;
    }

    const cleanImage = typeof image_url === 'string' && (image_url.startsWith('/src/') || image_url.startsWith('https://'))
      ? image_url.trim()
      : '';

    const newMenu: MenuItem = {
      id: `m-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      category: cleanCat,
      description: cleanDesc,
      price: Math.round(numPrice),
      stock: numStock,
      is_available: Boolean(is_available) && numStock > 0,
      image_url: cleanImage,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    menus.unshift(newMenu);
    res.status(201).json({ menu: newMenu });
  });

  app.patch('/api/admin/menus/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = menus.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }
    const existing = menus[idx];
    const body = req.body || {};

    const nextName = typeof body.name === 'string' ? body.name.trim() : existing.name;
    const nextCat: MenuCategory =
      body.category === 'Makanan' || body.category === 'Minuman/Es' ? body.category : existing.category;
    const nextDesc = typeof body.description === 'string' ? body.description.trim() : existing.description;
    const nextPrice = body.price !== undefined ? Number(body.price) : existing.price;
    const nextStock = body.stock !== undefined ? Number(body.stock) : existing.stock;

    if (nextName.length < 2) {
      res.status(400).json({ error: 'Nama menu minimal 2 karakter.' });
      return;
    }
    if (!Number.isFinite(nextPrice) || nextPrice < 500) {
      res.status(400).json({ error: 'Harga menu minimal Rp 500.' });
      return;
    }
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      res.status(400).json({ error: 'Stok harus bilangan bulat >= 0.' });
      return;
    }

    const nextImage =
      typeof body.image_url === 'string'
        ? body.image_url.startsWith('/src/') || body.image_url.startsWith('https://') || body.image_url === ''
          ? body.image_url.trim()
          : existing.image_url
        : existing.image_url;

    const nextAvailable =
      nextStock === 0
        ? false
        : body.is_available !== undefined
          ? Boolean(body.is_available)
          : existing.is_available;

    const updated: MenuItem = {
      ...existing,
      name: nextName,
      category: nextCat,
      description: nextDesc,
      price: Math.round(nextPrice),
      stock: nextStock,
      is_available: nextAvailable,
      image_url: nextImage,
      updated_at: new Date().toISOString(),
    };
    menus[idx] = updated;
    res.json({ menu: updated });
  });

  app.delete('/api/admin/menus/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = menus.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }
    menus.splice(idx, 1);
    res.json({ deleted: true });
  });

  // -------------------------------------------------------------------------
  // Orders Endpoints (User Own Orders & Checkout / Admin All Orders)
  // -------------------------------------------------------------------------
  app.get('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const userOrders = orders.filter((o) => o.user_id === req.authUser!.id);
    res.json({ orders: userOrders });
  });

  app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const { table_or_type, notes, items, payment_method, payment_detail } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Keranjang pesanan masih kosong.' });
      return;
    }

    const allowedMethods: PaymentMethod[] = ['Cash', 'QRIS', 'E-Wallet'];
    const method: PaymentMethod = allowedMethods.includes(payment_method) ? payment_method : 'Cash';
    const allowedProviders = ['DANA', 'GoPay', 'OVO', 'ShopeePay'];
    const rawDetail = typeof payment_detail === 'string' ? payment_detail.trim() : '';

    if (method === 'E-Wallet' && !allowedProviders.includes(rawDetail)) {
      res.status(400).json({ error: 'Pilih provider E-Wallet (DANA, GoPay, OVO, atau ShopeePay).' });
      return;
    }

    const detail =
      method === 'E-Wallet'
        ? rawDetail
        : method === 'QRIS'
          ? rawDetail || 'QRIS Angkringan Mamakoe'
          : '';
    const initialPaymentStatus: PaymentStatus =
      method === 'Cash' ? 'Belum Bayar' : 'Menunggu Konfirmasi';

    // Validate all items and stock before mutating
    const resolvedItems: { menu: MenuItem; qty: number }[] = [];
    for (const raw of items) {
      const menuId = typeof raw?.menu_id === 'string' ? raw.menu_id : '';
      const qty = Number(raw?.quantity);
      if (!menuId || !Number.isInteger(qty) || qty <= 0) {
        res.status(400).json({ error: 'Format item pesanan tidak valid.' });
        return;
      }
      const foundMenu = menus.find((m) => m.id === menuId);
      if (!foundMenu) {
        res.status(404).json({ error: 'Salah satu menu tidak ditemukan.' });
        return;
      }
      if (!foundMenu.is_available || foundMenu.stock < qty) {
        res.status(409).json({
          error: `Stok "${foundMenu.name}" tidak mencukupi (tersisa ${foundMenu.stock}).`,
        });
        return;
      }
      resolvedItems.push({ menu: foundMenu, qty });
    }

    const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date();
    const codeSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const orderCode = `MK-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${codeSuffix}`;

    let totalAmount = 0;
    const orderItems: OrderItem[] = resolvedItems.map(({ menu, qty }) => {
      menu.stock -= qty;
      if (menu.stock === 0) menu.is_available = false;
      const subtotal = menu.price * qty;
      totalAmount += subtotal;
      return {
        id: `oi-${crypto.randomUUID().slice(0, 8)}`,
        order_id: orderId,
        menu_id: menu.id,
        menu_name: menu.name,
        unit_price: menu.price,
        quantity: qty,
        subtotal,
      };
    });

    const qNum = nextQueueNumber++;
    const queueCode = `A-${String(qNum).padStart(3, '0')}`;

    const newOrder: Order = {
      id: orderId,
      order_code: orderCode,
      queue_number: qNum,
      queue_code: queueCode,
      user_id: req.authUser!.id,
      customer_name: req.authUser!.full_name,
      table_or_type: typeof table_or_type === 'string' && table_or_type.trim() ? table_or_type.trim() : 'Nongkrong di Tempat',
      notes: typeof notes === 'string' ? notes.trim().slice(0, 200) : '',
      status: 'Menunggu',
      payment_method: method,
      payment_detail: detail,
      payment_status: initialPaymentStatus,
      is_loss: false,
      cancel_reason: '',
      total_amount: totalAmount,
      created_at: now.toISOString(),
      order_items: orderItems,
    };

    orders.unshift(newOrder);
    res.status(201).json({ order: newOrder });
  });

  app.get('/api/payment-settings', (_req, res) => {
    res.json({ settings: paymentSettings });
  });

  app.put('/api/admin/payment-settings', requireAuth, requireAdmin, (req, res) => {
    const body = req.body || {};
    const rawUrl = typeof body.qris_image_url === 'string' ? body.qris_image_url.trim() : '';
    if (
      rawUrl &&
      !rawUrl.startsWith('https://') &&
      !rawUrl.startsWith('http://') &&
      !rawUrl.startsWith('/src/')
    ) {
      res.status(400).json({ error: 'URL gambar QRIS harus diawali dengan https:// atau /src/.' });
      return;
    }

    const cleanField = (val: unknown, fallback: string, maxLen = 80) =>
      typeof val === 'string' && val.trim() ? val.trim().slice(0, maxLen) : fallback;

    paymentSettings = {
      id: 1,
      qris_image_url: rawUrl,
      qris_merchant_name: cleanField(body.qris_merchant_name, paymentSettings.qris_merchant_name, 80),
      dana_number: cleanField(body.dana_number, paymentSettings.dana_number, 30),
      gopay_number: cleanField(body.gopay_number, paymentSettings.gopay_number, 30),
      ovo_number: cleanField(body.ovo_number, paymentSettings.ovo_number, 30),
      shopeepay_number: cleanField(body.shopeepay_number, paymentSettings.shopeepay_number, 30),
      account_holder_name: cleanField(
        body.account_holder_name,
        paymentSettings.account_holder_name,
        80
      ),
      updated_at: new Date().toISOString(),
    };
    res.json({ settings: paymentSettings });
  });

  app.get('/api/admin/orders', requireAuth, requireAdmin, (_req, res) => {
    res.json({ orders });
  });

  app.patch('/api/admin/orders/:id/status', requireAuth, requireAdmin, (req, res) => {
    const allowed: OrderStatus[] = ['Menunggu', 'Diproses', 'Siap Disajikan', 'Selesai', 'Dibatalkan'];
    const allowedPayments: PaymentStatus[] = ['Belum Bayar', 'Menunggu Konfirmasi', 'Lunas'];
    const nextStatus = req.body?.status;
    const nextPaymentStatus = req.body?.payment_status;
    const nextIsLoss = req.body?.is_loss;
    const nextCancelReason = req.body?.cancel_reason;

    if (nextStatus !== undefined && !allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Status pesanan tidak valid.' });
      return;
    }
    if (nextPaymentStatus !== undefined && !allowedPayments.includes(nextPaymentStatus)) {
      res.status(400).json({ error: 'Status pembayaran tidak valid.' });
      return;
    }
    if (nextStatus === undefined && nextPaymentStatus === undefined) {
      res.status(400).json({ error: 'Pilih status pesanan atau status pembayaran yang ingin diubah.' });
      return;
    }

    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (nextStatus !== undefined) {
      order.status = nextStatus;
      if (nextStatus === 'Dibatalkan') {
        order.is_loss = Boolean(nextIsLoss);
        order.cancel_reason =
          typeof nextCancelReason === 'string' ? nextCancelReason.trim().slice(0, 200) : '';
      } else {
        order.is_loss = false;
        order.cancel_reason = '';
      }
    }
    if (nextPaymentStatus !== undefined) order.payment_status = nextPaymentStatus;
    res.json({ order });
  });

  app.patch('/api/admin/orders/:id/payment', requireAuth, requireAdmin, (req, res) => {
    const allowedPayments: PaymentStatus[] = ['Belum Bayar', 'Menunggu Konfirmasi', 'Lunas'];
    const nextPaymentStatus = req.body?.payment_status;
    if (!allowedPayments.includes(nextPaymentStatus)) {
      res.status(400).json({ error: 'Status pembayaran tidak valid.' });
      return;
    }
    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    order.payment_status = nextPaymentStatus;
    res.json({ order });
  });

  // -------------------------------------------------------------------------
  // Vite Dev Middleware or Static Production Build
  // -------------------------------------------------------------------------
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Angkringan Mamakoe berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
