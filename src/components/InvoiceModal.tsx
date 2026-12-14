import { Download, FileText, X } from 'lucide-react';
import { formatIDR } from '../data/catalog';
import { PAYMENT_DESTINATIONS } from '../data/paymentAccounts';
import { OrderReceipt } from '../types';

interface InvoiceModalProps {
  order: OrderReceipt;
  onClose: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeSubtotal(order: OrderReceipt): number {
  if (typeof order.subtotalAmount === 'number') return order.subtotalAmount;
  return order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
}

export function InvoiceModal({ order, onClose }: InvoiceModalProps) {
  const isPaid = order.paymentStatus === 'paid';
  const subtotal = computeSubtotal(order);
  const destination = PAYMENT_DESTINATIONS[order.paymentMethod];

  const handleDownloadPdf = () => {
    const itemsRows = order.items
      .map(
        (item) => `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;">
            <strong>${escapeHtml(item.name)}</strong><br/>
            <span style="color:#71717a;font-size:11px;">${escapeHtml(
              item.variantColor ? `${item.variantColor} · ` : ''
            )}Size ${escapeHtml(item.size)}</span>
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:center;">${item.quantity}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:right;">${escapeHtml(
            formatIDR(item.unitPrice)
          )}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:right;font-weight:600;">${escapeHtml(
            formatIDR(item.unitPrice * item.quantity)
          )}</td>
        </tr>`
      )
      .join('');

    const stampColor = isPaid ? '#006e2d' : '#dc2626';
    const stampText = isPaid ? 'LUNAS' : 'BELUM LUNAS';

    const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(order.orderNumber)} — OerbanStore</title>
  <style>
    @page { size: A4; margin: 18mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1c1b1b; margin: 0; padding: 24px; font-size: 13px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.12em; }
    .stamp { border: 3px solid ${stampColor}; color: ${stampColor}; font-weight: 800; font-size: 16px; letter-spacing: 0.12em; padding: 6px 14px; border-radius: 6px; display: inline-block; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    .box { background: #f7f3f2; padding: 12px 14px; border-radius: 8px; }
    .label { font-size: 10px; text-transform: uppercase; color: #71717a; letter-spacing: 0.08em; margin-bottom: 4px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #71717a; border-bottom: 1px solid #000; padding: 8px; }
    .totals { width: 280px; margin-left: auto; }
    .totals-row { display: flex; justify-content: space-between; padding: 4px 0; }
    .totals-final { border-top: 2px solid #000; margin-top: 8px; padding-top: 8px; font-size: 15px; font-weight: 800; }
    .footer { margin-top: 32px; border-top: 1px solid #e5e5e5; padding-top: 12px; font-size: 11px; color: #71717a; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">OERBANSTORE</div>
      <div style="color:#71717a;font-size:11px;margin-top:4px;">Editorial Streetwear Indonesia · Garansi Tukar Size 7 Hari</div>
      <div style="margin-top:10px;font-weight:700;">INVOICE #INV-${escapeHtml(order.orderNumber)}</div>
      <div style="font-size:11px;color:#444748;">Tanggal: ${escapeHtml(order.createdAt)}</div>
    </div>
    <div style="text-align:right;">
      <div class="stamp">${stampText}</div>
      <div style="font-size:11px;color:#444748;margin-top:8px;">No. Order: <strong>${escapeHtml(
        order.orderNumber
      )}</strong></div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="label">Ditagihkan &amp; Dikirim Kepada</div>
      <div><strong>${escapeHtml(order.customerName)}</strong></div>
      <div>${escapeHtml(order.phone)}</div>
      <div>${escapeHtml(order.address)}${
      order.district ? `, Kec. ${escapeHtml(order.district)}` : ''
    }, ${escapeHtml(order.city)}${
      order.province ? `, ${escapeHtml(order.province)}` : ''
    } ${escapeHtml(order.postalCode)}</div>
      ${
        order.notes
          ? `<div style="margin-top:4px;font-size:11px;color:#444748;">Catatan: ${escapeHtml(
              order.notes
            )}</div>`
          : ''
      }
    </div>
    <div class="box">
      <div class="label">Informasi Pembayaran</div>
      <div><strong>${escapeHtml(destination?.title || order.paymentMethod.toUpperCase())}</strong></div>
      <div>Rekening/Tujuan: ${escapeHtml(destination?.accountNumber || order.paymentCode)}</div>
      <div>Kode Referensi: ${escapeHtml(order.paymentCode)}</div>
      <div>Kurir: ${escapeHtml(order.shippingMethod === 'instant' ? 'Instant Same-Day' : 'Reguler Next-Day')}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item Produk</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Harga Satuan</th>
        <th style="text-align:right;">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${itemsRows}
    </tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Subtotal Produk</span><span>${escapeHtml(formatIDR(subtotal))}</span></div>
    ${
      order.discountAmount > 0
        ? `<div class="totals-row" style="color:#006e2d;"><span>Diskon Promo</span><span>- ${escapeHtml(
            formatIDR(order.discountAmount)
          )}</span></div>`
        : ''
    }
    <div class="totals-row"><span>Ongkos Kirim</span><span>${
      order.shippingCost === 0 ? 'GRATIS' : escapeHtml(formatIDR(order.shippingCost))
    }</span></div>
    <div class="totals-row totals-final"><span>Total Tagihan</span><span>${escapeHtml(
      formatIDR(order.totalAmount)
    )}</span></div>
  </div>

  <div class="footer">
    Dokumen ini diterbitkan secara resmi oleh OerbanStore Indonesia. Simpan invoice ini sebagai bukti transaksi dan garansi tukar ukuran 7 hari.
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1000);
    }, 200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${order.orderNumber}`}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full sm:max-w-2xl bg-surface-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-border-subtle flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Invoice #INV-{order.orderNumber}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="h-9 px-3.5 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Invoice"
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-container text-on-surface"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Invoice Body */}
        <div className="p-5 sm:p-7 overflow-y-auto flex-1 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-4 border-b-2 border-primary pb-4">
            <div>
              <span className="font-display text-lg font-bold tracking-[0.12em] uppercase text-primary">
                OERBANSTORE
              </span>
              <p className="font-mono text-xs text-text-muted mt-1">
                #INV-{order.orderNumber} · {order.createdAt}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-md border-2 font-mono text-xs font-extrabold tracking-widest uppercase shrink-0 ${
                isPaid
                  ? 'border-secondary text-secondary bg-secondary/10'
                  : 'border-crimson-danger text-crimson-danger bg-crimson-danger/10'
              }`}
            >
              {isPaid ? 'LUNAS' : 'BELUM LUNAS'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-surface-container-low">
              <span className="block font-mono text-[10px] uppercase text-text-muted mb-1">
                Tujuan Pengiriman
              </span>
              <p className="font-semibold text-on-surface">{order.customerName}</p>
              <p className="font-mono text-on-surface-variant">{order.phone}</p>
              <p className="text-on-surface-variant mt-1">
                {order.address}
                {order.district ? `, Kec. ${order.district}` : ''}, {order.city}
                {order.province ? `, ${order.province}` : ''} {order.postalCode}
              </p>
              {order.notes && <p className="text-text-muted mt-1">Catatan: {order.notes}</p>}
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low">
              <span className="block font-mono text-[10px] uppercase text-text-muted mb-1">
                Pembayaran &amp; Kurir
              </span>
              <p className="font-semibold text-on-surface">
                {destination?.bankOrProvider || order.paymentMethod.toUpperCase()}
              </p>
              <p className="font-mono text-on-surface-variant mt-0.5">
                Rek/ID: {destination?.accountNumber || order.paymentCode}
              </p>
              <p className="font-mono text-on-surface-variant">Ref: {order.paymentCode}</p>
              <p className="text-on-surface-variant mt-1">
                Kurir: {order.shippingMethod === 'instant' ? 'Instant Same-Day' : 'Reguler Next-Day'}
              </p>
            </div>
          </div>

          <div className="border border-border-subtle rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface-container font-mono text-[10px] uppercase text-text-muted">
                <tr>
                  <th className="py-2.5 px-3">Produk</th>
                  <th className="py-2.5 px-2 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {order.items.map((item) => (
                  <tr key={`${item.productId}-${item.size}-${item.variantColor || ''}`}>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-on-surface">{item.name}</p>
                      <p className="font-mono text-[10px] text-text-muted">
                        {item.variantColor ? `${item.variantColor} · ` : ''}Size {item.size} ·{' '}
                        {formatIDR(item.unitPrice)}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono">{item.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {formatIDR(item.unitPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-1.5 text-xs sm:w-64 sm:ml-auto">
            <div className="flex justify-between text-on-surface-variant">
              <span>Subtotal Produk</span>
              <span className="font-mono tabular-nums">{formatIDR(subtotal)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-secondary font-medium">
                <span>Diskon</span>
                <span className="font-mono tabular-nums">- {formatIDR(order.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-on-surface-variant">
              <span>Ongkos Kirim</span>
              <span className="font-mono tabular-nums">
                {order.shippingCost === 0 ? 'GRATIS' : formatIDR(order.shippingCost)}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-on-surface pt-2 mt-1 border-t border-border-subtle">
              <span>Total Tagihan</span>
              <span className="font-mono tabular-nums">{formatIDR(order.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
