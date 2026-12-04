import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabaseClient';
import { DEFAULT_PAYMENT_SETTINGS } from '../config/paymentConfig';
import type {
  MenuFormPayload,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentSettings,
  PaymentStatus,
  UserProfile,
} from '../types';

export interface AuthResult {
  user: UserProfile;
  token: string | null;
}

export interface RegisterResult {
  user: UserProfile | null;
  token: string | null;
  requiresEmailVerification?: boolean;
  message?: string;
}

function translateSignUpError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Email sudah terdaftar. Silakan masuk dengan akun Anda.';
  }
  return translateAuthError(rawMessage);
}

function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Email sudah terdaftar. Silakan masuk dengan akun Anda.';
  }
  if (msg.includes('invalid login credentials')) {
    return 'Email atau password salah.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Silakan cek kotak masuk email Anda terlebih dahulu.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return 'Password terlalu pendek. Gunakan minimal 6 karakter.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
    return 'Format email tidak valid.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.';
  }
  if (msg.includes('invalid path specified in request url')) {
    return 'URL Supabase tidak valid. Pastikan VITE_SUPABASE_URL hanya berisi URL root proyek (tanpa akhiran /rest/v1).';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
    return 'Gagal terhubung ke server Supabase. Periksa koneksi internet dan konfigurasi VITE_SUPABASE_URL.';
  }
  return rawMessage || 'Terjadi kendala saat autentikasi. Silakan coba lagi.';
}

function translateDatabaseError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('invalid path specified in request url')) {
    return 'URL Supabase tidak valid. Pastikan VITE_SUPABASE_URL hanya berisi URL root proyek (tanpa akhiran /rest/v1).';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
    return 'Gagal terhubung ke database Supabase. Periksa koneksi internet serta VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.';
  }
  if (msg.includes('invalid api key') || msg.includes('no api key found') || msg.includes('invalid jwt')) {
    return 'Kunci akses Supabase (VITE_SUPABASE_ANON_KEY) tidak valid atau ditolak server.';
  }
  if (msg.includes('could not find the table') || msg.includes('does not exist')) {
    return 'Tabel database belum tersedia di Supabase. Pastikan skema SQL tabel menus, orders, dan order_items sudah dijalankan.';
  }
  if (msg.includes('permission denied') || msg.includes('row-level security')) {
    return 'Akses ditolak oleh kebijakan keamanan database (RLS).';
  }
  return rawMessage || 'Gagal berkomunikasi dengan database Supabase.';
}

function assertNoSupabaseConfigError() {
  if (supabaseConfigError) {
    throw new Error(supabaseConfigError);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan pada server.');
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Auth Service
// ---------------------------------------------------------------------------
export async function checkPreviewAdminStatus(): Promise<{ adminClaimed: boolean }> {
  if (isSupabaseConfigured) {
    return { adminClaimed: true };
  }
  return apiRequest<{ adminClaimed: boolean }>('/api/auth/status');
}

export async function claimFirstAdmin(payload: {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<AuthResult> {
  if (isSupabaseConfigured) {
    throw new Error('Mode Supabase aktif.');
  }
  return apiRequest<AuthResult>('/api/auth/claim-admin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerUser(payload: {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<RegisterResult> {
  assertNoSupabaseConfigError();
  const cleanName = payload.full_name.trim();
  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanPhone = payload.phone.trim();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: payload.password,
      options: {
        data: {
          full_name: cleanName,
          phone: cleanPhone,
        },
      },
    });
    if (error) throw new Error(translateSignUpError(error.message));
    if (!data.user) throw new Error('Registrasi gagal. Silakan coba lagi.');

    // Jika Supabase mengaktifkan verifikasi email, session belum langsung dibuat
    if (!data.session) {
      return {
        user: null,
        token: null,
        requiresEmailVerification: true,
        message:
          'Pendaftaran berhasil! Silakan cek kotak masuk email Anda untuk konfirmasi sebelum masuk.',
      };
    }

    // Trigger database on_auth_user_created otomatis membuat baris profiles.
    // Jika pembacaan profiles sempat gagal/terlambat, pendaftaran tetap dianggap sukses.
    let profile: UserProfile = {
      id: data.user.id,
      full_name: cleanName,
      email: data.user.email || cleanEmail,
      phone: cleanPhone,
      role: 'user',
    };

    try {
      profile = await fetchSupabaseProfile(
        data.user.id,
        data.user.email || cleanEmail,
        cleanName,
        cleanPhone
      );
    } catch {
      // Abaikan error sementara saat membaca profil agar status sukses signUp tetap terjaga
    }

    return { user: profile, token: data.session.access_token };
  }

  return apiRequest<AuthResult>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: payload.password,
    }),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  assertNoSupabaseConfigError();
  const cleanEmail = payload.email.trim().toLowerCase();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: payload.password,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (!data.user || !data.session) {
      throw new Error('Gagal memulai sesi login. Silakan coba lagi.');
    }
    const profile = await fetchSupabaseProfile(
      data.user.id,
      data.user.email || cleanEmail,
      data.user.user_metadata?.full_name || 'Pelanggan Mamakoe',
      data.user.user_metadata?.phone || ''
    );
    return { user: profile, token: data.session.access_token };
  }

  return apiRequest<AuthResult>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: cleanEmail, password: payload.password }),
  });
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
  }
}

