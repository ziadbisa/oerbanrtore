import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  ExternalLink,
  Loader2,
  Lock,
  LogIn,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { getSupabaseAccessToken } from '../lib/supabase';
import {
  AI_CHAT_MAX_MESSAGES,
  QuotaWindowRecord,
  buildWhatsAppHandoffUrl,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  formatCleanChatReply,
  formatCountdownClock,
  formatResetCountdown,
  normalizeIndonesianWhatsApp,
  segmentChatTextWithProducts,
} from '../utils/aiChatUtils';

const STORE_WHATSAPP_NUMBER =
  (import.meta.env.VITE_STORE_WHATSAPP_NUMBER as string | undefined)?.replace(/[^\d]/g, '') ||
  '6281234567890';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const GUEST_ID_STORAGE_KEY = 'oerbanstore_ai_guest_id_v1';
const QUOTA_STORAGE_PREFIX = 'oerbanstore_ai_quota_v1_';

const QUICK_PROMPTS = [
  'Rekomendasi size baju untuk TB 170 BB 62',
  'Rekomendasi skincare, parfum, atau aksesori ready stok',
  'Info ongkir, pembayaran Midtrans, & kebijakan retur',
];

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: [
    'Halo! Saya AI Customer Service & Lifestyle Stylist resmi OerbanStore.',
    'Saya siap bantu cek stok katalog lintas kategori (Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, Tools), rekomendasi gaya, serta hitung ukuran ideal dari tinggi & berat badan Anda.',
    '',
    'Contoh: "Kak TB 172 BB 65 enaknya pakai size apa?" atau "Ada parfum/skincare ready?"',
  ].join('\n'),
  timestamp: 'Sekarang',
};

function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && existing.trim().length > 4) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(GUEST_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'guest-browser';
  }
}

