-- ============================================================================
-- SKEMA DATABASE SUPABASE - ANGKRINGAN MAMAKOE
-- Jalankan seluruh skrip ini di Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- Aktifkan ekstensi UUID
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABEL PROFILES (Terhubung 1-to-1 dengan auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. TABEL MENUS (Daftar makanan & minuman angkringan)
-- ----------------------------------------------------------------------------
create table if not exists public.menus (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('Makanan', 'Minuman/Es')),
  description text not null default '',
  price integer not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  is_available boolean not null default true,
  image_url text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. TABEL ORDERS (Header transaksi pesanan pelanggan)
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  table_or_type text not null default 'Nongkrong di Tempat',
  notes text default '',
  status text not null default 'Menunggu' check (
    status in ('Menunggu', 'Diproses', 'Siap Disajikan', 'Selesai', 'Dibatalkan')
  ),
  payment_method text not null default 'Cash' check (
    payment_method in ('Cash', 'QRIS', 'E-Wallet')
  ),
  payment_detail text not null default '',
  payment_status text not null default 'Belum Bayar' check (
    payment_status in ('Belum Bayar', 'Menunggu Konfirmasi', 'Lunas')
  ),
  queue_number integer,
  queue_code text,
  is_loss boolean not null default false,
  cancel_reason text not null default '',
  total_amount integer not null check (total_amount >= 0),
  created_at timestamptz not null default now()
);

-- Pastikan kolom pembayaran, antrean, dan kerugian tersedia jika tabel orders sudah dibuat sebelumnya
alter table public.orders
  add column if not exists payment_method text not null default 'Cash';
alter table public.orders
  add column if not exists payment_detail text not null default '';
alter table public.orders
  add column if not exists payment_status text not null default 'Belum Bayar';
alter table public.orders
  add column if not exists queue_number integer;
alter table public.orders
  add column if not exists queue_code text;
alter table public.orders
  add column if not exists is_loss boolean not null default false;
alter table public.orders
  add column if not exists cancel_reason text not null default '';

create sequence if not exists public.order_queue_seq start 1;

-- ----------------------------------------------------------------------------
-- 3B. TABEL PAYMENT_SETTINGS (Baris tunggal id = 1 untuk QRIS & E-Wallet)
-- ----------------------------------------------------------------------------
create table if not exists public.payment_settings (
  id integer primary key default 1 check (id = 1),
  qris_image_url text not null default '',
  qris_merchant_name text not null default 'Angkringan Mamakoe',
  dana_number text not null default '0812-0000-1122',
  gopay_number text not null default '0812-0000-1122',
  ovo_number text not null default '0813-0000-3344',
  shopeepay_number text not null default '0813-0000-3344',
  account_holder_name text not null default 'Angkringan Mamakoe (Admin)',
  updated_at timestamptz not null default now()
);

insert into public.payment_settings (id)
values (1)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 4. TABEL ORDER_ITEMS (Detail item per pesanan - relasi ke orders & menus)
-- ----------------------------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_id uuid not null references public.menus(id) on delete restrict,
  menu_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  subtotal integer not null check (subtotal >= 0)
);

-- Indeks untuk performa query
create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_menus_category on public.menus(category);

-- ----------------------------------------------------------------------------
-- 5. FUNGSI HELPER & TRIGGER OTOMATIS
-- ----------------------------------------------------------------------------

-- Cek apakah pengguna saat ini adalah Admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Trigger otomatis membuat baris profile saat user register di Supabase Auth
-- Role selalu dipaksa 'user' untuk mencegah eskalasi hak akses dari sisi klien
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone', ''),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger update timestamp updated_at pada menus
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_menus_updated_at on public.menus;
create trigger trg_menus_updated_at
  before update on public.menus
  for each row execute function public.set_updated_at();

-- Trigger otomatis menetapkan nomor antrean berurutan (queue_number & queue_code)
create or replace function public.assign_order_queue()
returns trigger
language plpgsql
as $$
declare
  v_next_num integer;
