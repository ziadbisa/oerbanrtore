import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  PlayCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  URBAN_CONTENT_SOURCES,
  URBAN_SEED_CONTENTS,
  URBAN_TAG_DICTIONARY,
} from '../data/urbanCurationData';
import {
  fetchUrbanHubData,
  fetchUserLifestyleProfile,
  saveUserLifestyleProfile,
} from '../services/urbanApi';
import {
  URBAN_FORMAT_META,
  URBAN_PILLAR_META,
  UrbanContentFormat,
  UrbanContentItem,
  UrbanContentSource,
  UrbanPillar,
  UrbanTagEntry,
  UrbanVerdictBadge,
  UserLifestyleProfile,
  extractCriteriaFromLifestyleProfile,
  rankUrbanContentsByMatchScore,
} from '../utils/urbanCuration';

const PILLARS: UrbanPillar[] = ['fitness', 'nutrition', 'skincare', 'style', 'habits'];
const FORMATS: Array<UrbanContentFormat | 'all'> = [
  'all',
  'playbook',
  'video_companion',
  'fact_check',
  'buying_criteria',
];

const VERDICT_STYLE: Record<UrbanVerdictBadge, string> = {
  PROVEN: 'bg-emerald-primary/15 text-emerald-primary border border-emerald-primary/30',
  CONDITIONAL: 'bg-amber-500/15 text-amber-900 border border-amber-500/35',
  SKIP: 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/30',
};

const EMPTY_PROFILE: UserLifestyleProfile = {
  skinType: '',
  skinConcerns: [],
  workoutEnv: '',
  dietGoal: '',
  colorUndertone: '',
  dailyTimeBudgetMin: 20,
};

