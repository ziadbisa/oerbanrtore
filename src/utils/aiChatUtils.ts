export const AI_CHAT_MAX_MESSAGES = 7;
export const AI_CHAT_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface QuotaWindowRecord {
  windowStart: number;
  count: number;
}

export interface EvaluatedQuota {
  windowStart: number;
  count: number;
  remaining: number;
  resetAt: number;
  exhausted: boolean;
}

/**
 * Evaluates a 24-hour chat quota window anchored at the first message timestamp.
 */
export function evaluateQuotaWindow(
  record: QuotaWindowRecord | null | undefined,
  nowMs: number = Date.now(),
  maxMessages: number = AI_CHAT_MAX_MESSAGES
): EvaluatedQuota {
  if (
    !record ||
    typeof record.windowStart !== 'number' ||
    typeof record.count !== 'number' ||
    record.count <= 0 ||
    nowMs - record.windowStart >= AI_CHAT_WINDOW_MS
  ) {
    return {
      windowStart: nowMs,
      count: 0,
      remaining: maxMessages,
      resetAt: nowMs + AI_CHAT_WINDOW_MS,
      exhausted: false,
    };
  }

  const safeCount = Math.max(0, Math.min(maxMessages, Math.floor(record.count)));
  return {
    windowStart: record.windowStart,
    count: safeCount,
    remaining: Math.max(0, maxMessages - safeCount),
    resetAt: record.windowStart + AI_CHAT_WINDOW_MS,
    exhausted: safeCount >= maxMessages,
  };
}

/**
 * Consumes 1 chat slot if the active 24h window still has capacity.
 */
export function consumeQuotaWindow(
  record: QuotaWindowRecord | null | undefined,
  nowMs: number = Date.now(),
  maxMessages: number = AI_CHAT_MAX_MESSAGES
): EvaluatedQuota {
  const current = evaluateQuotaWindow(record, nowMs, maxMessages);
  if (current.exhausted) {
    return current;
  }

  const nextCount = current.count + 1;
  return {
    windowStart: current.windowStart,
    count: nextCount,
    remaining: Math.max(0, maxMessages - nextCount),
    resetAt: current.windowStart + AI_CHAT_WINDOW_MS,
    exhausted: nextCount >= maxMessages,
  };
}

/**
 * Formats the remaining time until a 24-hour quota resets into concise Indonesian copy.
 */