begin
  if new.queue_number is null then
    v_next_num := nextval('public.order_queue_seq');
    new.queue_number := v_next_num;
  end if;
  if new.queue_code is null or trim(new.queue_code) = '' then
    new.queue_code := 'A-' || lpad(new.queue_number::text, 3, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_assign_queue on public.orders;
create trigger trg_orders_assign_queue
  before insert on public.orders
  for each row execute function public.assign_order_queue();

-- ----------------------------------------------------------------------------
-- 6. RPC ATOMIK CHECKOUT PESANAN (Validasi stok & hitung harga di server DB)
-- ----------------------------------------------------------------------------
create or replace function public.create_order_with_items(
  p_table_or_type text,
  p_notes text,
  p_items jsonb,
  p_payment_method text default 'Cash',
  p_payment_detail text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_customer_name text;
  v_order_id uuid;
  v_order_code text;
  v_total integer := 0;
  v_item jsonb;
  v_menu record;
  v_qty integer;
  v_subtotal integer;
  v_payment_method text;
  v_payment_detail text;
  v_payment_status text;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk terlebih dahulu untuk membuat pesanan.';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang pesanan masih kosong.';
  end if;

  v_payment_method := case
    when p_payment_method in ('Cash', 'QRIS', 'E-Wallet') then p_payment_method
    else 'Cash'
  end;

  v_payment_detail := coalesce(trim(p_payment_detail), '');
  if v_payment_method = 'E-Wallet' and v_payment_detail not in ('DANA', 'GoPay', 'OVO', 'ShopeePay') then
    raise exception 'Pilih provider E-Wallet yang valid (DANA, GoPay, OVO, atau ShopeePay).';
  end if;

  -- Status awal pembayaran ditentukan di server (tidak bisa langsung 'Lunas' dari klien)
  v_payment_status := case
    when v_payment_method = 'Cash' then 'Belum Bayar'
    else 'Menunggu Konfirmasi'
  end;

  select full_name into v_customer_name
  from public.profiles
  where id = v_user_id;

  if v_customer_name is null then
    v_customer_name := 'Pelanggan Mamakoe';
  end if;

  v_order_code := 'MK-' || to_char(now(), 'YYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  insert into public.orders (
    order_code, user_id, customer_name, table_or_type, notes, status,
    payment_method, payment_detail, payment_status, total_amount
  )
  values (
    v_order_code,
    v_user_id,
    v_customer_name,
    coalesce(nullif(trim(p_table_or_type), ''), 'Nongkrong di Tempat'),
    coalesce(trim(p_notes), ''),
    'Menunggu',
    v_payment_method,
    v_payment_detail,
    v_payment_status,
    0
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Jumlah item pesanan harus lebih dari 0.';
    end if;

    select id, name, price, stock, is_available
    into v_menu
    from public.menus
    where id = (v_item->>'menu_id')::uuid
    for update;

    if not found then
      raise exception 'Menu yang dipilih tidak ditemukan.';
    end if;

    if not v_menu.is_available or v_menu.stock < v_qty then
      raise exception 'Stok menu "%" tidak mencukupi (tersisa %).', v_menu.name, v_menu.stock;
    end if;

    v_subtotal := v_menu.price * v_qty;
    v_total := v_total + v_subtotal;

    update public.menus
    set stock = stock - v_qty,
        is_available = case when (stock - v_qty) > 0 then is_available else false end
    where id = v_menu.id;

    insert into public.order_items (order_id, menu_id, menu_name, unit_price, quantity, subtotal)
    values (v_order_id, v_menu.id, v_menu.name, v_menu.price, v_qty, v_subtotal);
  end loop;

  update public.orders
  set total_amount = v_total
  where id = v_order_id;

  return v_order_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.menus enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Policies: profiles
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can update own profile safely" on public.profiles;
create policy "Users can update own profile safely"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select role from public.profiles where id = auth.uid())
  );

-- Policies: menus
drop policy if exists "Anyone can read menus" on public.menus;
create policy "Anyone can read menus"
  on public.menus for select
  using (true);

drop policy if exists "Only admins can insert menus" on public.menus;
create policy "Only admins can insert menus"
  on public.menus for insert
  with check (public.is_admin());

drop policy if exists "Only admins can update menus" on public.menus;
create policy "Only admins can update menus"
  on public.menus for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins can delete menus" on public.menus;
create policy "Only admins can delete menus"
  on public.menus for delete
  using (public.is_admin());

-- Policies: orders
drop policy if exists "Users view own orders and admins view all" on public.orders;
create policy "Users view own orders and admins view all"
  on public.orders for select
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Authenticated users can insert own orders" on public.orders;
create policy "Authenticated users can insert own orders"
  on public.orders for insert
  with check (auth.uid() = user_id);

drop policy if exists "Only admins can update order status" on public.orders;
create policy "Only admins can update order status"
  on public.orders for update
  using (public.is_admin())
  with check (public.is_admin());

-- Policies: order_items
drop policy if exists "Users view own order items and admins view all" on public.order_items;
create policy "Users view own order items and admins view all"
  on public.order_items for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.user_id = auth.uid()
    )
  );