export async function fetchSupabaseProfile(
  userId: string,
  fallbackEmail: string,
  fallbackName: string,
  fallbackPhone = ''
): Promise<UserProfile> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  // Retry singkat untuk memberi waktu trigger database on_auth_user_created selesai
  const maxAttempts = 4;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      if (attempt < maxAttempts - 1) {
        await sleep(300);
        continue;
      }
      return {
        id: userId,
        full_name: fallbackName,
        email: fallbackEmail,
        phone: fallbackPhone,
        role: 'user',
      };
    }

    if (data) {
      return {
        id: data.id,
        full_name: data.full_name || fallbackName,
        email: data.email || fallbackEmail,
        phone: data.phone || fallbackPhone,
        role: data.role === 'admin' ? 'admin' : 'user',
        created_at: data.created_at,
      };
    }

    if (attempt < maxAttempts - 1) {
      await sleep(300);
    }
  }

  // Fallback aman sebagai 'user' jika baris profile belum selesai dibuat trigger
  return {
    id: userId,
    full_name: fallbackName,
    email: fallbackEmail,
    phone: fallbackPhone,
    role: 'user',
  };
}

// ---------------------------------------------------------------------------
// Menu Service
// ---------------------------------------------------------------------------
export async function fetchMenus(): Promise<MenuItem[]> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('menus')
        .select('*')
        .order('category', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw new Error(translateDatabaseError(error.message));
      return (data || []) as MenuItem[];
    } catch (err) {
      throw new Error(
        translateDatabaseError(err instanceof Error ? err.message : 'Gagal memuat menu dari Supabase.')
      );
    }
  }

  const res = await apiRequest<{ menus: MenuItem[] }>('/api/menus');
  return res.menus;
}

export async function createMenu(payload: MenuFormPayload, token: string | null): Promise<MenuItem> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('menus')
      .insert([
        {
          ...payload,
          is_available: payload.stock > 0 ? payload.is_available : false,
        },
      ])
      .select()
      .single();
    if (error) throw new Error(translateDatabaseError(error.message));
    return data as MenuItem;
  }

  const res = await apiRequest<{ menu: MenuItem }>(
    '/api/admin/menus',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
  return res.menu;
}

export async function updateMenu(
  id: string,
  payload: Partial<MenuFormPayload>,
  token: string | null
): Promise<MenuItem> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('menus')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(translateDatabaseError(error.message));
    return data as MenuItem;
  }

  const res = await apiRequest<{ menu: MenuItem }>(
    `/api/admin/menus/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    token
  );
  return res.menu;
}

export async function deleteMenu(id: string, token: string | null): Promise<void> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('menus').delete().eq('id', id);
    if (error) throw new Error(translateDatabaseError(error.message));
    return;
  }

  await apiRequest<{ deleted: boolean }>(
    `/api/admin/menus/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token
  );
}