export function formatResetCountdown(resetAtMs: number, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, resetAtMs - nowMs);
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes <= 1) return 'sebentar lagi';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} menit lagi`;
  if (minutes === 0) return `${hours} jam lagi`;
  return `${hours} jam ${minutes} menit lagi`;
}

/**
 * Formats remaining time until quota reset as a live HH:MM:SS countdown clock.
 */
export function formatCountdownClock(resetAtMs: number, nowMs: number = Date.now()): string {
  const totalSeconds = Math.max(0, Math.floor((resetAtMs - nowMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * Removes asterisks (*), markdown headings, backticks, and noisy symbols from AI chat replies
 * so messages always render cleanly and professionally in plain structured text.
 */
export function formatCleanChatReply(rawText: string): string {
  if (!rawText) return '';

  const lines = rawText
    .replace(/\r\n/g, '\n')
    // Remove code fences and inline backticks
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, ''))
    .replace(/`+/g, '')
    // Convert bold/italic **text** or __text__ to plain text
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    // Convert strikethrough ~~text~~ to plain text
    .replace(/~~([\s\S]*?)~~/g, '$1')
    .split('\n')
    .map((line) => {
      let cleaned = line
        // Strip leading markdown headings (#, ##, ###)
        .replace(/^\s{0,3}#{1,6}\s+/, '')
        // Normalize bullet markers (*, •, +) at line start to clean dash "- "
        .replace(/^\s*[*•+]\s+/, '- ')
        // Strip any remaining asterisks anywhere in the line
        .replace(/\*/g, '')
        // Trim trailing whitespace
        .replace(/\s+$/g, '');

      // Collapse accidental double spaces inside line (while preserving indentation at start)
      const indentMatch = cleaned.match(/^(\s*)(.*)$/);
      if (indentMatch) {
        cleaned = indentMatch[1] + indentMatch[2].replace(/\s{2,}/g, ' ');
      }
      return cleaned;
    });

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Attempts to extract Indonesian height (TB, cm) and weight (BB, kg) from customer text.
 */
export function extractHeightWeightFromMessage(
  message: string
): { heightCm: number; weightKg: number } | null {
  const lower = message.toLowerCase();

  let heightCm: number | null = null;
  let weightKg: number | null = null;

  const tbLabeled = lower.match(/(?:tb|tinggi(?:\s*badan)?)\s*[:=]?\s*(\d{2,3})\s*(?:cm)?/i);
  if (tbLabeled) {
    heightCm = Number(tbLabeled[1]);
  } else {
    const cmMatch = lower.match(/(\d{3})\s*cm/i);
    if (cmMatch) heightCm = Number(cmMatch[1]);
  }

  const bbLabeled = lower.match(/(?:bb|berat(?:\s*badan)?)\s*[:=]?\s*(\d{2,3})\s*(?:kg)?/i);
  if (bbLabeled) {
    weightKg = Number(bbLabeled[1]);
  } else {
    const kgMatch = lower.match(/(\d{2,3})\s*kg/i);
    if (kgMatch) weightKg = Number(kgMatch[1]);
  }

  if (
    heightCm !== null &&
    weightKg !== null &&
    heightCm >= 130 &&
    heightCm <= 220 &&
    weightKg >= 30 &&
    weightKg <= 180
  ) {
    return { heightCm, weightKg };
  }

  return null;
}

/**
 * Normalizes and validates an Indonesian WhatsApp phone number for CS handoff.
 */
export function normalizeIndonesianWhatsApp(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length < 10 || digits.length > 15) return null;

  if (digits.startsWith('08')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('628')) {
    return digits;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return null;
}

/**
 * Builds a WhatsApp click-to-chat URL carrying the customer's WA number and last inquiry.
 */
export function buildWhatsAppHandoffUrl(
  storeWaNumber: string,
  customerWaNormalized: string,
  lastUserMessage?: string
): string {
  const lines = [
    'Halo Admin CS UrbanStore (OerbanStore),',
    `Saya ingin lanjut konsultasi via WhatsApp (No. WA saya: +${customerWaNormalized}).`,
  ];
  if (lastUserMessage?.trim()) {
    lines.push(`Pertanyaan terakhir: ${lastUserMessage.trim().slice(0, 250)}`);
  }
  return `https://wa.me/${storeWaNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export type ChatTextSegment =
  | { type: 'text'; value: string }
  | { type: 'product'; label: string; slug: string };

/**
 * Splits an AI reply into plain text and clickable product link segments
 * by matching either `/produk/<slug>` paths or exact catalog product names.
 */
export function segmentChatTextWithProducts(
  text: string,
  products: Array<{ name: string; slug: string }>
): ChatTextSegment[] {
  if (!text) return [];
  if (!products || products.length === 0) return [{ type: 'text', value: text }];

  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sortedByLen = [...products].sort((a, b) => b.name.length - a.name.length);
  const slugMap = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
  const nameMap = new Map(products.map((p) => [p.name.toLowerCase(), p]));

  const patterns: string[] = [];
  if (products.some((p) => p.slug)) {
    patterns.push(`\\/produk\\/(?:${sortedByLen.map((p) => escapeRegex(p.slug)).join('|')})`);
  }
  sortedByLen.forEach((p) => {
    if (p.name.trim()) patterns.push(escapeRegex(p.name));
  });

  if (patterns.length === 0) return [{ type: 'text', value: text }];

  const regex = new RegExp(`(${patterns.join('|')})`, 'gi');
  const parts = text.split(regex);
  const segments: ChatTextSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    const lower = part.toLowerCase();
    if (lower.startsWith('/produk/')) {
      const slugKey = lower.slice('/produk/'.length);
      const matched = slugMap.get(slugKey);
      if (matched) {
        segments.push({ type: 'product', label: `Lihat ${matched.name}`, slug: matched.slug });
        continue;
      }
    }
    const matchedByName = nameMap.get(lower);
    if (matchedByName) {
      segments.push({ type: 'product', label: part, slug: matchedByName.slug });
      continue;
    }
    segments.push({ type: 'text', value: part });
  }

  return segments;
}

/**
 * Cleans markdown artifacts and restricts output to at most N non-empty paragraphs.
 */
export function limitToMaxParagraphs(rawText: string, maxParagraphs: number = 3): string {
  const cleaned = formatCleanChatReply(rawText);
  if (!cleaned) return '';
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, Math.max(1, maxParagraphs));
  return paragraphs.join('\n\n');
}