drop policy if exists "Users can insert own order items" on public.order_items;
create policy "Users can insert own order items"
  on public.order_items for insert
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.user_id = auth.uid()
    )
  );

-- Policies: payment_settings
alter table public.payment_settings enable row level security;

drop policy if exists "Anyone can read payment settings" on public.payment_settings;
create policy "Anyone can read payment settings"
  on public.payment_settings for select
  using (true);

drop policy if exists "Only admins can modify payment settings" on public.payment_settings;
create policy "Only admins can modify payment settings"
  on public.payment_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. DATA AWAL 10 MENU UTAMA ANGKRINGAN MAMAKOE
-- ----------------------------------------------------------------------------
insert into public.menus (name, category, description, price, stock, is_available, image_url)
values
  ('Es Milo', 'Minuman/Es', 'Minuman cokelat malt dingin dengan taburan bubuk Milo melimpah dan es batu kristal.', 8000, 30, true, '/src/assets/images/menu_es_milo_1796361288883.jpg'),
  ('Es Coffee Latte', 'Minuman/Es', 'Espresso house blend berpadu susu segar dingin dan sentuhan gula aren untuk teman begadang.', 12000, 22, true, '/src/assets/images/menu_es_coffee_latte_1796022789110.jpg'),
  ('Pink Lava', 'Minuman/Es', 'Minuman susu dingin creamy berpadu sirup cocopandan mawar yang segar dan legit.', 8000, 25, true, '/src/assets/images/menu_pink_lava_1796022789102.jpg'),
  ('Es Jeruk', 'Minuman/Es', 'Perasan jeruk peras segar manis-asam seimbang, disajikan dingin untuk menemani bakaran.', 5000, 45, true, '/src/assets/images/menu_es_teh_jeruk_1796022788259.jpg'),
  ('Es Teh Manis', 'Minuman/Es', 'Seduhan teh melati tubruk khas Jawa dengan gula pasir asli dan es batu kristal dingin.', 4000, 60, true, '/src/assets/images/menu_es_teh_jeruk_1796022788259.jpg'),
  ('Nasi Bakar Isi Hati', 'Makanan', 'Nasi gurih santan daun salam dengan isian hati ampela bumbu pedas manis, dibungkus daun pisang bakar.', 10000, 18, true, '/src/assets/images/menu_nasi_bakar_1796022788342.jpg'),
  ('Nasi Bakar Ayam Suwir', 'Makanan', 'Nasi wangi kemangi dengan suwiran daging ayam bumbu rempah dan cabai rawit utuh.', 11000, 24, true, '/src/assets/images/menu_nasi_bakar_1796022788342.jpg'),
  ('Sate Usus', 'Makanan', 'Usus ayam ungkep bumbu kuning lalu dibakar arang dengan olesan kecap manis gurih.', 3000, 42, true, '/src/assets/images/menu_sate_angkringan_1796022787397.jpg'),
  ('Sate Kulit', 'Makanan', 'Kulit ayam pilihan dibakar garing-kenyal di atas bara arang dengan sambal kecap rawit.', 3500, 36, true, '/src/assets/images/menu_sate_angkringan_1796022787397.jpg'),
  ('Nasi Bakar Polos', 'Makanan', 'Nasi gurih berbumbu rempah khas angkringan dibakar wangi daun pisang, pas dipadukan dengan aneka sate.', 6000, 28, true, '/src/assets/images/menu_nasi_bakar_1796022788342.jpg')
on conflict do nothing;

-- ============================================================================
-- 9. PROMOSI AKUN ADMIN PERTAMA (JALANKAN SETELAH REGISTER DI APLIKASI)
-- Ganti email di bawah dengan email akun pengelola/admin Anda:
-- ============================================================================
-- update public.profiles
-- set role = 'admin'
-- where email = 'admin.mamakoe@contoh.id';