// ---------------------------------------------------------------------------
// Order Service
// ---------------------------------------------------------------------------
function normalizeOrder(raw: Partial<Order> & Record<string, unknown>): Order {
  const paymentMethod: PaymentMethod =
    raw.payment_method === 'QRIS' || raw.payment_method === 'E-Wallet' ? raw.payment_method : 'Cash';
  const paymentStatus: PaymentStatus =
    raw.payment_status === 'Lunas' ||
    raw.payment_status === 'Menunggu Konfirmasi' ||
    raw.payment_status === 'Belum Bayar'
      ? raw.payment_status
      : paymentMethod === 'Cash'
        ? 'Belum Bayar'
        : 'Menunggu Konfirmasi';
  const queueNum = Number(raw.queue_number ?? 0);
  const rawQueueCode = typeof raw.queue_code === 'string' ? raw.queue_code.trim() : '';
  const queueCode =
    rawQueueCode || (queueNum > 0 ? `A-${String(queueNum).padStart(3, '0')}` : 'A-000');

  return {
    id: String(raw.id ?? ''),
    order_code: String(raw.order_code ?? ''),
    queue_number: queueNum,
    queue_code: queueCode,
    user_id: String(raw.user_id ?? ''),
    customer_name: String(raw.customer_name ?? 'Pelanggan Mamakoe'),
    table_or_type: String(raw.table_or_type ?? 'Nongkrong di Tempat'),
    notes: String(raw.notes ?? ''),
    status: (raw.status as OrderStatus) || 'Menunggu',
    payment_method: paymentMethod,
    payment_detail: String(raw.payment_detail ?? ''),
    payment_status: paymentStatus,
    is_loss: Boolean(raw.is_loss),
    cancel_reason: String(raw.cancel_reason ?? ''),
    total_amount: Number(raw.total_amount ?? 0),
    created_at: String(raw.created_at ?? new Date().toISOString()),
    order_items: Array.isArray(raw.order_items) ? raw.order_items : [],
  };
}

function isRpcMissingOrMismatch(errMsg: string): boolean {
  const m = errMsg.toLowerCase();
  return (
    m.includes('could not find the function') ||
    m.includes('schema cache') ||
    m.includes('does not exist') ||
    m.includes('42883')
  );
}

