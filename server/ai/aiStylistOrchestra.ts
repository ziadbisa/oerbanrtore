import { GoogleGenAI } from '@google/genai';
import type { IncomingMessage } from 'node:http';
import {
  consumeQuotaWindow,
  evaluateQuotaWindow,
  formatCleanChatReply,
  formatResetCountdown,
} from '../../src/utils/aiChatUtils.ts';
import type {
  LookStylistCatalogItem,
  LookStylistRequestPayload,
  LookStylistResult,
  LookVisualReferenceItem,
  StyleOrchestraRequestPayload,
  StyleOrchestraResult,
  StyleOrchestraSectionItem,
} from '../../src/types.ts';
import { validateSameOriginBrowserRequest } from '../httpUtils.ts';
import {
  AI_LOOK_MAX_DAILY,
  AI_ORCHESTRA_MAX_DAILY,
  FREE_TIER_MODELS,
  IP_CHAT_MULTIPLIER,
  LOOK_IMAGE_MODELS,
  calculateStoreSizeFromTbBb,
  cleanSingleLine,
  parseValidatedImageDataUrl,
  pruneQuotaStore,
  resolveAuthenticatedUserIdFromReq,
  resolveAuthoritativeCatalog,
  resolveGeminiApiKey,
  serverQuotaStore,
  tryPersistentRateCheck,
  tryPersistentRateLimit,
} from './aiShared.ts';

function normalizeOrchestraSection(
  raw: unknown,
  fallbackTitle: string,
  fallbackRec: string
): StyleOrchestraSectionItem {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    title:
      cleanSingleLine(formatCleanChatReply(String(obj.title || fallbackTitle)), 70) ||
      fallbackTitle,
    recommendation:
      cleanSingleLine(formatCleanChatReply(String(obj.recommendation || fallbackRec)), 260) ||
      fallbackRec,
    tip: cleanSingleLine(formatCleanChatReply(String(obj.tip || '')), 180),
  };
}