function readLocalQuota(storageKey: string): QuotaWindowRecord | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuotaWindowRecord>;
    if (typeof parsed.windowStart === 'number' && typeof parsed.count === 'number') {
      return { windowStart: parsed.windowStart, count: parsed.count };
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalQuota(storageKey: string, record: QuotaWindowRecord | null) {
  try {
    if (!record || record.count <= 0) {
      window.localStorage.removeItem(storageKey);
      return;
    }
    window.localStorage.setItem(storageKey, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AiCustomerServiceWidget() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { products, buyerProfile, storeSettings } = useStore();
  const isMember = Boolean(user);
  const storeWaNumber =
    normalizeIndonesianWhatsApp(storeSettings.storefront.whatsappCs) || STORE_WHATSAPP_NUMBER;

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [waInput, setWaInput] = useState(buyerProfile?.phone || '');
  const [waError, setWaError] = useState<string | null>(null);
  const [waHandoffUrl, setWaHandoffUrl] = useState<string | null>(null);

  const clientKey = useMemo(() => {
    if (user?.id) return `user:${user.id}`;
    return `guest:${getOrCreateGuestId()}`;
  }, [user?.id]);

  const quotaStorageKey = `${QUOTA_STORAGE_PREFIX}${clientKey}`;
  const [quotaRecord, setQuotaRecord] = useState<QuotaWindowRecord | null>(() =>
    readLocalQuota(quotaStorageKey)
  );

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuotaRecord(readLocalQuota(quotaStorageKey));
  }, [quotaStorageKey]);

  useEffect(() => {
    if (buyerProfile?.phone && !waInput) {
      setWaInput(buyerProfile.phone);
    }
  }, [buyerProfile?.phone, waInput]);

  const hasActiveQuotaCountdown = Boolean(quotaRecord && quotaRecord.count > 0);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(isOpen, dialogRef);

  useEffect(() => {
    if (!isOpen || !hasActiveQuotaCountdown) return;
    setNowTick(Date.now());
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, hasActiveQuotaCountdown]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        window.setTimeout(() => launcherRef.current?.focus(), 0);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      listEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages, isOpen, sending]);

  const evaluatedQuota = evaluateQuotaWindow(quotaRecord, nowTick);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending || !isMember) return;

    const now = Date.now();
    setNowTick(now);
    const liveQuota = evaluateQuotaWindow(quotaRecord, now);
    if (liveQuota.exhausted) {
      setErrorMsg(
        `Batas ${AI_CHAT_MAX_MESSAGES} chat/24 jam sudah tercapai. Reset otomatis ${formatResetCountdown(liveQuota.resetAt, now)}.`
      );
      return;
    }

    const userMessage: ChatMessage = {
      id: `u-${now}`,
      role: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setErrorMsg(null);
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== 'welcome')
        .slice(-8, -1)
        .map((m) => ({ role: m.role, text: m.text }));

      const catalogSnapshot = products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        price: p.price,
        colorway: p.colorway,
        colorOptions: p.colorOptions,
        fabricSpec: p.fabricSpec,
        fitSilhouette: p.fitSilhouette,
        soldOut: p.soldOut,
        stockBySize: p.stockBySize,
        measurements: p.measurements,
      }));

      const accessToken = await getSupabaseAccessToken();
      if (!accessToken) {
        setErrorMsg('Sesi login Anda berakhir. Silakan masuk kembali untuk memakai AI Customer Service.');
        return;
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      };

      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          catalog: catalogSnapshot,
          clientKey,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        quota?: { used: number; windowStart: number };
      };

      if (!res.ok || !data.reply) {
        if (data.quota) {
          const synced = {
            windowStart: data.quota.windowStart,
            count: data.quota.used,
          };
          setQuotaRecord(synced);
          writeLocalQuota(quotaStorageKey, synced);
        }
        setErrorMsg(data.error || 'Gagal mendapatkan balasan dari CS AI. Coba lagi sebentar.');
        return;
      }

      const cleanReply = formatCleanChatReply(data.reply);
      const nextQuotaRecord = data.quota
        ? { windowStart: data.quota.windowStart, count: data.quota.used }
        : (() => {
            const consumed = consumeQuotaWindow(quotaRecord, Date.now());
            return { windowStart: consumed.windowStart, count: consumed.count };
          })();

      setQuotaRecord(nextQuotaRecord);
      writeLocalQuota(quotaStorageKey, nextQuotaRecord);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: cleanReply,
          timestamp: formatTimeNow(),
        },
      ]);
    } catch {
      setErrorMsg('Koneksi ke asisten AI gagal. Pastikan server berjalan dan coba lagi.');
    } finally {
      setSending(false);
    }
  };

  const handleClearChatView = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setErrorMsg(null);
    setWaError(null);
    setWaHandoffUrl(null);
  };

  return (
    <>
      {/* Floating Action Button */}
      {!isOpen && (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-controls="ai-cs-dialog"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 h-12 px-4 rounded-full bg-primary text-on-primary shadow-xl border border-white/15 hover:bg-primary-container active:scale-95 transition-all flex items-center gap-2.5"
        >
          <span
            aria-hidden="true"
            className="relative flex items-center justify-center w-6 h-6 rounded-full bg-volt-accent text-primary shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <div className="text-left leading-tight">
            <span className="font-display text-xs font-bold tracking-wider uppercase block">
              AI Customer Service
            </span>
            <span className="font-mono text-[10px] text-white/75 block">
              {isMember
                ? `${evaluatedQuota.remaining}/${AI_CHAT_MAX_MESSAGES} chat`
                : 'Login member'}
            </span>
          </div>
          <MessageCircle className="w-4 h-4 text-white/80 hidden sm:block" aria-hidden="true" />
        </button>
      )}

      {/* Floating Chat Window */}
      {isOpen && (
        <div
          ref={dialogRef}
          id="ai-cs-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-cs-dialog-title"
          tabIndex={-1}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[390px] h-[520px] max-h-[calc(100vh-7rem)] bg-surface-white rounded-2xl border border-border-subtle shadow-2xl flex flex-col overflow-hidden outline-none"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-primary text-on-primary flex items-center justify-between gap-2 shrink-0 relative z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-volt-accent text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="ai-cs-dialog-title"
                  className="font-display text-xs font-bold uppercase tracking-wider truncate"
                >
                  AI Customer Service
                </h2>
                <span className="font-mono text-[10px] text-white/80 block tabular-nums">
                  {!isMember
                    ? 'Khusus member yang sudah login'
                    : evaluatedQuota.exhausted
                      ? `Kuota habis · Reset ${formatCountdownClock(evaluatedQuota.resetAt, nowTick)}`
                      : evaluatedQuota.count > 0
                        ? `Sisa ${evaluatedQuota.remaining}/${AI_CHAT_MAX_MESSAGES} chat · Reset ${formatCountdownClock(evaluatedQuota.resetAt, nowTick)}`
                        : `Sisa ${evaluatedQuota.remaining} dari ${AI_CHAT_MAX_MESSAGES} chat`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative z-20">
              {isMember && (
                <button
                  type="button"
                  onClick={handleClearChatView}
                  title="Bersihkan tampilan obrolan"
                  aria-label="Bersihkan tampilan obrolan"
                  className="w-8 h-8 rounded-lg hover:bg-white/15 active:scale-95 flex items-center justify-center text-white/90 hover:text-white cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  window.setTimeout(() => launcherRef.current?.focus(), 0);
                }}
                title="Tutup chat"
                aria-label="Tutup chat"
                className="w-8 h-8 rounded-lg hover:bg-white/15 active:scale-95 flex items-center justify-center text-white/90 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {!isMember ? (
            <div className="flex-1 p-6 bg-surface-alabaster flex flex-col items-center justify-center text-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary text-volt-accent flex items-center justify-center shadow-xs">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1.5 max-w-xs">
                <h3 className="font-display text-base font-bold text-on-surface">
                  Masuk untuk Menggunakan AI Customer Service
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Konsultasi stok katalog multi-kategori, rekomendasi produk, hingga kalkulasi ukuran TB/BB bersama AI Customer Service tersedia khusus untuk member login (hingga {AI_CHAT_MAX_MESSAGES} chat / 24 jam).
                </p>
              </div>
              <div className="w-full max-w-xs flex flex-col gap-2.5 pt-1">
                <Link
                  to="/login"
                  state={{ from: location.pathname }}
                  onClick={() => setIsOpen(false)}
                  className="w-full h-11 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Masuk ke Akun</span>
                </Link>
                <Link
                  to="/register"
                  state={{ from: location.pathname }}
                  onClick={() => setIsOpen(false)}
                  className="w-full h-11 px-4 rounded-xl bg-surface-white border border-border-strong text-on-surface hover:bg-surface-container-low font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Daftar Akun Member</span>
                </Link>
              </div>
              <a
                href={`https://wa.me/${storeWaNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-emerald-primary hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>Atau hubungi CS via WhatsApp</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <>
          {/* Messages List */}
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            className="flex-1 overflow-y-auto overscroll-contain p-3.5 bg-surface-alabaster flex flex-col gap-3"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-primary text-on-primary rounded-br-sm'
                        : 'bg-surface-white text-on-surface border border-border-subtle/80 rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {isUser
                      ? msg.text
                      : segmentChatTextWithProducts(msg.text, products).map((seg, idx) =>
                          seg.type === 'product' ? (
                            <button
                              key={`${msg.id}-prod-${idx}`}
                              type="button"
                              onClick={() => navigate(`/produk/${seg.slug}`)}
                              className="inline-flex items-center gap-0.5 font-semibold text-primary underline decoration-primary/40 hover:decoration-primary cursor-pointer mx-0.5"
                            >
                              <span>{seg.label}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" />
                            </button>
                          ) : (
                            <span key={`${msg.id}-txt-${idx}`}>{seg.value}</span>
                          )
                        )}
                  </div>
                  <span className="font-mono text-[10px] text-text-muted mt-1 px-1">
                    {isUser ? 'Anda' : 'CS AI'} · {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {sending && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-surface-white border border-border-subtle/80 text-xs text-on-surface-variant inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  <span>Menyiapkan rekomendasi...</span>
                </div>
              </div>
            )}

            {messages.length === 1 && !evaluatedQuota.exhausted && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage(prompt)}
                    className="text-left px-3 py-1.5 rounded-xl bg-surface-white border border-border-subtle hover:border-border-strong text-[11px] font-medium text-on-surface transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Error Banner (when not exhausted) */}
          {errorMsg && !evaluatedQuota.exhausted && (
            <div
              role="alert"
              className="px-3.5 py-2 bg-crimson-danger/10 border-t border-crimson-danger/20 text-crimson-danger text-[11px] font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Exhausted -> WhatsApp Handoff Form OR Standard Chat Input */}
          {evaluatedQuota.exhausted ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const normalized = normalizeIndonesianWhatsApp(waInput);
                if (!normalized) {
                  setWaError('Masukkan nomor WhatsApp valid (contoh: 081234567890).');
                  return;
                }
                setWaError(null);
                const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.text;
                const url = buildWhatsAppHandoffUrl(storeWaNumber, normalized, lastUserMsg);
                setWaHandoffUrl(url);
                window.open(url, '_blank', 'noopener,noreferrer');
              }}
              className="p-3.5 bg-surface-white border-t border-border-subtle flex flex-col gap-2.5 shrink-0"
            >
              <div className="text-[11px] text-on-surface-variant leading-snug">
                <span className="font-bold text-on-surface block">
                  Kuota {AI_CHAT_MAX_MESSAGES} chat AI gratis (24 jam) telah habis.
                </span>
                Masukkan nomor WhatsApp Anda untuk lanjut konsultasi langsung dengan CS di WhatsApp (reset otomatis {formatResetCountdown(evaluatedQuota.resetAt, nowTick)}).
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Phone className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    aria-label="Nomor WhatsApp"
                    value={waInput}
                    onChange={(e) => setWaInput(e.target.value)}
                    placeholder="No. WhatsApp (08xxxxxxxxxx)"
                    className="w-full h-10 pl-8 pr-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-3.5 rounded-xl bg-emerald-primary text-white font-display text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 shrink-0"
                >
                  <span>Lanjut WA</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>

              {waError && (
                <p role="alert" className="text-[11px] font-semibold text-crimson-danger">
                  {waError}
                </p>
              )}

              {waHandoffUrl && (
                <a
                  href={waHandoffUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-emerald-primary underline inline-flex items-center gap-1"
                >
                  Klik di sini jika jendela WhatsApp tidak terbuka otomatis →
                </a>
              )}
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="p-3 bg-surface-white border-t border-border-subtle flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                aria-label="Pesan untuk CS & Stylist AI"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                maxLength={600}
                placeholder="Tanya stok, styling, atau TB/BB..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm text-on-surface placeholder:text-text-muted disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Kirim pesan"
                className="w-10 h-10 rounded-xl bg-primary text-on-primary hover:bg-primary-container flex items-center justify-center shrink-0 transition-colors disabled:opacity-45"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}
            </>
          )}
        </div>
      )}
    </>
  );
}