export async function createOrder(
  payload: {
    table_or_type: string;
    notes: string;
    payment_method: PaymentMethod;
    payment_detail: string;
    items: { menu_id: string; quantity: number }[];
  },
  token: string | null
): Promise<Order> {
  assertNoSupabaseConfigError();
  const safeMethod: PaymentMethod =
    payload.payment_method === 'QRIS' || payload.payment_method === 'E-Wallet'
      ? payload.payment_method
      : 'Cash';
  const safeDetail =
    safeMethod === 'E-Wallet'
      ? payload.payment_detail.trim()
      : safeMethod === 'QRIS'
        ? payload.payment_detail.trim() || 'QRIS Angkringan Mamakoe'
        : '';
  const initialPaymentStatus: PaymentStatus =
    safeMethod === 'Cash' ? 'Belum Bayar' : 'Menunggu Konfirmasi';

  if (isSupabaseConfigured && supabase) {
    // 1. Coba RPC 5-parameter (dengan payment_method & payment_detail)
    let orderId: string | null = null;
    const rpc5 = await supabase.rpc('create_order_with_items', {
      p_table_or_type: payload.table_or_type,
      p_notes: payload.notes,
      p_items: payload.items,
      p_payment_method: safeMethod,
      p_payment_detail: safeDetail,
    });

    if (!rpc5.error && rpc5.data) {
      orderId = String(rpc5.data);
    } else if (rpc5.error && isRpcMissingOrMismatch(rpc5.error.message)) {
      // 2. Fallback RPC 3-parameter jika fungsi DB belum diperbarui
      const rpc3 = await supabase.rpc('create_order_with_items', {
        p_table_or_type: payload.table_or_type,
        p_notes: payload.notes,
        p_items: payload.items,
      });

      if (!rpc3.error && rpc3.data) {
        orderId = String(rpc3.data);
        // Coba simpan kolom pembayaran jika policy mengizinkan
        await supabase
          .from('orders')
          .update({
            payment_method: safeMethod,
            payment_detail: safeDetail,
            payment_status: initialPaymentStatus,
          })
          .eq('id', orderId);
      } else if (rpc3.error && isRpcMissingOrMismatch(rpc3.error.message)) {
        // 3. Fallback insert langsung ke tabel orders & order_items sesuai RLS
        const { data: authData } = await supabase.auth.getUser();
        if (!authData.user) {
          throw new Error('Silakan masuk terlebih dahulu untuk membuat pesanan.');
        }

        const menuIds = payload.items.map((i) => i.menu_id);
        const { data: dbMenus, error: menuErr } = await supabase
          .from('menus')
          .select('id, name, price, stock, is_available')
          .in('id', menuIds);
        if (menuErr) throw new Error(translateDatabaseError(menuErr.message));

        const menuMap = new Map((dbMenus || []).map((m) => [m.id, m]));
        let totalAmount = 0;
        const preparedItems: {
          menu_id: string;
          menu_name: string;
          unit_price: number;
          quantity: number;
          subtotal: number;
          next_stock: number;
        }[] = [];

        for (const reqItem of payload.items) {
          const found = menuMap.get(reqItem.menu_id);
          if (!found) throw new Error('Salah satu menu yang dipilih tidak ditemukan.');
          if (!found.is_available || found.stock < reqItem.quantity) {
            throw new Error(`Stok menu "${found.name}" tidak mencukupi (tersisa ${found.stock}).`);
          }
          const subtotal = found.price * reqItem.quantity;
          totalAmount += subtotal;
          preparedItems.push({
            menu_id: found.id,
            menu_name: found.name,
            unit_price: found.price,
            quantity: reqItem.quantity,
            subtotal,
            next_stock: found.stock - reqItem.quantity,
          });
        }

        const profile = await fetchSupabaseProfile(
          authData.user.id,
          authData.user.email || '',
          authData.user.user_metadata?.full_name || 'Pelanggan Mamakoe',
          authData.user.user_metadata?.phone || ''
        );

        const now = new Date();
        const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
        const orderCode = `MK-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${suffix}`;

        const { data: insertedOrder, error: orderErr } = await supabase
          .from('orders')
          .insert([
            {
              order_code: orderCode,
              user_id: authData.user.id,
              customer_name: profile.full_name,
              table_or_type: payload.table_or_type || 'Nongkrong di Tempat',
              notes: payload.notes.trim(),
              status: 'Menunggu',
              payment_method: safeMethod,
              payment_detail: safeDetail,
              payment_status: initialPaymentStatus,
              total_amount: totalAmount,
            },
          ])
          .select('id')
          .single();

        if (orderErr || !insertedOrder) {
          throw new Error(translateDatabaseError(orderErr?.message || 'Gagal menyimpan pesanan.'));
        }
        orderId = String(insertedOrder.id);

        const { error: itemsErr } = await supabase.from('order_items').insert(
          preparedItems.map((it) => ({
            order_id: orderId,
            menu_id: it.menu_id,
            menu_name: it.menu_name,
            unit_price: it.unit_price,
            quantity: it.quantity,
            subtotal: it.subtotal,
          }))
        );
        if (itemsErr) throw new Error(translateDatabaseError(itemsErr.message));

        // Best-effort stock decrement jika policy mengizinkan
        for (const it of preparedItems) {
          await supabase
            .from('menus')
            .update({ stock: it.next_stock, is_available: it.next_stock > 0 })
            .eq('id', it.menu_id);
        }
      } else if (rpc3.error) {
        throw new Error(translateDatabaseError(rpc3.error.message));
      }
    } else if (rpc5.error) {
      throw new Error(translateDatabaseError(rpc5.error.message));
    }

    if (!orderId) {
      throw new Error('Pesanan gagal dibuat. Silakan coba lagi.');
    }

    const { data: orderData, error: fetchError } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .single();
    if (fetchError) throw new Error(translateDatabaseError(fetchError.message));
    return normalizeOrder({
      ...orderData,
      payment_method: orderData.payment_method || safeMethod,
      payment_detail: orderData.payment_detail ?? safeDetail,
      payment_status: orderData.payment_status || initialPaymentStatus,
    });
  }

  const res = await apiRequest<{ order: Order }>(
    '/api/orders',
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        payment_method: safeMethod,
        payment_detail: safeDetail,
      }),
    },
    token
  );
  return normalizeOrder(res.order as unknown as Record<string, unknown>);
}

