import { PaymentMethodId } from '../types';

export interface PaymentDestinationInfo {
  id: PaymentMethodId;
  title: string;
  bankOrProvider: string;
  accountNumber: string;
  accountHolder: string;
  instruction: string;
}

export const PAYMENT_DESTINATIONS: Record<PaymentMethodId, PaymentDestinationInfo> = {
  bca_va: {
    id: 'bca_va',
    title: 'Transfer Bank BCA / Virtual Account',
    bankOrProvider: 'Bank Central Asia (BCA)',
    accountNumber: '542088192011',
    accountHolder: 'PT OerbanStore Indonesia',
    instruction:
      'Transfer sesuai total tagihan ke rekening BCA di atas atau masukkan kode VA, lalu unggah bukti transfer Anda.',
  },
  mandiri_va: {
    id: 'mandiri_va',
    title: 'Transfer Bank Mandiri / VA',
    bankOrProvider: 'Bank Mandiri',
    accountNumber: '1240009871234',
    accountHolder: 'PT OerbanStore Indonesia',
    instruction:
      'Transfer sesuai total tagihan ke rekening Mandiri di atas melalui Livin / ATM, lalu unggah bukti transfer.',
  },
  qris: {
    id: 'qris',
    title: 'QRIS Instant (Disarankan via Midtrans di Atas)',
    bankOrProvider: 'QRIS OerbanStore · NMID ID1026008819201',
    accountNumber: 'ID1026008819201',
    accountHolder: 'OerbanStore Official',
    instruction:
      'Gunakan tombol "Bayar Sekarang (Midtrans)" di atas untuk menampilkan kode QRIS dinamis yang langsung terverifikasi otomatis. Jika mengalami kendala, silakan transfer manual via BCA/Mandiri/GoPay lalu unggah bukti transfer.',
  },
  gopay: {
    id: 'gopay',
    title: 'GoPay Merchant Transfer',
    bankOrProvider: 'GoPay Indonesia',
    accountNumber: '081198765432',
    accountHolder: 'OerbanStore Official',
    instruction:
      'Kirim pembayaran GoPay ke nomor merchant resmi di atas sesuai total tagihan, lalu unggah screenshot bukti transaksi.',
  },
  shopeepay: {
    id: 'shopeepay',
    title: 'ShopeePay Merchant Transfer',
    bankOrProvider: 'ShopeePay Indonesia',
    accountNumber: '081198765432',
    accountHolder: 'OerbanStore Official',
    instruction:
      'Kirim pembayaran ShopeePay ke nomor resmi di atas sesuai total tagihan, lalu unggah screenshot bukti transaksi.',
  },
};