export async function handleAiStyleOrchestra(
  payload: StyleOrchestraRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage
): Promise<{ status: number; body: StyleOrchestraResult | { error: string } }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
  if (!verifiedUserId) {
    return {
      status: 401,
      body: {
        error:
          'Fitur spesial Orkestra AI hanya tersedia untuk member yang sudah login. Silakan masuk terlebih dahulu.',
      },
    };
  }

  const parsedImage = parseValidatedImageDataUrl(payload.imageDataUrl);
  if (parsedImage && parsedImage.ok === false) {
    return { status: 400, body: { error: parsedImage.error } };
  }

  const heightCm = Number(payload.heightCm);
  const weightKg = Number(payload.weightKg);
  const validHeight =
    Number.isFinite(heightCm) && heightCm >= 130 && heightCm <= 220 ? Math.round(heightCm) : null;
  const validWeight =
    Number.isFinite(weightKg) && weightKg >= 30 && weightKg <= 180 ? Math.round(weightKg) : null;
  const tbBbComputed =
    validHeight && validWeight ? calculateStoreSizeFromTbBb(validHeight, validWeight) : null;

  const genderPref =
    payload.genderPreference === 'pria' || payload.genderPreference === 'wanita'
      ? payload.genderPreference
      : 'unisex';
  const dailyActivity = cleanSingleLine(payload.dailyActivity, 140);
  const skinOrHairNote = cleanSingleLine(payload.skinOrHairNote, 140);
  const styleGoal = cleanSingleLine(payload.styleGoal, 120);

  if (!parsedImage && !dailyActivity && !skinOrHairNote && !styleGoal && !tbBbComputed) {
    return {
      status: 400,
      body: {
        error:
          'Unggah 1 foto atau isi minimal aktivitas harian / TB & BB agar AI dapat menyusun orkestra gaya Anda.',
      },
    };
  }

  const actorKey = `orchestra:user:${verifiedUserId}`;
  const ipKey = `orchestra:ip-cap::${fallbackIpKey}`;

  const now = Date.now();
  pruneQuotaStore(now);
  const memClient = evaluateQuotaWindow(serverQuotaStore.get(actorKey), now, AI_ORCHESTRA_MAX_DAILY);
  const memIp = evaluateQuotaWindow(
    serverQuotaStore.get(ipKey),
    now,
    AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER
  );

  if (memClient.exhausted || memIp.exhausted) {
    const resetAt = memClient.exhausted ? memClient.resetAt : memIp.resetAt;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_ORCHESTRA_MAX_DAILY} sesi Orkestra Gaya AI per 24 jam telah tercapai. Silakan coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const [dbClientCheck, dbIpCheck] = await Promise.all([
    tryPersistentRateCheck(actorKey, AI_ORCHESTRA_MAX_DAILY, 24 * 60 * 60),
    tryPersistentRateCheck(ipKey, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
  ]);

  if ((dbClientCheck && !dbClientCheck.allowed) || (dbIpCheck && !dbIpCheck.allowed)) {
    const resetAt =
      dbClientCheck && !dbClientCheck.allowed ? dbClientCheck.resetAtMs : dbIpCheck!.resetAtMs;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_ORCHESTRA_MAX_DAILY} sesi Orkestra Gaya AI per 24 jam telah tercapai. Silakan coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const apiKey = resolveGeminiApiKey(['CS_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'CS_GEMINI_API_KEY belum terpasang di server (.env) untuk menjalankan Orkestra Gaya AI.',
      },
    };
  }

  const catalog = await resolveAuthoritativeCatalog();
  const validSlugs = new Set(catalog.map((c) => c.slug));
  const catalogConcise = catalog
    .filter((c) => !c.soldOut)
    .slice(0, 20)
    .map(
      (c) =>
        `- slug: "${c.slug}" | nama: "${c.name}" | segmen: ${c.category} | warna: ${c.colorway} | spek: ${c.fabricSpec} (${c.fitSilhouette})`
    )
    .join('\n');

  const systemInstruction = `Anda adalah Chief Personal Style Conductor di OerbanStore — platform Simple Life di Indonesia yang memadukan seluruh penampilan seseorang layaknya sebuah orkestra yang selaras dan tenang lintas kategori.

TUGAS ANDA:
Analisis foto pengguna (jika dilampirkan: perhatikan proporsi wajah/siluet umum, tone warna yang harmonis, dan kesan rapi harian secara sopan tanpa menghakimi fisik) serta data singkat pengguna, lalu susun ORKESTRA GAYA SIMPLE LIFE yang menyatu dari atas ke bawah:
1. haircut: Potongan rambut & penataan simpel yang menyeimbangkan bentuk wajah dan praktis dirawat setiap hari.
2. skincare: Langkah skincare minimalis & tepat guna (3-4 langkah esensial: cleanser, moisturizer, sunscreen/treatment sesuai kondisi & iklim tropis).
3. hat: Model & warna topi/headwear yang proporsional jika beraktivitas luar ruang.
4. top: Pilihan baju/atasan (warna, bahan, potongan${tbBbComputed ? `, sebutkan rekomendasi Size ${tbBbComputed.size}` : ''}) yang bersih dan nyaman.
5. bottom: Pilihan celana/bawahan yang menyeimbangkan siluet atasan dan postur.
6. shoes: Model & warna sepatu yang selaras dengan celana, nyaman dipakai harian, dan menjaga proporsi kaki.
7. accessories: Aksesoris kekinian fungsional (maksimal 2-3 aksen seperti jam tangan minimalis, kacamata, atau tas harian) agar rapi tanpa berlebihan.
8. perfume: Karakter aroma parfum (top/heart/base notes ringan dan tahan lama) yang menyatu dengan aktivitas dan iklim tropis.

ATURAN OUTPUT JSON WAJIB:
- Kembalikan HANYA 1 objek JSON valid tanpa teks pembuka/penutup dan tanpa markdown bintang (*).
- Struktur JSON persis:
{
  "harmonyTheme": "Judul singkat tema harmoni gaya personal (maks 12 kata)",
  "visualObservation": "1-2 kalimat ringkas tentang palet warna & proporsi siluet yang paling mengangkat kesan bersih, tenang, dan berkarakter bagi pengguna",
  "sections": {
    "haircut": { "title": "Nama gaya potongan rambut", "recommendation": "Penjelasan ringkas 1-2 kalimat", "tip": "Tips perawatan simpel 1 kalimat" },
    "skincare": { "title": "Fokus rutinitas skincare simpel", "recommendation": "Urutan esensial pagi/malam yang ringkas", "tip": "Kandungan/kebiasaan kunci yang disarankan" },
    "hat": { "title": "Siluet & warna topi", "recommendation": "Alasan proporsi dengan wajah & outfit", "tip": "Kapan & cara memakainya agar tetap rapi" },
    "top": { "title": "Pilihan baju / atasan utama", "recommendation": "Rekomendasi bahan, warna, dan potongan presisi", "tip": "Tips jatuhnya bahu/panjang baju" },
    "bottom": { "title": "Pilihan celana / bawahan", "recommendation": "Siluet & warna bawahan penyeimbang atasan", "tip": "Tips jatuhnya potongan di sepatu" },
    "shoes": { "title": "Pilihan sepatu", "recommendation": "Siluet, material, dan warna sepatu yang menyatu dengan bawahan", "tip": "Tips kenyamanan & perawatan ringan" },
    "accessories": { "title": "Aksesoris kekinian penyempurna", "recommendation": "Kombinasi 2 aksesoris modern minimalis", "tip": "Aturan satu aksen utama agar tetap simple life" },
    "perfume": { "title": "Karakter aroma parfum", "recommendation": "Profil wangi yang bersih, segar, dan berkarakter sesuai aktivitas harian", "tip": "Titik semprot agar tahan lama tanpa menyengat" }
  },
  "curationNote": "1 kalimat mengapa kombinasi ini mengurangi decision fatigue dan selaras dipakai berulang kali",
  "matchedProductSlugs": ["pilih 1 sampai 3 slug dari DAFTAR PRODUK KURASI OERBANSTORE yang paling selaras"]
}

DAFTAR PRODUK KURASI OERBANSTORE (Hanya pilih slug dari daftar ini untuk matchedProductSlugs):
${catalogConcise || '(Katalog kosong)'}`;

  const userProfileLines = [
    `Preferensi gaya: ${genderPref.toUpperCase()}`,
    validHeight && validWeight
      ? `Postur: Tinggi ${validHeight} cm, Berat ${validWeight} kg (Rekomendasi kalkulator 1:1 OerbanStore: Size ${tbBbComputed!.size} - ${tbBbComputed!.silhouette})`
      : 'Postur: Tidak diisi (berikan panduan proporsi universal)',
    `Aktivitas utama harian: ${dailyActivity || 'Aktivitas harian modern fleksibel (kerja, komuter, santai)'}`,
    `Catatan kulit / rambut: ${skinOrHairNote || 'Normal tropis, utamakan perawatan simpel & bersih'}`,
    `Tujuan / nuansa yang diinginkan: ${styleGoal || 'Simple life, rapi, tenang, mudah dipadu-padankan'}`,
    parsedImage
      ? 'Foto terlampir: Analisis harmoni warna, bentuk kerangka wajah/rambut, dan proporsi gaya yang paling serasi.'
      : 'Tanpa foto: Susun orkestrasi gaya berdasarkan profil data di atas.',
  ].join('\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (parsedImage && parsedImage.ok) {
    parts.push({
      inlineData: {
        mimeType: parsedImage.mimeType,
        data: parsedImage.base64Data,
      },
    });
  }
  parts.push({ text: userProfileLines });

  const ai = new GoogleGenAI({ apiKey });
  let parsedObj: Record<string, unknown> | null = null;
  let usedModel = '';

  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 1100,
          responseMimeType: 'application/json',
        },
      });
      const rawText = response.text?.trim() || '';
      if (!rawText) continue;
      const jsonCandidate = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const decoded = JSON.parse(jsonCandidate) as Record<string, unknown>;
      if (decoded && typeof decoded === 'object' && decoded.sections) {
        parsedObj = decoded;
        usedModel = model;
        break;
      }
    } catch {
      // Try fallback model
    }
  }

  if (!parsedObj) {
    return {
      status: 502,
      body: {
        error: 'Konduktor AI sedang sibuk menyusun harmoni gaya. Silakan coba beberapa saat lagi.',
      },
    };
  }

  const [dbClient] = await Promise.all([
    tryPersistentRateLimit(actorKey, AI_ORCHESTRA_MAX_DAILY, 24 * 60 * 60),
    tryPersistentRateLimit(ipKey, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
  ]);

  const quotaInfo = dbClient
    ? {
        used: dbClient.count,
        max: AI_ORCHESTRA_MAX_DAILY,
        remaining: dbClient.remaining,
        resetAt: dbClient.resetAtMs,
      }
    : (() => {
        const nextC = consumeQuotaWindow(memClient, now, AI_ORCHESTRA_MAX_DAILY);
        serverQuotaStore.set(actorKey, { windowStart: nextC.windowStart, count: nextC.count });
        const nextI = consumeQuotaWindow(memIp, now, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER);
        serverQuotaStore.set(ipKey, { windowStart: nextI.windowStart, count: nextI.count });
        return {
          used: nextC.count,
          max: AI_ORCHESTRA_MAX_DAILY,
          remaining: nextC.remaining,
          resetAt: nextC.resetAt,
        };
      })();

  const rawSections =
    parsedObj.sections && typeof parsedObj.sections === 'object'
      ? (parsedObj.sections as Record<string, unknown>)
      : {};
  const rawSlugs = Array.isArray(parsedObj.matchedProductSlugs) ? parsedObj.matchedProductSlugs : [];
  const matchedProductSlugs = Array.from(
    new Set(
      rawSlugs
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => validSlugs.has(s))
    )
  ).slice(0, 4);

  return {
    status: 200,
    body: {
      harmonyTheme:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.harmonyTheme || '')), 110) ||
        'Harmoni Simple Life Harian',
      visualObservation:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.visualObservation || '')), 300) ||
        'Palet netral terstruktur dengan siluet bersih menjaga penampilan tetap tenang, proporsional, dan siap untuk berbagai agenda.',
      recommendedSize: tbBbComputed ? `${tbBbComputed.size} (${tbBbComputed.silhouette})` : null,
      sections: {
        haircut: normalizeOrchestraSection(
          rawSections.haircut,
          'Potongan Rambut Rapi Natural',
          'Potongan bertekstur bersih di sisi samping dengan bagian atas proporsional yang mudah ditata dalam 2 menit.'
        ),
        skincare: normalizeOrchestraSection(
          rawSections.skincare,
          'Skincare Esensial 3 Langkah',
          'Pembersih wajah lembut, pelembap ringan penjaga skin barrier, dan sunscreen SPF 50 setiap pagi.'
        ),
        hat: normalizeOrchestraSection(
          rawSections.hat,
          'Structured Unbranded Cap',
          'Topi berstruktur minimalis warna arang atau olive gelap untuk melindungi wajah saat aktivitas luar ruang.'
        ),
        top: normalizeOrchestraSection(
          rawSections.top,
          'Atasan Katun Tebal Terstruktur',
          'Kaos atau outer berbahan katun heavyweight jatuh rapi yang tidak mudah kusut dipakai seharian.'
        ),
        bottom: normalizeOrchestraSection(
          rawSections.bottom,
          'Celana Potongan Relaxed Straight',
          'Siluet lurus proporsional berwarna earth-tone atau hitam matte untuk mobilitas tinggi.'
        ),
        shoes: normalizeOrchestraSection(
          rawSections.shoes,
          'Sneakers Low-Profile Minimalis',
          'Sepatu kanvas atau kulit bersih berwarna bone white atau charcoal yang mudah dipadukan dengan berbagai celana.'
        ),
        accessories: normalizeOrchestraSection(
          rawSections.accessories,
          'Aksesoris Fungsional Minimalis',
          'Jam tangan dial bersih dan tas selempang ringkas berbahan tahan cuaca sebagai aksen fungsional.'
        ),
        perfume: normalizeOrchestraSection(
          rawSections.perfume,
          'Parfum Clean Woody & Citrus',
          'Aroma segar bergamot di awal yang berpadu dengan cedarwood lembut agar tetap rapi dan menenangkan sepanjang hari.'
        ),
      },
      curationNote:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.curationNote || '')), 240) ||
        'Seluruh elemen dipilih dengan prinsip Simple Life agar saling menyatu tanpa perlu banyak barang di lemari.',
      matchedProductSlugs,
      model: usedModel,
      quota: quotaInfo,
    },
  };
}