export async function fetchMyOrders(token: string | null): Promise<Order[]> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return [];
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('user_id', authData.user.id)
      .order('created_at', { ascending: false });
    if (error) throw new Error(translateDatabaseError(error.message));
    return (data || []).map((row) => normalizeOrder(row as Record<string, unknown>));
  }

  const res = await apiRequest<{ orders: Order[] }>('/api/orders', {}, token);
  return (res.orders || []).map((row) => normalizeOrder(row as unknown as Record<string, unknown>));
}

export async function fetchAllOrdersAdmin(token: string | null): Promise<Order[]> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false });
    if (error) throw new Error(translateDatabaseError(error.message));
    return (data || []).map((row) => normalizeOrder(row as Record<string, unknown>));
  }

  const res = await apiRequest<{ orders: Order[] }>('/api/admin/orders', {}, token);
  return (res.orders || []).map((row) => normalizeOrder(row as unknown as Record<string, unknown>));
}

export async function updateOrderStatusAdmin(
  orderId: string,
  status: OrderStatus,
  token: string | null,
  options?: { is_loss?: boolean; cancel_reason?: string }
): Promise<Order> {
  assertNoSupabaseConfigError();
  const isLoss = status === 'Dibatalkan' ? Boolean(options?.is_loss) : false;
  const cancelReason =
    status === 'Dibatalkan' ? (options?.cancel_reason ?? '').trim().slice(0, 200) : '';

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .update({
        status,
        is_loss: isLoss,
        cancel_reason: cancelReason,
      })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();
    if (error) throw new Error(translateDatabaseError(error.message));
    return normalizeOrder(data as Record<string, unknown>);
  }

  const res = await apiRequest<{ order: Order }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        is_loss: isLoss,
        cancel_reason: cancelReason,
      }),
    },
    token
  );
  return normalizeOrder(res.order as unknown as Record<string, unknown>);
}

