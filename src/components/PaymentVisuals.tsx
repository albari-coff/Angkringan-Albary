import { useEffect, useState } from 'react';
import {
  Banknote,
  QrCode,
  Wallet,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  AlertCircle,
  Hash,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_SETTINGS,
  STORE_QRIS_INFO,
  getEWalletAccountInfo,
} from '../config/paymentConfig';
import {
  formatRupiah,
  type EWalletProvider,
  type PaymentMethod,
  type PaymentSettings,
  type PaymentStatus,
} from '../types';

const QR_MATRIX_ROWS = [
  '11111110101101101111111',
  '10000010110010101000001',
  '10111010011011001011101',
  '10111010101100101011101',
  '10111010110101001011101',
  '10000010010011101000001',
  '11111110101010101111111',
  '00000000110101000000000',
  '10110111010110111010110',
  '01001000101001001101001',
  '11011011110110101011101',
  '00100101001001010100110',
  '10111010110111011010011',
  '01000101101000100111010',
  '11101011011101011001101',
  '00000000100110101101010',
  '11111110110011101011101',
  '10000010011100100100110',
  '10111010100111011101001',
  '10111010111001010011100',
  '10111010010110101100111',
  '10000010101101000110101',
  '11111110110101110101011',
];

export function QueueCodeBadge({
  queueCode,
  size = 'md',
}: {
  queueCode: string;
  size?: 'md' | 'lg';
}) {
  const displayCode = queueCode || 'A-000';
  if (size === 'lg') {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2">
        <Hash className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
        <div className="leading-none">
          <span className="block text-[10px] font-medium text-amber-300/90">Nomor Antrean</span>
          <span className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-amber-400 tabular-nums">
            {displayCode}
          </span>
        </div>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-mono font-bold tracking-wide text-amber-300 tabular-nums shrink-0">
      <span>Antrean {displayCode}</span>
    </span>
  );
}

export function PaymentStatusLabel({ status }: { status: PaymentStatus }) {
  const config: Record<PaymentStatus, { icon: typeof CheckCircle2; className: string }> = {
    'Belum Bayar': { icon: AlertCircle, className: 'text-stone-300' },
    'Menunggu Konfirmasi': { icon: Clock, className: 'text-amber-300' },
    Lunas: { icon: CheckCircle2, className: 'text-emerald-300' },
  };
  const { icon: Icon, className } = config[status] || config['Belum Bayar'];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${className}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function PaymentMethodLabel({
  method,
  detail,
}: {
  method: PaymentMethod;
  detail?: string;
}) {
  const Icon = method === 'QRIS' ? QrCode : method === 'E-Wallet' ? Wallet : Banknote;
  const label =
    method === 'E-Wallet' && detail
      ? `E-Wallet · ${detail}`
      : method === 'Cash'
        ? 'Cash (Bayar di Kasir / Meja)'
        : method;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-200">
      <Icon className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

interface QrisPreviewCardProps {
  totalAmount: number;
  settings?: PaymentSettings | null;
  confirmed?: boolean;
  onToggleConfirm?: () => void;
  compact?: boolean;
}

export function QrisPreviewCard({
  totalAmount,
  settings,
  confirmed,
  onToggleConfirm,
  compact = false,
}: QrisPreviewCardProps) {
  const activeSettings = settings || DEFAULT_PAYMENT_SETTINGS;
  const merchantName = activeSettings.qris_merchant_name || STORE_QRIS_INFO.merchantName;
  const qrisImageUrl = activeSettings.qris_image_url?.trim() || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [qrisImageUrl]);

  const showCustomImage = Boolean(qrisImageUrl) && !imgError;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-[#111214] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-amber-400">QRIS {merchantName}</p>
          <p className="text-[11px] text-stone-400 mt-0.5">
            NMID {STORE_QRIS_INFO.nmid} · {STORE_QRIS_INFO.terminalLabel}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] text-stone-400">Total Tagihan</p>
          <p className="font-mono text-sm font-bold tabular-nums text-amber-400">
            {formatRupiah(totalAmount)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div
          className={`bg-[#F5F2EB] rounded-xl p-2 shrink-0 border border-stone-700 flex items-center justify-center overflow-hidden ${
            compact ? 'w-32 h-32' : 'w-36 h-36'
          }`}
        >
          {showCustomImage ? (
            <img
              src={qrisImageUrl}
              alt={`Kode QRIS ${merchantName}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-contain rounded-lg"
            />
          ) : (
            <svg
              viewBox="0 0 23 23"
              className="w-full h-full"
              role="img"
              aria-label={`Kode QRIS ${merchantName}`}
            >
              <rect width="23" height="23" fill="#F5F2EB" />
              {QR_MATRIX_ROWS.map((row, y) =>
                row.split('').map((cell, x) =>
                  cell === '1' ? (
                    <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111214" />
                  ) : null
                )
              )}
            </svg>
          )}
        </div>

        <div className="flex-1 text-xs text-stone-300 space-y-2 leading-relaxed">
          <p>
            Scan kode QRIS di atas melalui aplikasi mobile banking atau e-wallet pilihan Anda, lalu
            pastikan nominal pembayaran sesuai{' '}
            <span className="font-mono font-semibold text-[#F5F2EB]">
              {formatRupiah(totalAmount)}
            </span>
            .
          </p>

          {onToggleConfirm && (
            <button
              type="button"
              onClick={onToggleConfirm}
              className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                confirmed
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/50 hover:bg-amber-500/25 text-amber-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {confirmed ? 'Sudah Bayar QRIS (Terkonfirmasi)' : 'Konfirmasi Sudah Bayar'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface EWalletInstructionBoxProps {
  provider: EWalletProvider;
  totalAmount: number;
  settings?: PaymentSettings | null;
  onCopied?: (provider: EWalletProvider, accountNumber: string) => void;
}

export function EWalletInstructionBox({
  provider,
  totalAmount,
  settings,
  onCopied,
}: EWalletInstructionBoxProps) {
  const [copied, setCopied] = useState(false);
  const info = getEWalletAccountInfo(provider, settings);

  const handleCopy = async () => {
    const rawNumber = info.accountNumber.replace(/[^0-9]/g, '');
    try {
      await navigator.clipboard.writeText(rawNumber || info.accountNumber);
      setCopied(true);
      onCopied?.(provider, info.accountNumber);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onCopied?.(provider, info.accountNumber);
    }
  };

  return (
    <div className="rounded-xl border border-amber-500/30 bg-[#111214] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-amber-400">Tujuan Transfer {info.provider}</p>
          <p className="text-[11px] text-stone-400 mt-0.5">a.n. {info.accountName}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-stone-400">Total Tagihan</p>
          <p className="font-mono text-sm font-bold tabular-nums text-amber-400">
            {formatRupiah(totalAmount)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-stone-800 bg-[#181A1F] px-3.5 py-2.5">
        <span className="font-mono text-sm sm:text-base font-bold tracking-wide text-[#F5F2EB] tabular-nums">
          {info.accountNumber}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-stone-700 hover:border-amber-500 text-xs font-semibold text-stone-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300">Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Salin Nomor</span>
            </>
          )}
        </button>
      </div>

      <p className="text-[11px] text-stone-400 leading-relaxed">{info.note}</p>
    </div>
  );
}
