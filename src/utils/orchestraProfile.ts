import type { SavedOrchestraProfile } from '../types.ts';

const ORCHESTRA_PROFILE_PREFIX = 'oerbanstore_orchestra_profile_v1_';

export function getOrchestraStorageKey(userId: string): string {
  return `${ORCHESTRA_PROFILE_PREFIX}${userId}`;
}

export function loadSavedOrchestraProfile(userId?: string | null): SavedOrchestraProfile | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getOrchestraStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedOrchestraProfile>;
    if (!parsed || typeof parsed !== 'object') return null;
    const heightCm = Number(parsed.heightCm);
    const weightKg = Number(parsed.weightKg);
    return {
      photoDataUrl:
        typeof parsed.photoDataUrl === 'string' && parsed.photoDataUrl.startsWith('data:image/')
          ? parsed.photoDataUrl
          : null,
      heightCm: Number.isFinite(heightCm) && heightCm >= 130 && heightCm <= 220 ? Math.round(heightCm) : 170,
      weightKg: Number.isFinite(weightKg) && weightKg >= 30 && weightKg <= 180 ? Math.round(weightKg) : 64,
      genderPreference:
        parsed.genderPreference === 'pria' || parsed.genderPreference === 'wanita'
          ? parsed.genderPreference
          : 'unisex',
      recommendedSize: typeof parsed.recommendedSize === 'string' ? parsed.recommendedSize : null,
      harmonyTheme: typeof parsed.harmonyTheme === 'string' ? parsed.harmonyTheme : undefined,
      visualObservation:
        typeof parsed.visualObservation === 'string' ? parsed.visualObservation : undefined,
      matchedProductSlugs: Array.isArray(parsed.matchedProductSlugs)
        ? parsed.matchedProductSlugs.map(String)
        : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveOrchestraProfile(
  userId: string | null | undefined,
  profile: SavedOrchestraProfile
): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getOrchestraStorageKey(userId), JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}
