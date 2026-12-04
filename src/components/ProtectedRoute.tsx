import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-stone-400">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Memeriksa hak akses akun...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <section className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-500/30 bg-[#181A1F] p-8">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-red-400" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[#F5F2EB] mb-2">
            Akses Terbatas — Khusus Admin
          </h1>
          <p className="text-sm text-stone-400 leading-relaxed mb-6">
            Akun Anda saat ini masuk sebagai <span className="text-[#F5F2EB] font-medium">Pelanggan ({user.email})</span>.
            Halaman pengelolaan menu, stok, dan pesanan toko hanya dapat dibuka oleh pengelola (Admin) Angkringan Mamakoe.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#111214] font-semibold text-sm transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Kembali ke Katalog Menu
            </Link>
            <Link
              to="/orders"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-stone-700 hover:border-stone-500 text-stone-200 font-medium text-sm transition-colors"
            >
              Lihat Riwayat Pesanan Saya
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
