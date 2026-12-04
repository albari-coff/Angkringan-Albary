import React, { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, UserPlus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { isSupabaseConfigured } from '../lib/supabaseClient';

type AuthTab = 'login' | 'register' | 'claim-admin';

export function AuthPage() {
  const location = useLocation();
  const initialTab: AuthTab = location.pathname === '/register' ? 'register' : 'login';

  const { login, register, claimAdmin, adminClaimed } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const submitLockRef = useRef(false);

  const showClaimTab = !isSupabaseConfigured && !adminClaimed;

  const resetFeedback = () => {
    setErrorMsg('');
    setInfoMsg('');
  };

  const handleRegister = async (cleanEmail: string): Promise<boolean> => {
    if (isLoading) return false;
    const result = await register({
      full_name: fullName.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      password,
    });

    if (result.requiresEmailVerification) {
      const notice =
        result.message ||
        'Pendaftaran berhasil! Silakan cek kotak masuk email Anda untuk konfirmasi sebelum masuk.';
      setInfoMsg(notice);
      showToast('Pendaftaran berhasil!', 'success');
      setTab('login');
      setPassword('');
      setConfirmPassword('');
      if (location.pathname === '/register') {
        navigate('/login', { replace: true });
      }
      return false;
    }

    showToast('Pendaftaran berhasil!', 'success');
    const targetRoute = result.user?.role === 'admin' ? '/admin' : '/';
    navigate(targetRoute, { replace: true });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || submitLockRef.current) return;
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }

    if (tab !== 'login') {
      if (fullName.trim().length < 2) {
        setErrorMsg('Nama lengkap minimal 2 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi password tidak cocok.');
        return;
      }
    }

    submitLockRef.current = true;
    setIsLoading(true);
    let keepLockedForRedirect = false;

    try {
      if (tab === 'login') {
        const loggedUser = await login(cleanEmail, password);
        showToast(`Selamat datang kembali, ${loggedUser.full_name}!`, 'success');
        keepLockedForRedirect = true;
        navigate(loggedUser.role === 'admin' ? '/admin' : '/', { replace: true });
      } else if (tab === 'register') {
        keepLockedForRedirect = await handleRegister(cleanEmail);
      } else {
        const adminUser = await claimAdmin({
          full_name: fullName.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          password,
        });
        showToast(`Akun Admin "${adminUser.full_name}" berhasil diaktifkan!`, 'success');
        keepLockedForRedirect = true;
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Autentikasi gagal.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      if (!keepLockedForRedirect) {
        submitLockRef.current = false;
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 md:py-16 pb-24">
      <div className="rounded-2xl border border-stone-800 bg-[#181A1F] p-6 sm:p-8 shadow-xl">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold text-[#F5F2EB]">
            {tab === 'login'
              ? 'Masuk ke Angkringan Mamakoe'
              : tab === 'register'
                ? 'Daftar Akun Pelanggan'
                : 'Aktivasi Admin Toko Pertama'}
          </h1>
          <p className="text-sm text-stone-400 mt-1">
            {tab === 'login'
              ? 'Masuk untuk memesan menu dan memantau status pesanan Anda.'
              : tab === 'register'
                ? 'Buat akun pelanggan untuk memesan lebih cepat dan melihat riwayat transaksi.'
                : 'Mode Preview: Tetapkan akun Admin pengelola pertama untuk menguji dashboard toko.'}
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111214] border border-stone-800 mb-6">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setTab('login');
              resetFeedback();
            }}
            className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              tab === 'login'
                ? 'bg-amber-500 text-[#111214]'
                : 'text-stone-400 hover:text-[#F5F2EB]'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setTab('register');
              resetFeedback();
            }}
            className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              tab === 'register'
                ? 'bg-amber-500 text-[#111214]'
                : 'text-stone-400 hover:text-[#F5F2EB]'
            }`}
          >
            Daftar User
          </button>
          {showClaimTab && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setTab('claim-admin');
                resetFeedback();
              }}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                tab === 'claim-admin'
                  ? 'bg-amber-500 text-[#111214]'
                  : 'text-amber-400 hover:text-amber-300'
              }`}
            >
              Setup Admin
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {tab !== 'login' && (
            <>
              <div>
                <label
                  htmlFor="fullName"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  {tab === 'claim-admin' ? 'Nama Pengelola / Admin' : 'Nama Lengkap'}
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tab === 'claim-admin' ? 'Contoh: Hendra Mamakoe' : 'Contoh: Raka Wijaya'}
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB] placeholder:text-stone-600"
                />
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="block text-xs font-medium text-stone-300 mb-1.5"
                >
                  Nomor WhatsApp (opsional)
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB] placeholder:text-stone-600"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="email" className="block text-xs font-medium text-stone-300 mb-1.5">
              Alamat Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB] placeholder:text-stone-600"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-stone-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none pl-3.5 pr-11 text-sm text-[#F5F2EB] placeholder:text-stone-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {tab !== 'login' && (
            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium text-stone-300 mb-1.5"
              >
                Konfirmasi Password
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password"
                className="w-full min-h-[44px] rounded-xl bg-[#111214] border border-stone-700 focus:border-amber-500 focus:outline-none px-3.5 text-sm text-[#F5F2EB] placeholder:text-stone-600"
              />
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs sm:text-sm text-emerald-200"
            >
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs sm:text-sm text-red-200"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-[#111214] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer mt-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Memproses...
              </>
            ) : tab === 'login' ? (
              <>
                <Lock className="w-4 h-4" aria-hidden="true" />
                Masuk Sekarang
              </>
            ) : tab === 'register' ? (
              <>
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                Daftar sebagai Pelanggan
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Aktifkan Akun Admin
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-stone-800/80 text-xs text-stone-400 leading-relaxed">
          {isSupabaseConfigured ? (
            <p>
              Pendaftaran baru otomatis terdaftar sebagai akun{' '}
              <span className="text-[#F5F2EB] font-medium">Pelanggan</span>. Masuk dengan akun
              Anda untuk memesan menu dan melacak status pesanan.
            </p>
          ) : (
            <p>
              {!adminClaimed
                ? 'Gunakan tab "Setup Admin" satu kali untuk mengaktifkan akun pengelola, atau "Daftar User" untuk membuat akun pelanggan.'
                : 'Masuk dengan akun Anda atau pilih "Daftar User" untuk mendaftarkan pelanggan baru.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