function getPrimaryCategoryRole(filterTags: string[]): string {
  const ordered = ['Aksesori', 'Baju', 'Celana', 'Sepatu', 'Skincare', 'Parfum', 'Tools'];
  for (const tag of ordered) {
    if (filterTags.includes(tag)) return tag;
  }
  if (filterTags.includes('Outerwear') || filterTags.includes('Tees')) return 'Baju';
  if (filterTags.includes('Bottoms')) return 'Celana';
  return 'Aksesori';
}

function buildDeterministicLookSelection(
  targetItem: LookStylistCatalogItem,
  candidates: LookStylistCatalogItem[]
): string[] {
  const rolePriority = ['Baju', 'Celana', 'Aksesori', 'Sepatu', 'Skincare', 'Parfum', 'Tools'];
  const targetRole = getPrimaryCategoryRole(targetItem.filterTags);
  const pickedIds: string[] = [];
  const usedIds = new Set<string>([targetItem.id]);

  for (const role of rolePriority) {
    if (pickedIds.length >= 3) break;
    if (role === targetRole) continue;
    const match = candidates.find(
      (item) => !usedIds.has(item.id) && getPrimaryCategoryRole(item.filterTags) === role
    );
    if (match) {
      pickedIds.push(match.id);
      usedIds.add(match.id);
    }
  }

  for (const item of candidates) {
    if (pickedIds.length >= 3) break;
    if (!usedIds.has(item.id)) {
      pickedIds.push(item.id);
      usedIds.add(item.id);
    }
  }

  return [targetItem.id, ...pickedIds];
}

