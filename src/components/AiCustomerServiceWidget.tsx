import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  AI_CHAT_MAX_MESSAGES,
  QuotaWindowRecord,
  buildWhatsAppHandoffUrl,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  formatCleanChatReply,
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
  'Rekomendasi size untuk TB 170 BB 62',
  'Produk apa yang masih ready stok saat ini?',
  'Info ongkir, bayar, & tukar size 7 hari',
];

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: [
    'Halo! Saya CS & Stylist UrbanStore (OerbanStore).',
    'Saya siap bantu cek stok katalog, rekomendasi outfit, dan hitung ukuran ideal dari tinggi & berat badan Anda.',
    '',
    'Contoh: "Kak TB 172 BB 65 enaknya pakai size apa?"',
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
  const { user } = useAuth();
  const { products, buyerProfile } = useStore();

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

  useEffect(() => {
    if (!isOpen) return;
    setNowTick(Date.now());
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    const handleClearChatView = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setErrorMsg(null);
    setWaError(null);
    setWaHandoffUrl(null);
  };

  const handleResetTestSession = async () => {
    handleClearChatView();
    setQuotaRecord(null);
    writeLocalQuota(quotaStorageKey, null);
    setNowTick(Date.now());
    try {
      await fetch('/api/ai-chat/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey }),
      });
    } catch {
      // ignore offline error
    }
  };

  return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, sending]);

  const evaluatedQuota = evaluateQuotaWindow(quotaRecord, nowTick);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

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

      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  const handleResetTestSession = async () => {
    handleClearChatView();
    setQuotaRecord(null);
    writeLocalQuota(quotaStorageKey, null);
    setNowTick(Date.now());
    try {
      await fetch('/api/ai-chat/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey }),
      });
    } catch {
      // ignore offline error
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka Chat Customer Service & Stylist AI"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 h-12 px-4 rounded-full bg-primary text-on-primary shadow-xl border border-white/15 hover:bg-primary-container active:scale-95 transition-all flex items-center gap-2.5"
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-volt-accent text-primary shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div className="text-left leading-tight">
            <span className="font-display text-xs font-bold tracking-wider uppercase block">
              CS Stylist AI
            </span>
            <span className="font-mono text-[10px] text-white/75 block">
              {evaluatedQuota.remaining}/{AI_CHAT_MAX_MESSAGES} chat
            </span>
          </div>
          <MessageCircle className="w-4 h-4 text-white/80 hidden sm:block" />
        </button>
      )}

      {/* Floating Chat Window */}
      {isOpen && (
        <aside
          aria-label="Jendela Chat CS & Stylist UrbanStore"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[390px] h-[520px] max-h-[calc(100vh-7rem)] bg-surface-white rounded-2xl border border-border-subtle shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-primary text-on-primary flex items-center justify-between gap-2 shrink-0 relative z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-volt-accent text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider truncate">
                  CS &amp; Stylist UrbanStore
                </h2>
                <span className="font-mono text-[10px] text-white/80 block">
                  {evaluatedQuota.exhausted
                    ? `Kuota habis · Reset ${formatResetCountdown(evaluatedQuota.resetAt, nowTick)}`
                    : `Sisa ${evaluatedQuota.remaining} dari ${AI_CHAT_MAX_MESSAGES} chat / 24 jam`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative z-20">
              <button
                type="button"
                onClick={handleResetTestSession}
                title="Refresh & Reset Kuota Chat (Test)"
                aria-label="Refresh dan reset kuota chat untuk tes"
                className="h-8 px-2 rounded-lg hover:bg-white/15 active:scale-95 flex items-center gap-1 text-[10px] font-mono font-bold text-volt-accent cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handleClearChatView}
                title="Bersihkan tampilan obrolan"
                aria-label="Bersihkan tampilan obrolan"
                className="w-8 h-8 rounded-lg hover:bg-white/15 active:scale-95 flex items-center justify-center text-white/90 hover:text-white cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup chat"
                aria-label="Tutup chat"
                className="w-8 h-8 rounded-lg hover:bg-white/15 active:scale-95 flex items-center justify-center text-white/90 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-3.5 bg-surface-alabaster flex flex-col gap-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const handleClearChatView = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setErrorMsg(null);
    setWaError(null);
    setWaHandoffUrl(null);
  };

  const handleResetTestSession = async () => {
    handleClearChatView();
    setQuotaRecord(null);
    writeLocalQuota(quotaStorageKey, null);
    setNowTick(Date.now());
    try {
      await fetch('/api/ai-chat/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey }),
      });
    } catch {
      // ignore offline error
    }
  };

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
            <div className="px-3.5 py-2 bg-crimson-danger/10 border-t border-crimson-danger/20 text-crimson-danger text-[11px] font-medium flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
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
                const url = buildWhatsAppHandoffUrl(STORE_WHATSAPP_NUMBER, normalized, lastUserMsg);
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
                <p className="text-[11px] font-semibold text-crimson-danger">{waError}</p>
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
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </aside>
      )}
    </>
  );
}