export async function updateOrderPaymentStatusAdmin(
  orderId: string,
  payment_status: PaymentStatus,
  token: string | null
): Promise<Order> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .update({ payment_status })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();
    if (error) throw new Error(translateDatabaseError(error.message));
    return normalizeOrder(data as Record<string, unknown>);
  }

  const res = await apiRequest<{ order: Order }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/payment`,
    {
      method: 'PATCH',
      body: JSON.stringify({ payment_status }),
    },
    token
  );
  return normalizeOrder(res.order as unknown as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Payment Settings Service (id = 1) & QRIS Storage Upload
// ---------------------------------------------------------------------------
function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/')
  );
}

function normalizePaymentSettings(
  raw?: Partial<PaymentSettings> | null
): PaymentSettings {
  if (!raw) return { ...DEFAULT_PAYMENT_SETTINGS };
  const rawUrl = typeof raw.qris_image_url === 'string' ? raw.qris_image_url.trim() : '';
  return {
    id: 1,
    qris_image_url: isSafeImageUrl(rawUrl) ? rawUrl : '',
    qris_merchant_name:
      typeof raw.qris_merchant_name === 'string' && raw.qris_merchant_name.trim()
        ? raw.qris_merchant_name.trim()
        : DEFAULT_PAYMENT_SETTINGS.qris_merchant_name,
    dana_number:
      typeof raw.dana_number === 'string' && raw.dana_number.trim()
        ? raw.dana_number.trim()
        : DEFAULT_PAYMENT_SETTINGS.dana_number,
    gopay_number:
      typeof raw.gopay_number === 'string' && raw.gopay_number.trim()
        ? raw.gopay_number.trim()
        : DEFAULT_PAYMENT_SETTINGS.gopay_number,
    ovo_number:
      typeof raw.ovo_number === 'string' && raw.ovo_number.trim()
        ? raw.ovo_number.trim()
        : DEFAULT_PAYMENT_SETTINGS.ovo_number,
    shopeepay_number:
      typeof raw.shopeepay_number === 'string' && raw.shopeepay_number.trim()
        ? raw.shopeepay_number.trim()
        : DEFAULT_PAYMENT_SETTINGS.shopeepay_number,
    account_holder_name:
      typeof raw.account_holder_name === 'string' && raw.account_holder_name.trim()
        ? raw.account_holder_name.trim()
        : DEFAULT_PAYMENT_SETTINGS.account_holder_name,
    updated_at: raw.updated_at,
  };
}

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  assertNoSupabaseConfigError();
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('payment_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (error) {
        return { ...DEFAULT_PAYMENT_SETTINGS };
      }
      return normalizePaymentSettings(data as Partial<PaymentSettings> | null);
    } catch {
      return { ...DEFAULT_PAYMENT_SETTINGS };
    }
  }

  try {
    const res = await apiRequest<{ settings: PaymentSettings }>('/api/payment-settings');
    return normalizePaymentSettings(res.settings);
  } catch {
    return { ...DEFAULT_PAYMENT_SETTINGS };
  }
}

export async function updatePaymentSettingsAdmin(
  payload: Omit<PaymentSettings, 'id' | 'updated_at'>,
  token: string | null
): Promise<PaymentSettings> {
  assertNoSupabaseConfigError();
  if (!isSafeImageUrl(payload.qris_image_url)) {
    throw new Error('URL gambar QRIS harus diawali dengan https:// atau /src/.');
  }

  const cleanPayload = {
    id: 1,
    qris_image_url: payload.qris_image_url.trim(),
    qris_merchant_name: payload.qris_merchant_name.trim(),
    dana_number: payload.dana_number.trim(),
    gopay_number: payload.gopay_number.trim(),
    ovo_number: payload.ovo_number.trim(),
    shopeepay_number: payload.shopeepay_number.trim(),
    account_holder_name: payload.account_holder_name.trim(),
  };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('payment_settings')
      .upsert(
        {
          ...cleanPayload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(translateDatabaseError(error.message));
    return normalizePaymentSettings(data as Partial<PaymentSettings>);
  }

  const res = await apiRequest<{ settings: PaymentSettings }>(
    '/api/admin/payment-settings',
    {
      method: 'PUT',
      body: JSON.stringify(cleanPayload),
    },
    token
  );
  return normalizePaymentSettings(res.settings);
}

export async function uploadQrisImage(file: File): Promise<string> {
  assertNoSupabaseConfigError();
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Format gambar QRIS harus PNG, JPG, atau WEBP.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Ukuran gambar QRIS maksimal 2 MB.');
  }

  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Upload gambar ke Supabase Storage aktif setelah koneksi Supabase dikonfigurasi. Untuk saat ini Anda bisa menempel URL gambar QRIS.'
    );
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const safeExt = ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? ext : 'png';
  const filePath = `qris/qris-${Date.now()}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from('menu-images')
    .upload(filePath, file, { upsert: true, contentType: file.type });

  if (uploadError) {
    throw new Error(translateDatabaseError(uploadError.message));
  }

  const { data } = supabase.storage.from('menu-images').getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error('Gagal mendapatkan URL publik gambar QRIS.');
  }
  return data.publicUrl;
}
