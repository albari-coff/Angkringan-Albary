import type { EWalletProvider, PaymentSettings } from '../types';

export interface EWalletAccountInfo {
  provider: EWalletProvider;
  accountNumber: string;
  accountName: string;
  note: string;
}

export const STORE_QRIS_INFO = {
  merchantName: 'Angkringan Mamakoe',
  merchantCity: 'Yogyakarta · Buka 17.30 – 01.00',
  nmid: 'ID1026000881920',
  terminalLabel: 'QRIS Statis Kasir Utama',
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  id: 1,
  qris_image_url: '',
  qris_merchant_name: 'Angkringan Mamakoe',
  dana_number: '0812-0000-1122',
  gopay_number: '0812-0000-1122',
  ovo_number: '0813-0000-3344',
  shopeepay_number: '0813-0000-3344',
  account_holder_name: 'Angkringan Mamakoe (Admin)',
};

export const EWALLET_NOTES: Record<EWalletProvider, string> = {
  DANA: 'Transfer sesuai total tagihan lalu tunggu konfirmasi kasir.',
  GoPay: 'Pastikan nama penerima sesuai sebelum mengirim saldo GoPay.',
  OVO: 'Simpan bukti transfer OVO jika diperlukan kasir.',
  ShopeePay: 'Pembayaran diverifikasi admin setelah transfer masuk.',
};

export function getEWalletAccountInfo(
  provider: EWalletProvider,
  settings?: PaymentSettings | null
): EWalletAccountInfo {
  const s = settings || DEFAULT_PAYMENT_SETTINGS;
  const numberMap: Record<EWalletProvider, string> = {
    DANA: s.dana_number || DEFAULT_PAYMENT_SETTINGS.dana_number,
    GoPay: s.gopay_number || DEFAULT_PAYMENT_SETTINGS.gopay_number,
    OVO: s.ovo_number || DEFAULT_PAYMENT_SETTINGS.ovo_number,
    ShopeePay: s.shopeepay_number || DEFAULT_PAYMENT_SETTINGS.shopeepay_number,
  };

  return {
    provider,
    accountNumber: numberMap[provider],
    accountName: s.account_holder_name || DEFAULT_PAYMENT_SETTINGS.account_holder_name,
    note: EWALLET_NOTES[provider],
  };
}

export const EWALLET_PROVIDERS: EWalletProvider[] = ['DANA', 'GoPay', 'OVO', 'ShopeePay'];
