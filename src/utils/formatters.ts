/**
 * Shared pure formatting & string helpers (zero asset imports; safe in both browser & Node).
 */

export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

export function calculateRecommendedSize(heightCm: number, weightKg: number): {
  size: 'S' | 'M' | 'L' | 'XL';
  accuracy: number;
  silhouette: string;
  score: number;
} {
  const score = Number((heightCm * 0.45 + weightKg * 0.95).toFixed(1));
  if (score < 126) {
    return { size: 'S', accuracy: 97, silhouette: 'Boxy Tailored', score };
  }
  if (score < 138) {
    return { size: 'M', accuracy: 98, silhouette: 'Boxy Standard', score };
  }
  if (score < 152) {
    return { size: 'L', accuracy: 98, silhouette: 'Boxy Oversized', score };
  }
  return { size: 'XL', accuracy: 96, silhouette: 'Loose Street Fit', score };
}

export function slugify(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatDateTimeId(dateInput: string | number | Date): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput ?? '');
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeId(dateInput: string | number | Date = new Date()): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
