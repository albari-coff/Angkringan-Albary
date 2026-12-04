# Panduan Koneksi Supabase & Deployment — Angkringan Mamakoe

Aplikasi **Angkringan Mamakoe** sudah disiapkan agar dapat berjalan langsung dalam **Mode Preview Lokal** maupun terhubung ke **Supabase PostgreSQL + Auth** untuk produksi (PKK / deployment ke Vercel atau Netlify).

---

## 1. Menyiapkan Database Supabase

1. Masuk ke [Supabase Dashboard](https://supabase.com/dashboard) dan buat **New Project**.
2. Buka menu **SQL Editor** $\to$ klik **New Query**.
3. Salin seluruh isi file `supabase/schema.sql` dan tempel ke SQL Editor, lalu klik **Run**.
   Skrip tersebut otomatis membuat:
   - `public.profiles` (relasi 1-to-1 ke `auth.users` dengan kolom `role`: `user` | `admin`)
   - `public.menus` (berisi 10 menu utama Angkringan Mamakoe: Es Milo, Es Coffee Latte, Pink Lava, Es Jeruk, Es Teh Manis, Nasi Bakar Isi Hati, Nasi Bakar Ayam Suwir, Sate Usus, Sate Kulit, dan Nasi Bakar Polos)
   - `public.orders` dan `public.order_items` (relasi foreign key ke `profiles` & `menus`)
   - Kebijakan **Row Level Security (RLS)** agar User biasa tidak bisa memodifikasi menu atau melihat pesanan orang lain
   - Fungsi RPC `create_order_with_items` untuk memvalidasi dan mengurangi stok secara atomik di server database.

4. *(Opsional untuk pengujian cepat tanpa verifikasi email)*:
   Di Supabase Dashboard $\to$ **Authentication** $\to$ **Providers** $\to$ **Email**, nonaktifkan sementara *Confirm email* agar akun baru bisa langsung login saat demo PKK.

---

## 2. Mengisi Environment Variables (Tanpa Menulis Kunci di Kode)

Helper koneksi Supabase berada di `src/lib/supabaseClient.ts`. Buka **Supabase Dashboard $\to$ Project Settings $\to$ API**, lalu salin:
- **Project URL** $\to$ masukkan ke `VITE_SUPABASE_URL`
- **anon public key** $\to$ masukkan ke `VITE_SUPABASE_ANON_KEY`

### A. Untuk Menjalankan Lokal / AI Studio
Buat file `.env` di root project (jangan di-commit ke GitHub!) atau isi di panel Secrets/Env dengan mengganti placeholder berikut:
```env
VITE_SUPABASE_URL=GANTI_DENGAN_SUPABASE_URL
VITE_SUPABASE_ANON_KEY=GANTI_DENGAN_SUPABASE_ANON_KEY
```
> **Catatan Keamanan:** Jangan pernah menaruh `service_role` key atau password admin di frontend atau di dalam file kode.

### B. Untuk Deploy ke Vercel / Netlify via GitHub
1. Push repository ini ke GitHub (file `.env` sudah masuk `.gitignore`).
2. Hubungkan repository GitHub ke **Vercel** atau **Netlify**.
3. Di menu **Environment Variables** dashboard Vercel/Netlify, tambahkan:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Pengaturan Build:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. File `vercel.json` sudah disertakan agar rute langsung seperti `/admin` atau `/orders` tidak menghasilkan error 404 saat di-refresh.

---

## 3. Membuat Akun Admin Pertama di Supabase

Demi keamanan, pendaftaran melalui halaman Register selalu membuat akun dengan role `user` (pelanggan). Untuk menjadikan akun pengelola sebagai **Admin**:

1. Daftar terlebih dahulu lewat halaman `/register` di aplikasi web.
2. Buka **Supabase Dashboard $\to$ SQL Editor** dan jalankan query berikut (ganti dengan email Anda):
   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'email-pengelola@contoh.id';
   ```
3. Logout lalu login kembali di aplikasi — menu **Kelola Toko** (`/admin`) akan aktif khusus untuk akun Admin tersebut.
