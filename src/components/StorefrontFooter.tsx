import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { normalizeIndonesianWhatsApp } from '../utils/aiChatUtils';

const FALLBACK_WHATSAPP_NUMBER =
  (import.meta.env.VITE_STORE_WHATSAPP_NUMBER as string | undefined)?.replace(/[^\d]/g, '') ||
  '6281234567890';

function normalizeSocialHandle(handle: string | undefined, fallback: string): string {
  const cleaned = (handle || '').trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned || fallback;
}

export function StorefrontFooter() {
  const { storeSettings } = useStore();
  const { whatsappCs, instagramHandle, tiktokHandle } = storeSettings.storefront;
  const waNumber = normalizeIndonesianWhatsApp(whatsappCs) || FALLBACK_WHATSAPP_NUMBER;
  const igSlug = normalizeSocialHandle(instagramHandle, 'oerbanstore');
  const ttSlug = normalizeSocialHandle(tiktokHandle, 'oerbanstore');

  return (
    <footer className="w-full px-4 sm:px-6 lg:px-10 py-10 bg-surface-container-low border-t border-border-subtle mt-auto">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 flex flex-col gap-3">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-text-muted">
              Metode Pembayaran Resmi
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {['QRIS INSTANT', 'BCA VA', 'MANDIRI', 'GOPAY', 'SHOPEEPAY'].map((method) => (
                <span
                  key={method}
                  className="px-3 py-1.5 rounded-lg bg-surface-white shadow-sm border border-border-subtle/60 font-mono text-[11px] font-bold text-on-surface"
                >
                  {method}
                </span>
              ))}
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed max-w-md">
              Multi-Category Lifestyle Store Indonesia: Baju, Celana, Sepatu, Aksesori, Skincare, Parfum &amp; Tools terkurasi.
            </p>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-6">
            <div className="flex flex-col gap-2 items-start">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                Bantuan
              </span>
              <Link
                to="/favorit"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Daftar Favorit
              </Link>
              <Link
                to="/panduan-ukuran"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Panduan Ukuran
              </Link>
              <Link
                to="/kebijakan-retur"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Syarat Retur &amp; Size
              </Link>
              <Link
                to="/lacak-pesanan"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Lacak Resi Pengiriman
              </Link>
              <Link
                to="/kebijakan-privasi"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Kebijakan Privasi
              </Link>
              <Link
                to="/syarat-ketentuan"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Syarat &amp; Ketentuan
              </Link>
            </div>

            <div className="flex flex-col gap-2 items-start">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                Komunitas &amp; Kontak
              </span>
              <a
                href={`https://www.instagram.com/${igSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                Instagram @{igSlug}
              </a>
              <a
                href={`https://www.tiktok.com/@${ttSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                TikTok @{ttSlug}
              </a>
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
              >
                WhatsApp CS (09:00–21:00 WIB)
              </a>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-border-subtle flex items-center justify-center sm:justify-start">
          <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
            OERBANSTORE INDONESIA © 2026
          </span>
        </div>
      </div>
    </footer>
  );
}