-- ============================================================================
-- 10. SEED DATA 10 PESANAN & 20 ITEM PESANAN REALISTIS (OPSIONAL)
-- Jalankan blok ini setelah minimal 1 akun terdaftar di halaman Register:
-- ============================================================================
/*
do $$
declare
  v_uid uuid;
  v_m_usus uuid;
  v_m_kulit uuid;
  v_m_nasi_ayam uuid;
  v_m_nasi_hati uuid;
  v_m_nasi_polos uuid;
  v_m_es_teh uuid;
  v_m_es_jeruk uuid;
  v_m_pink uuid;
  v_m_latte uuid;
  v_m_milo uuid;
  v_oid uuid;
  i integer;
  v_names text[] := array[
    'Raka Wijaya', 'Bima Pratama', 'Dimas Saputra', 'Fajar Nugroho', 'Bagas Ramadhan',
    'Gilang Permana', 'Reza Kurniawan', 'Arif Hidayat', 'Yoga Santoso', 'Ilham Maulana'
  ];
  v_tables text[] := array[
    'Meja Lesehan 01', 'Meja Kayu 02', 'Bungkus (Take Away)', 'Meja Gerobak 01', 'Meja Lesehan 02',
    'Meja Kayu 03', 'Bungkus (Take Away)', 'Meja Lesehan 03', 'Meja Kayu 01', 'Meja Gerobak 02'
  ];
  v_statuses text[] := array[
    'Selesai', 'Selesai', 'Selesai', 'Siap Disajikan', 'Diproses',
    'Menunggu', 'Selesai', 'Selesai', 'Diproses', 'Menunggu'
  ];
begin
  select id into v_uid from public.profiles limit 1;
  if v_uid is null then
    raise notice 'Daftar minimal 1 akun terlebih dahulu sebelum mengisi contoh pesanan.';
    return;
  end if;

  select id into v_m_usus from public.menus where name = 'Sate Usus' limit 1;
  select id into v_m_kulit from public.menus where name = 'Sate Kulit' limit 1;
  select id into v_m_nasi_ayam from public.menus where name = 'Nasi Bakar Ayam Suwir' limit 1;
  select id into v_m_nasi_hati from public.menus where name = 'Nasi Bakar Isi Hati' limit 1;
  select id into v_m_nasi_polos from public.menus where name = 'Nasi Bakar Polos' limit 1;
  select id into v_m_es_teh from public.menus where name = 'Es Teh Manis' limit 1;
  select id into v_m_es_jeruk from public.menus where name = 'Es Jeruk' limit 1;
  select id into v_m_pink from public.menus where name = 'Pink Lava' limit 1;
  select id into v_m_latte from public.menus where name = 'Es Coffee Latte' limit 1;
  select id into v_m_milo from public.menus where name = 'Es Milo' limit 1;

  for i in 1..10 loop
    insert into public.orders (order_code, user_id, customer_name, table_or_type, notes, status, total_amount)
    values (
      'MK-SEED-' || lpad(i::text, 3, '0'),
      v_uid,
      v_names[i],
      v_tables[i],
      case when i % 2 = 0 then 'Sambal pisah, dibakar agak kering' else '' end,
      v_statuses[i],
      case when i % 3 = 0 then 22000 when i % 2 = 0 then 18000 else 15000 end
    )
    on conflict (order_code) do nothing
    returning id into v_oid;

    if v_oid is not null then
      insert into public.order_items (order_id, menu_id, menu_name, unit_price, quantity, subtotal)
      values
        (v_oid, case when i % 2 = 0 then v_m_nasi_hati else v_m_nasi_ayam end,
         case when i % 2 = 0 then 'Nasi Bakar Isi Hati' else 'Nasi Bakar Ayam Suwir' end,
         case when i % 2 = 0 then 10000 else 11000 end, 1,
         case when i % 2 = 0 then 10000 else 11000 end),
        (v_oid, case when i % 3 = 0 then v_m_latte when i % 2 = 0 then v_m_milo else v_m_es_teh end,
         case when i % 3 = 0 then 'Es Coffee Latte' when i % 2 = 0 then 'Es Milo' else 'Es Teh Manis' end,
         case when i % 3 = 0 then 12000 when i % 2 = 0 then 8000 else 4000 end, 1,
         case when i % 3 = 0 then 12000 when i % 2 = 0 then 8000 else 4000 end);
    end if;
  end loop;
end $$;
*/