function describeBodyBuild(heightCm: number, weightKg: number): string {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  if (bmi < 19.5) return 'slender lean proportions';
  if (bmi < 24.5) return 'balanced average build';
  if (bmi < 28) return 'athletic solid build';
  return 'broad fuller build';
}

const LOOK_EXCLUSION_RULES: Record<string, string> = {
  headwear: 'NO hat, NO cap, NO bucket hat, NO headwear of any kind (bare natural hair/head)',
  bag: 'NO bag, NO sling bag, NO handbag, NO crossbody strap, empty shoulders and hands',
  watch: 'NO wristwatch, bare wrists',
  jewelry: 'NO necklace, NO chain, NO pendant, NO earrings, bare neck',
  shoes: 'NO styled sneakers or fashion shoes (plain barefoot or simple neutral socks)',
  skincare: 'NO skincare bottles, NO cosmetic jars or droppers',
  perfume: 'NO perfume bottles, NO fragrance atomizers',
  tools: 'NO grooming tools, NO brushes, NO trimmers, NO handheld steamer or accessories',
};

export function buildLookImagePromptText(params: {
  gender: 'pria' | 'wanita';
  heightCm: number;
  weightKg: number;
  hasMemberPhoto: boolean;
  wornItems: Array<{
    name: string;
    categoryRole: string;
    colorway: string;
    hasImageRef: boolean;
    imageRefIndex?: number;
    isModestyFallback?: boolean;
  }>;
  excludedCategories: string[];
}): string {
  const { gender, heightCm, weightKg, hasMemberPhoto, wornItems, excludedCategories } = params;
  const buildDesc = describeBodyBuild(heightCm, weightKg);
  const genderSubject =
    gender === 'wanita'
      ? 'Indonesian young adult woman model'
      : 'Indonesian young adult man model';

  const subjectLine = hasMemberPhoto
    ? `Subject: Keep the exact face, identity, hair, and proportions of the person in Reference Image #1 (member photo), posed full-body standing upright facing forward centered head-to-toe (${heightCm} cm, ${weightKg} kg, ${buildDesc}).`
    : `Subject: ${genderSubject}, approximately ${heightCm} cm tall and ${weightKg} kg (${buildDesc}), standing upright facing forward with natural relaxed posture showing head to toe cleanly centered.`;

  const wornLines = wornItems.map((item) => {
    const refTag =
      item.hasImageRef && item.imageRefIndex
        ? ` — MUST match Reference Image #${item.imageRefIndex} faithfully in exact design, silhouette, color, texture, and visual details`
        : '';
    const modestyNote = item.isModestyFallback
      ? ' (automatic basic modest base-layer garment from catalog solely to keep the model properly clothed)'
      : ' (user-selected product — MUST be clearly visible and worn/held accurately)';
    return `- [${item.categoryRole.toUpperCase()}] ${item.name} (${item.colorway})${modestyNote}${refTag}.`;
  });

  const exclusionLines = excludedCategories
    .map((cat) => LOOK_EXCLUSION_RULES[cat.toLowerCase()])
    .filter((rule): rule is string => Boolean(rule));

  const exclusionSection =
    exclusionLines.length > 0
      ? `\nSTRICT EXCLUSIONS (the user unchecked these items, so DO NOT include them anywhere in the image):\n${exclusionLines.map((r) => `- ${r}`).join('\n')}`
      : '';

  return [
    'Full-body minimalist editorial fashion lookbook studio photograph on a seamless soft light warm grey background (#EAE8E3).',
    subjectLine,
    'EXACT ITEMS TO WEAR / SHOW ON THE MODEL:',
    wornLines.length > 0
      ? wornLines.join('\n')
      : '- Basic plain neutral minimalist t-shirt and trousers only.',
    exclusionSection,
    'Requirements: Soft diffused studio lighting, crisp fabric drape, photorealistic editorial photography, no text, no watermarks, no UI overlays, no floating product cut-outs.',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleAiLookStylistPayload(
  payload: LookStylistRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage,
  options?: { skipRemoteAi?: boolean; testActorUserId?: string }
): Promise<{ status: number; body: LookStylistResult | { error: string } }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const verifiedUserId =
    options?.skipRemoteAi && options?.testActorUserId
      ? options.testActorUserId
      : await resolveAuthenticatedUserIdFromReq(req);

  if (!verifiedUserId) {
    return {
      status: 401,
      body: {
        error:
          'Fitur AI Look Stylist hanya tersedia untuk member yang sudah login. Silakan masuk terlebih dahulu.',
      },
    };
  }

  const targetProductId = cleanSingleLine(payload.targetProductId, 80);
  if (!targetProductId) {
    return { status: 400, body: { error: 'ID produk yang dilihat wajib disertakan.' } };
  }

  const gender: 'pria' | 'wanita' = payload.gender === 'wanita' ? 'wanita' : 'pria';
  const heightNum = Number(payload.heightCm);
  const weightNum = Number(payload.weightKg);
  if (
    !Number.isFinite(heightNum) ||
    heightNum < 130 ||
    heightNum > 220 ||
    !Number.isFinite(weightNum) ||
    weightNum < 30 ||
    weightNum > 180
  ) {
    return {
      status: 400,
      body: { error: 'Isi tinggi badan (130–220 cm) dan berat badan (30–180 kg) yang valid.' },
    };
  }
  const heightCm = Math.round(heightNum);
  const weightKg = Math.round(weightNum);

  const parsedMemberPhoto = parseValidatedImageDataUrl(payload.memberPhotoDataUrl);
  if (parsedMemberPhoto && parsedMemberPhoto.ok === false) {
    return { status: 400, body: { error: parsedMemberPhoto.error } };
  }

  const hasTrustedMemberPhoto = Boolean(verifiedUserId && parsedMemberPhoto && parsedMemberPhoto.ok);

  const rawClientCatalog = Array.isArray(payload.catalog) ? payload.catalog.slice(0, 40) : [];
  const clientPool: LookStylistCatalogItem[] = rawClientCatalog
    .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
    .map((item) => ({
      id: cleanSingleLine(item.id, 80),
      slug: cleanSingleLine(item.slug, 100),
      name: cleanSingleLine(item.name, 100),
      category:
        item.category === 'PRIA' || item.category === 'WANITA' ? item.category : 'UNISEX',
      filterTags: Array.isArray(item.filterTags)
        ? item.filterTags
            .slice(0, 8)
            .map((t) => cleanSingleLine(t, 24) as LookStylistCatalogItem['filterTags'][number])
        : (['Semua'] as LookStylistCatalogItem['filterTags']),
      price: Math.max(0, Math.round(Number(item.price) || 0)),
      colorway: cleanSingleLine(item.colorway, 48),
      fabricSpec: cleanSingleLine(item.fabricSpec, 80),
      fitSilhouette: cleanSingleLine(item.fitSilhouette, 64),
      soldOut: Boolean(item.soldOut),
    }));

  const authCatalog =
    options?.skipRemoteAi && clientPool.length > 0 ? [] : await resolveAuthoritativeCatalog();
  const mergedMap = new Map<string, LookStylistCatalogItem>();
  if (authCatalog.length > 0) {
    const clientById = new Map(clientPool.map((c) => [c.id, c]));
    for (const dbItem of authCatalog) {
      const fallbackClient = clientById.get(dbItem.id);
      const dbTags =
        Array.isArray(dbItem.filterTags) && dbItem.filterTags.length > 0
          ? (dbItem.filterTags as LookStylistCatalogItem['filterTags'])
          : fallbackClient?.filterTags || (['Semua'] as LookStylistCatalogItem['filterTags']);
      mergedMap.set(dbItem.id, {
        id: dbItem.id,
        slug: dbItem.slug,
        name: dbItem.name,
        category:
          dbItem.category === 'PRIA' || dbItem.category === 'WANITA' ? dbItem.category : 'UNISEX',
        filterTags: dbTags,
        price: dbItem.price,
        colorway: dbItem.colorway,
        fabricSpec: dbItem.fabricSpec,
        fitSilhouette: dbItem.fitSilhouette,
        soldOut: dbItem.soldOut,
      });
    }
  } else {
    for (const c of clientPool) {
      mergedMap.set(c.id, c);
    }
    for (const dbItem of authCatalog) {
      const existing = mergedMap.get(dbItem.id);
      mergedMap.set(dbItem.id, {
        id: dbItem.id,
        slug: dbItem.slug,
        name: dbItem.name,
        category:
          dbItem.category === 'PRIA' || dbItem.category === 'WANITA' ? dbItem.category : 'UNISEX',
        filterTags:
          (dbItem.filterTags as LookStylistCatalogItem['filterTags']) ||
          existing?.filterTags ||
          (['Semua'] as LookStylistCatalogItem['filterTags']),
        price: dbItem.price,
        colorway: dbItem.colorway,
        fabricSpec: dbItem.fabricSpec,
        fitSilhouette: dbItem.fitSilhouette,
        soldOut: dbItem.soldOut,
      });
    }
  }

  const isRenderOnly = Boolean(payload.renderOnly);
  const skipImageGen = Boolean(payload.skipImageGeneration) && !isRenderOnly;

  const allItems = Array.from(mergedMap.values());
  const matchedTarget = allItems.find((item) => item.id === targetProductId);
  if (!matchedTarget) {
    return { status: 400, body: { error: 'Produk yang dilihat tidak ditemukan pada katalog.' } };
  }

  const allowedCategoryRoles = new Set([
    'headwear',
    'top',
    'bottom',
    'shoes',
    'bag',
    'watch',
    'jewelry',
    'skincare',
    'perfume',
    'tools',
    'accessory',
    'item',
  ]);
  const sanitizedWornInput: LookVisualReferenceItem[] = Array.isArray(payload.wornItems)
    ? payload.wornItems
        .slice(0, 6)
        .map((item) => {
          const pid = cleanSingleLine(item?.productId || '', 80);
          const authoritative = pid ? mergedMap.get(pid) : undefined;
          if (!authoritative) return null;
          const rawRole = cleanSingleLine(item?.categoryRole || 'item', 32).toLowerCase();
          return {
            productId: authoritative.id,
            name: authoritative.name,
            categoryRole: allowedCategoryRoles.has(rawRole) ? rawRole : 'item',
            colorway: authoritative.colorway,
            imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : undefined,
            isModestyFallback: Boolean(item.isModestyFallback),
          } as LookVisualReferenceItem;
        })
        .filter((x): x is LookVisualReferenceItem => Boolean(x))
    : [];

  if (
    isRenderOnly &&
    Array.isArray(payload.wornItems) &&
    payload.wornItems.length > 0 &&
    sanitizedWornInput.length === 0
  ) {
    return {
      status: 400,
      body: { error: 'Item produk pada render look tidak ditemukan pada katalog resmi.' },
    };
  }

  const targetItem: LookStylistCatalogItem = matchedTarget;

  const expectedSegment = gender === 'wanita' ? 'WANITA' : 'PRIA';
  const departmentPool = allItems.filter(
    (item) =>
      !item.soldOut &&
      item.id !== targetItem.id &&
      (item.category === expectedSegment || item.category === 'UNISEX')
  );

  const tbBbComputed = calculateStoreSizeFromTbBb(heightCm, weightKg);
  const actorKey = `look:user:${verifiedUserId}::${fallbackIpKey}`;
  const ipKey = `look:ip-cap::${fallbackIpKey}`;

  const now = Date.now();
  pruneQuotaStore(now);
  const memClient = evaluateQuotaWindow(serverQuotaStore.get(actorKey), now, AI_LOOK_MAX_DAILY);
  const memIp = evaluateQuotaWindow(
    serverQuotaStore.get(ipKey),
    now,
    AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER
  );

  if (memClient.exhausted || memIp.exhausted) {
    const resetAt = memClient.exhausted ? memClient.resetAt : memIp.resetAt;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_LOOK_MAX_DAILY} generate AI Look Stylist per 24 jam telah tercapai. Coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const fallbackIds = buildDeterministicLookSelection(targetItem, departmentPool);
  let chosenIds = fallbackIds;
  let stylistNote = `Paduan warna & siluet selaras untuk ${gender === 'wanita' ? 'Wanita' : 'Pria'} (${heightCm} cm / ${weightKg} kg) dengan rekomendasi Size ${tbBbComputed.size}.`;
  let usedModel = 'smart-curation-engine';

  const sanitizedExcluded = Array.isArray(payload.excludedCategories)
    ? payload.excludedCategories
        .slice(0, 10)
        .map((c) => cleanSingleLine(String(c || ''), 32).toLowerCase())
        .filter((c) => c in LOOK_EXCLUSION_RULES)
    : [];

  const apiKey = resolveGeminiApiKey(['CS_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  let generatedImageDataUrl: string | null = null;
  let imageSource: LookStylistResult['imageSource'] = hasTrustedMemberPhoto
    ? 'member_orchestra'
    : 'studio_fallback';
  let aiCallSucceeded = false;

  if (apiKey && (departmentPool.length > 0 || sanitizedWornInput.length > 0) && !options?.skipRemoteAi) {
    const [dbClientCheck, dbIpCheck] = await Promise.all([
      tryPersistentRateCheck(actorKey, AI_LOOK_MAX_DAILY, 24 * 60 * 60),
      tryPersistentRateCheck(ipKey, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
    ]);
    if ((dbClientCheck && !dbClientCheck.allowed) || (dbIpCheck && !dbIpCheck.allowed)) {
      const resetAt =
        dbClientCheck && !dbClientCheck.allowed ? dbClientCheck.resetAtMs : dbIpCheck!.resetAtMs;
      return {
        status: 429,
        body: {
          error: `Batas ${AI_LOOK_MAX_DAILY} generate AI Look Stylist per 24 jam telah tercapai. Coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
        },
      };
    }

    const ai = new GoogleGenAI({ apiKey });

    if (!isRenderOnly && departmentPool.length > 0) {
      const candidateLines = departmentPool
        .slice(0, 24)
        .map(
          (c) =>
            `- id: "${c.id}" | kategori: ${getPrimaryCategoryRole(c.filterTags)} | nama: "${c.name}" | warna: ${c.colorway} | harga: Rp ${c.price}`
        )
        .join('\n');

      const pairingInstruction = `Anda adalah Stylist Shop-the-Look OerbanStore.
Customer sedang melihat produk: "${targetItem.name}" (kategori ${getPrimaryCategoryRole(targetItem.filterTags)}, warna ${targetItem.colorway}, ${targetItem.fabricSpec}).
Profil belanja: Gender ${gender.toUpperCase()}, Tinggi ${heightCm} cm, Berat ${weightKg} kg (Rekomendasi Size ${tbBbComputed.size} - ${tbBbComputed.silhouette})${payload.orchestraTheme ? `, Tema Orkestra AI member: ${cleanSingleLine(payload.orchestraTheme, 80)}` : ''}.

Pilih TEPAT 3 ID produk pelengkap berbeda kategori dari DAFTAR PRODUK HALAMAN ${gender.toUpperCase()} yang paling serasi disandingkan dengan produk utama agar membentuk 1 look utuh (Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, atau Tools).

Balas HANYA JSON valid:
{
  "complementIds": ["id-1", "id-2", "id-3"],
  "stylistNote": "1 kalimat ringkas bahasa Indonesia mengapa kombinasi ini cocok untuk tinggi/berat dan warna produk tersebut (tanpa markdown * atau #)."
}

DAFTAR PRODUK HALAMAN ${gender.toUpperCase()}:
${candidateLines}`;

      const validPoolIds = new Set(departmentPool.map((c) => c.id));
      for (const model of FREE_TIER_MODELS) {
        try {
          const resAi = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: 'Susun 1 look lengkap yang selaras sekarang.' }] }],
            config: {
              systemInstruction: pairingInstruction,
              temperature: 0.35,
              maxOutputTokens: 320,
              responseMimeType: 'application/json',
            },
          });
          const raw = resAi.text?.trim() || '';
          const cleanedJson = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
          const parsed = JSON.parse(cleanedJson) as {
            complementIds?: unknown;
            stylistNote?: unknown;
          };
          if (Array.isArray(parsed.complementIds)) {
            const picked = Array.from(
              new Set(
                parsed.complementIds
                  .map((id) => String(id || '').trim())
                  .filter((id) => validPoolIds.has(id))
              )
            ).slice(0, 3);
            if (picked.length > 0) {
              chosenIds = [targetItem.id, ...picked];
              for (const fId of fallbackIds) {
                if (chosenIds.length >= 4) break;
                if (!chosenIds.includes(fId)) chosenIds.push(fId);
              }
            }
          }
          if (typeof parsed.stylistNote === 'string' && parsed.stylistNote.trim()) {
            stylistNote =
              cleanSingleLine(formatCleanChatReply(parsed.stylistNote), 200) || stylistNote;
          }
          usedModel = model;
          aiCallSucceeded = true;
          break;
        } catch {
          // fallback cleanly
        }
      }
    }

    if (!skipImageGen) {
      const effectiveWornItems: LookVisualReferenceItem[] =
        sanitizedWornInput.length > 0
          ? sanitizedWornInput
          : chosenIds
              .map((id) => mergedMap.get(id))
              .filter((x): x is LookStylistCatalogItem => Boolean(x))
              .map((item) => ({
                productId: item.id,
                name: item.name,
                categoryRole: getPrimaryCategoryRole(item.filterTags),
                colorway: item.colorway,
                isModestyFallback: false,
              }));

      const inlineImageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      let nextImageIndex = 1;

      if (hasTrustedMemberPhoto && parsedMemberPhoto && parsedMemberPhoto.ok) {
        inlineImageParts.push({
          inlineData: {
            mimeType: parsedMemberPhoto.mimeType,
            data: parsedMemberPhoto.base64Data,
          },
        });
        nextImageIndex++;
      }

      const promptWornItems = effectiveWornItems.map((item) => {
        const parsedRef = parseValidatedImageDataUrl(item.imageDataUrl);
        if (parsedRef && parsedRef.ok) {
          inlineImageParts.push({
            inlineData: {
              mimeType: parsedRef.mimeType,
              data: parsedRef.base64Data,
            },
          });
          const refIdx = nextImageIndex++;
          return {
            name: item.name,
            categoryRole: item.categoryRole,
            colorway: item.colorway,
            hasImageRef: true,
            imageRefIndex: refIdx,
            isModestyFallback: item.isModestyFallback,
          };
        }
        return {
          name: item.name,
          categoryRole: item.categoryRole,
          colorway: item.colorway,
          hasImageRef: false,
          isModestyFallback: item.isModestyFallback,
        };
      });

      const promptText = buildLookImagePromptText({
        gender,
        heightCm,
        weightKg,
        hasMemberPhoto: hasTrustedMemberPhoto,
        wornItems: promptWornItems,
        excludedCategories: sanitizedExcluded,
      });

      const imgParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: promptText },
        ...inlineImageParts,
      ];

      for (const imageModel of LOOK_IMAGE_MODELS) {
        try {
          const imgResp = await ai.models.generateContent({
            model: imageModel,
            contents: [{ role: 'user', parts: imgParts }],
            config: { responseModalities: ['IMAGE', 'TEXT'] },
          });
          const imgPart = imgResp.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData && p.inlineData.data
          );
          if (imgPart?.inlineData?.data && imgPart.inlineData.mimeType?.startsWith('image/')) {
            generatedImageDataUrl = `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`;
            imageSource = 'ai_generated';
            aiCallSucceeded = true;
            if (isRenderOnly) {
              usedModel = imageModel;
            }
            break;
          }
        } catch {
          // Try next image model or fall back gracefully
        }
      }
    }

    if (aiCallSucceeded) {
      await Promise.all([
        tryPersistentRateLimit(actorKey, AI_LOOK_MAX_DAILY, 24 * 60 * 60),
        tryPersistentRateLimit(ipKey, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
      ]);
      const nextC = consumeQuotaWindow(memClient, now, AI_LOOK_MAX_DAILY);
      serverQuotaStore.set(actorKey, { windowStart: nextC.windowStart, count: nextC.count });
      const nextI = consumeQuotaWindow(memIp, now, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER);
      serverQuotaStore.set(ipKey, { windowStart: nextI.windowStart, count: nextI.count });
    }
  }

  return {
    status: 200,
    body: {
      recommendedProductIds:
        isRenderOnly && sanitizedWornInput.length > 0
          ? sanitizedWornInput.filter((w) => !w.isModestyFallback).map((w) => w.productId)
          : chosenIds,
      recommendedSize: tbBbComputed.size,
      stylistNote,
      generatedImageDataUrl,
      imageSource,
      model: usedModel,
    },
  };
}