export function UrbanPage() {
  const navigate = useNavigate();
  const { pillar: routePillar } = useParams<{ pillar?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useStore();

  const activePillar: UrbanPillar | 'all' =
    routePillar && PILLARS.includes(routePillar as UrbanPillar)
      ? (routePillar as UrbanPillar)
      : 'all';

  const rawFormat = searchParams.get('format') as UrbanContentFormat | null;
  const activeFormat: UrbanContentFormat | 'all' =
    rawFormat && FORMATS.includes(rawFormat) ? rawFormat : 'all';

  const selectedTags = useMemo(() => {
    const raw = searchParams.get('tag') || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [searchParams]);

  const [sources, setSources] = useState<UrbanContentSource[]>(URBAN_CONTENT_SOURCES);
  const [tags, setTags] = useState<UrbanTagEntry[]>(URBAN_TAG_DICTIONARY);
  const [contents, setContents] = useState<UrbanContentItem[]>(URBAN_SEED_CONTENTS);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);

  const [showTagFilter, setShowTagFilter] = useState(selectedTags.length > 0);
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [showSourcesPanel, setShowSourcesPanel] = useState(false);

  const [lifestyleProfile, setLifestyleProfile] = useState<UserLifestyleProfile>(EMPTY_PROFILE);
  const [useProfileMatching, setUseProfileMatching] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchUrbanHubData()
      .then((res) => {
        if (!active) return;
        setSources(res.sources);
        setTags(res.tags);
        setContents(res.contents);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchUserLifestyleProfile(user?.id).then((loaded) => {
      if (!active || !loaded) return;
      setLifestyleProfile(loaded);
      const hasValues = Boolean(
        loaded.skinType || loaded.workoutEnv || loaded.dietGoal || loaded.colorUndertone
      );
      if (hasValues) {
        setUseProfileMatching(true);
      }
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const tagBySlug = useMemo(() => new Map(tags.map((t) => [t.slug, t])), [tags]);

  const visibleTagsForPillar = useMemo(() => {
    if (activePillar === 'all') {
      return tags.filter((t) => t.tagGroup === 'hard_attribute' || t.tagGroup === 'goal').slice(0, 20);
    }
    return tags.filter((t) => t.pillar === activePillar || t.pillar === 'general');
  }, [tags, activePillar]);

  const updateFilterParams = (nextFormat: UrbanContentFormat | 'all', nextTags: string[]) => {
    const params = new URLSearchParams();
    if (nextFormat !== 'all') params.set('format', nextFormat);
    if (nextTags.length > 0) params.set('tag', nextTags.join(','));
    setSearchParams(params, { replace: true });
  };

  const toggleTag = (slug: string) => {
    const exists = selectedTags.includes(slug);
    const next = exists ? selectedTags.filter((t) => t !== slug) : [...selectedTags, slug];
    updateFilterParams(activeFormat, next);
  };

  const rankedItems = useMemo(() => {
    const manualHard: string[] = [];
    const manualGoals: string[] = [];
    const manualContexts: string[] = [];
    const manualMethods: string[] = [];

    selectedTags.forEach((slug) => {
      const def = tagBySlug.get(slug);
      if (!def) return;
      if (def.tagGroup === 'hard_attribute') manualHard.push(slug);
      else if (def.tagGroup === 'goal') manualGoals.push(slug);
      else if (def.tagGroup === 'context') manualContexts.push(slug);
      else manualMethods.push(slug);
    });

    const profileCriteria = useProfileMatching
      ? extractCriteriaFromLifestyleProfile(lifestyleProfile)
      : { hardAttributes: [], goals: [], contexts: [] };

    const mergedHard = Array.from(
      new Set([...(profileCriteria.hardAttributes || []), ...manualHard])
    );
    const mergedGoals = Array.from(new Set([...(profileCriteria.goals || []), ...manualGoals]));
    const mergedContexts = Array.from(
      new Set([...(profileCriteria.contexts || []), ...manualContexts])
    );

    const ranked = rankUrbanContentsByMatchScore(contents, {
      pillar: activePillar,
      format: activeFormat,
      hardAttributes: mergedHard,
      goals: mergedGoals,
      contexts: mergedContexts,
      ingredientOrMethods: manualMethods,
    });

    const q = deferredSearch.trim().toLowerCase();
    if (!q) return ranked;
    return ranked.filter(
      ({ content }) =>
        content.title.toLowerCase().includes(q) ||
        content.sourceName.toLowerCase().includes(q) ||
        content.tldrPoints.some((p) => p.toLowerCase().includes(q)) ||
        content.tagSlugs.some((slug) => {
          const label = tagBySlug.get(slug)?.labelId.toLowerCase() || '';
          return slug.includes(q) || label.includes(q);
        })
    );
  }, [
    contents,
    activePillar,
    activeFormat,
    selectedTags,
    tagBySlug,
    useProfileMatching,
    lifestyleProfile,
    deferredSearch,
  ]);

  const activeSources = useMemo(() => sources.filter((s) => s.isActive), [sources]);
  const autoIngestSources = useMemo(
    () =>
      activeSources.filter(
        (s) => s.isAutoIngest && (activePillar === 'all' || s.pillar === activePillar)
      ),
    [activeSources, activePillar]
  );
  const evergreenSources = useMemo(
    () =>
      activeSources.filter(
        (s) => !s.isAutoIngest && (activePillar === 'all' || s.pillar === activePillar)
      ),
    [activeSources, activePillar]
  );

  const hasMatchingCriteria =
    selectedTags.length > 0 ||
    (useProfileMatching &&
      Boolean(
        lifestyleProfile.skinType ||
          lifestyleProfile.workoutEnv ||
          lifestyleProfile.dietGoal ||
          lifestyleProfile.colorUndertone
      ));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const saved = await saveUserLifestyleProfile(user?.id, lifestyleProfile);
      setLifestyleProfile(saved);
      setUseProfileMatching(true);
      showToast('Profil gaya hidup disimpan. Konten diurutkan berdasarkan match score deterministik.');
      setShowProfilePanel(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan profil gaya hidup.');
    } finally {
      setSavingProfile(false);
    }
  };

  const pillarTitle =
    activePillar === 'all'
      ? 'Urban — Kurasi Gaya Hidup Berbasis Bukti | OerbanStore'
      : `Urban ${URBAN_PILLAR_META[activePillar].label} — Kurasi Berbasis Bukti | OerbanStore`;

  const pillarDesc =
    activePillar === 'all'
      ? 'Simple, Produktif, Worth It. Kurasi konten Fitness, Nutrition, Skincare, Style & Habits dari sumber Tier 1 & Tier 2 terverifikasi.'
      : URBAN_PILLAR_META[activePillar].shortDesc;

  return (
    <section className="w-full flex-1 px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title={pillarTitle}
        description={pillarDesc}
        canonicalPath={activePillar === 'all' ? '/urban' : `/urban/${activePillar}`}
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Editorial Hub Header */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/70 shadow-xs flex flex-col gap-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <button
                type="button"
                onClick={() => navigate(activePillar === 'all' ? '/' : '/urban')}
                aria-label={activePillar === 'all' ? 'Kembali ke Beranda' : 'Semua Pilar Urban'}
                className="w-10 h-10 rounded-xl bg-surface-container hover:bg-surface-container-high border border-border-subtle/70 flex items-center justify-center text-on-surface transition-colors shrink-0 active:scale-95"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase tracking-wider">
                    SIMPLE · PRODUKTIF · WORTH IT
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-secondary inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{activeSources.length} Sumber Whitelist Terverifikasi</span>
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                  {activePillar === 'all'
                    ? 'Urban — Kurasi Gaya Hidup Berbasis Bukti'
                    : `Urban · ${URBAN_PILLAR_META[activePillar].label}`}
                </h1>
                <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
                  {pillarDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                aria-expanded={showProfilePanel}
                onClick={() => setShowProfilePanel((v) => !v)}
                className={`h-10 px-3.5 rounded-xl border font-display text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  useProfileMatching
                    ? 'bg-volt-accent text-primary border-primary/20'
                    : 'bg-surface-white text-on-surface border-border-subtle hover:bg-surface-container'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{useProfileMatching ? 'Profil Aktif' : 'Sesuaikan Profil'}</span>
              </button>

              <button
                type="button"
                aria-expanded={showSourcesPanel}
                onClick={() => setShowSourcesPanel((v) => !v)}
                className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle hover:bg-surface-container font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Whitelist Sumber</span>
              </button>

              <Link
                to="/store"
                className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Store</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* 5-Pillar Navigation Tabs */}
          <nav
            aria-label="Pilar Konten Urban"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1"
          >
            <Link
              to="/urban"
              aria-current={activePillar === 'all' ? 'page' : undefined}
              className={`px-4 h-10 rounded-xl font-display text-xs font-bold uppercase tracking-wider inline-flex items-center shrink-0 transition-colors ${
                activePillar === 'all'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
              }`}
            >
              Semua Pilar ({contents.length})
            </Link>
            {PILLARS.map((p) => {
              const count = contents.filter((c) => c.pillar === p).length;
              const isSelected = activePillar === p;
              return (
                <Link
                  key={p}
                  to={`/urban/${p}`}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`px-4 h-10 rounded-xl font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span>{URBAN_PILLAR_META[p].label}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      isSelected ? 'text-volt-accent' : 'text-text-muted'
                    }`}
                  >
                    {count}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Expandable Personal Lifestyle Profile Panel (Phase 2 Deterministic Match Score) */}
        {showProfilePanel && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-primary/20 shadow-sm flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-on-surface">
                  Profil Gaya Hidup Personal (Pencocokan Tag Deterministik)
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Konten yang bertentangan dengan atribut Anda (mis. kulit kering vs berminyak) otomatis disaring keluar dan diurutkan berdasarkan <code>match_score</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProfilePanel(false)}
                aria-label="Tutup panel profil"
                className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Jenis Kulit
                </span>
                <select
                  value={lifestyleProfile.skinType || ''}
                  onChange={(e) =>
                    setLifestyleProfile((prev) => ({
                      ...prev,
                      skinType: e.target.value as UserLifestyleProfile['skinType'],
                    }))
                  }
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  <option value="">Semua Jenis Kulit</option>
                  <option value="oily_skin">Kulit Berminyak</option>
                  <option value="dry_skin">Kulit Kering</option>
                  <option value="combination_skin">Kulit Kombinasi</option>
                  <option value="sensitive_skin">Kulit Sensitif</option>
                  <option value="normal_skin">Kulit Normal</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Lingkungan Latihan
                </span>
                <select
                  value={lifestyleProfile.workoutEnv || ''}
                  onChange={(e) =>
                    setLifestyleProfile((prev) => ({
                      ...prev,
                      workoutEnv: e.target.value as UserLifestyleProfile['workoutEnv'],
                    }))
                  }
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  <option value="">Bebas (Rumah / Gym)</option>
                  <option value="home_workout">Latihan di Rumah</option>
                  <option value="gym_workout">Latihan di Gym</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Target Nutrisi
                </span>
                <select
                  value={lifestyleProfile.dietGoal || ''}
                  onChange={(e) =>
                    setLifestyleProfile((prev) => ({
                      ...prev,
                      dietGoal: e.target.value as UserLifestyleProfile['dietGoal'],
                    }))
                  }
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  <option value="">Belum Ditentukan</option>
                  <option value="calorie_deficit">Defisit Kalori</option>
                  <option value="maintenance">Jaga Berat Badan</option>
                  <option value="lean_bulk">Naik Massa Otot (Lean Bulk)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Undertone Warna Kulit
                </span>
                <select
                  value={lifestyleProfile.colorUndertone || ''}
                  onChange={(e) =>
                    setLifestyleProfile((prev) => ({
                      ...prev,
                      colorUndertone: e.target.value as UserLifestyleProfile['colorUndertone'],
                    }))
                  }
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  <option value="">Semua Undertone</option>
                  <option value="warm_undertone">Undertone Hangat (Warm)</option>
                  <option value="cool_undertone">Undertone Dingin (Cool)</option>
                  <option value="neutral_undertone">Undertone Netral</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer min-h-8">
                <input
                  type="checkbox"
                  checked={useProfileMatching}
                  onChange={(e) => setUseProfileMatching(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                Aktifkan pengurutan berdasarkan profil saya
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLifestyleProfile(EMPTY_PROFILE);
                    setUseProfileMatching(false);
                  }}
                  className="h-9 px-3.5 rounded-xl border border-border-subtle text-xs font-bold text-on-surface-variant hover:text-on-surface"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-9 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan & Terapkan'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Transparent Verified Whitelist Sources Panel */}
        {showSourcesPanel && (
          <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/80 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-on-surface">
                  Daftar Whitelist Sumber Terverifikasi ({autoIngestSources.length + evergreenSources.length})
                </h2>
                <p className="text-xs text-on-surface-variant">
                  100% konten Urban berasal dari sumber Tier 1 (lembaga/jurnal/database) dan Tier 2 (praktisi terverifikasi) yang melewati Quality Gate deterministik.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSourcesPanel(false)}
                aria-label="Tutup daftar sumber"
                className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
                  Auto-Ingestion Aktif ({autoIngestSources.length})
                </span>
                <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
                  {autoIngestSources.map((src) => (
                    <a
                      key={src.sourceKey}
                      href={src.feedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-border-subtle/60 flex items-start justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display text-xs font-bold text-on-surface">
                            {src.name}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-primary text-volt-accent font-mono text-[9px] font-bold">
                            TIER {src.tier}
                          </span>
                          {src.locale === 'id' && (
                            <span className="px-1.5 py-0.2 rounded bg-secondary/15 text-secondary font-mono text-[9px] font-bold">
                              ID
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-on-surface-variant mt-0.5 line-clamp-2">
                          {src.credentialNote}
                        </p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Evergreen &amp; Database Rujukan ({evergreenSources.length})
                </span>
                <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
                  {evergreenSources.map((src) => (
                    <a
                      key={src.sourceKey}
                      href={src.feedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-border-subtle/60 flex items-start justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display text-xs font-bold text-on-surface">
                            {src.name}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-surface-container-highest text-on-surface font-mono text-[9px] font-bold">
                            TIER {src.tier} · REF
                          </span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant mt-0.5 line-clamp-2">
                          {src.credentialNote}
                        </p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Format Filters + Search + Closed Tag Dictionary Toggle */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
              role="group"
              aria-label="Filter Format Editorial"
            >
              {FORMATS.map((fmt) => {
                const isSelected = activeFormat === fmt;
                const label = fmt === 'all' ? 'Semua Format' : URBAN_FORMAT_META[fmt].shortLabel;
                return (
                  <button
                    key={fmt}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilterParams(fmt, selectedTags)}
                    className={`h-9 px-3.5 rounded-lg font-display text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-white border border-border-subtle/80 text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}

              <button
                type="button"
                aria-expanded={showTagFilter}
                onClick={() => setShowTagFilter((v) => !v)}
                className={`h-9 px-3.5 rounded-lg font-display text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedTags.length > 0
                    ? 'bg-volt-accent text-primary'
                    : 'bg-surface-white border border-border-subtle/80 text-on-surface hover:bg-surface-container'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Filter Tag {selectedTags.length > 0 ? `(${selectedTags.length})` : ''}</span>
              </button>
            </div>

            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari topik, bahan, atau sumber..."
                aria-label="Cari konten Urban"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface-white border border-border-subtle text-xs text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Closed-Dictionary Multi-Tag Selector */}
          {showTagFilter && (
            <div className="p-4 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-on-surface">
                  <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Filter Kamus Tag Resmi{' '}
                    {activePillar !== 'all' ? `(${URBAN_PILLAR_META[activePillar].label})` : ''}
                  </span>
                </div>
                {selectedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateFilterParams(activeFormat, [])}
                    className="text-xs font-semibold text-crimson-danger hover:underline"
                  >
                    Reset Tag
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {visibleTagsForPillar.map((tag) => {
                  const active = selectedTags.includes(tag.slug);
                  return (
                    <button
                      key={tag.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTag(tag.slug)}
                      className={`h-8 px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-volt-accent'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                      }`}
                    >
                      {tag.labelId}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Curated Editorial Feed */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 rounded-2xl bg-surface-white border border-border-subtle/60 animate-pulse"
              />
            ))}
          </div>
        ) : rankedItems.length === 0 ? (
          <div
            aria-live="polite"
            className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/70 flex flex-col items-center gap-3"
          >
            <p className="font-display text-base font-bold text-on-surface">
              Belum ada konten yang cocok dengan kombinasi filter ini
            </p>
            <p className="text-xs sm:text-sm text-on-surface-variant max-w-md">
              Coba hapus sebagian tag filter atau nonaktifkan sementara profil personal untuk melihat semua panduan terkurasi.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                updateFilterParams('all', []);
              }}
              className="h-10 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Tampilkan Semua Konten
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {rankedItems.map(({ content, matchPercent }) => {
              const pillarMeta = URBAN_PILLAR_META[content.pillar];
              const formatMeta = URBAN_FORMAT_META[content.contentFormat];
              return (
                <article
                  key={content.id}
                  className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs hover:border-border-strong transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    {/* Top Metadata Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider ${pillarMeta.accentClass}`}
                        >
                          {pillarMeta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-container font-mono text-[10px] font-bold uppercase text-on-surface-variant inline-flex items-center gap-1">
                          {content.contentFormat === 'video_companion' && (
                            <PlayCircle className="w-3 h-3" aria-hidden="true" />
                          )}
                          {formatMeta.shortLabel}
                        </span>
                        {content.verdictBadge && (
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${VERDICT_STYLE[content.verdictBadge]}`}
                          >
                            {content.verdictBadge}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 font-mono text-[11px] text-text-muted tabular-nums">
                        {hasMatchingCriteria && (
                          <span className="px-2 py-0.5 rounded-full bg-volt-accent text-primary font-bold">
                            Cocok {matchPercent}%
                          </span>
                        )}
                        <span className="font-bold text-secondary">
                          Skor {content.qualityScore}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {content.readTimeMinutes}m
                        </span>
                      </div>
                    </div>

                    {/* Title */}
                    <Link
                      to={`/urban/${content.pillar}/${content.slug}`}
                      className="group focus-visible:outline-2 focus-visible:outline-primary rounded-md"
                    >
                      <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface leading-snug group-hover:underline">
                        {content.title}
                      </h2>
                    </Link>

                    {/* 15-Second TL;DR Preview */}
                    <ul className="flex flex-col gap-1.5 text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
                      {content.tldrPoints.slice(0, 2).map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="line-clamp-2">{point}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Tag Chips */}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {content.tagSlugs.slice(0, 4).map((slug) => (
                        <span
                          key={slug}
                          className="px-2 py-0.5 rounded-md bg-surface-container-low text-[11px] font-medium text-on-surface-variant"
                        >
                          {tagBySlug.get(slug)?.labelId || slug}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Card Footer: Verified Source + Action Link */}
                  <div className="pt-3 border-t border-border-subtle/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-surface-container font-mono text-[9px] font-bold text-on-surface shrink-0">
                        T{content.sourceTier}
                      </span>
                      <span className="text-[11px] font-semibold text-on-surface-variant truncate">
                        {content.sourceName}
                      </span>
                      {content.storeLinks.length > 0 && (
                        <span
                          title="Memiliki panduan produk pendukung di Store"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-primary/5 text-primary font-mono text-[9px] font-bold shrink-0"
                        >
                          <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                          Store
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/urban/${content.pillar}/${content.slug}`}
                      className="font-display text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Baca Panduan</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
