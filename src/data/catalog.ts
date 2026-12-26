import { Product } from '../types';
import heroLookbookImg from '../assets/images/hero_lookbook_streetwear_1795796291745.webp';
import lookModelWanitaImg from '../assets/images/look_model_wanita.webp';
import boxyTeeImg from '../assets/images/product_boxy_tee_charcoal_1795796292462.webp';
import utilityJacketImg from '../assets/images/product_utility_jacket_stone_1795796292982.webp';
import cargoPantsImg from '../assets/images/product_cargo_pants_olive_1795796294006.webp';
import acidHoodieImg from '../assets/images/product_acid_hoodie_sand_1795796293523.webp';
import workshirtObsidianImg from '../assets/images/product_workshirt_obsidian_1795796294376.webp';
import capObsidianImg from '../assets/images/product_cap_obsidian.webp';
import bucketHatSandImg from '../assets/images/product_bucket_hat_sand.webp';
import poplinShirtChalkImg from '../assets/images/product_poplin_shirt_chalk.webp';
import pleatedTrousersEspressoImg from '../assets/images/product_pleated_trousers_espresso.webp';
import sneakersBoneImg from '../assets/images/product_sneakers_bone.webp';
import courtSneakersWhiteImg from '../assets/images/product_court_sneakers_white.webp';
import slingBagMatteImg from '../assets/images/product_sling_bag_matte.webp';
import fieldWatchSteelImg from '../assets/images/product_field_watch_steel.webp';
import pebbleBagDoveImg from '../assets/images/product_pebble_bag_dove.webp';
import necklaceGoldImg from '../assets/images/product_necklace_gold.webp';
import nightSerumImg from '../assets/images/product_night_serum.webp';
import sunscreenGelImg from '../assets/images/product_sunscreen_gel.webp';
import facewashSalisesImg from '../assets/images/product_facewash_salises.webp';
import guashaRoseQuartzImg from '../assets/images/product_guasha_rose_quartz.webp';
import cordlessTrimmerImg from '../assets/images/product_cordless_trimmer.webp';
import garmentSteamerImg from '../assets/images/product_garment_steamer.webp';
import marbleBrushToolsImg from '../assets/images/product_marble_brush_tools.webp';
import parfumObsidianCedarImg from '../assets/images/product_parfum_obsidian_cedar.jpg';

export const HERO_LOOKBOOK_IMAGE = heroLookbookImg;
export const LOOK_MODEL_WANITA_IMAGE = lookModelWanitaImg;
export const LOOK_MODEL_PRIA_IMAGE = heroLookbookImg;

const STD_TOPS_MEASUREMENTS = {
  S: { size: 'S' as const, chest: 52, length: 68, shoulder: 50, sleeve: 22 },
  M: { size: 'M' as const, chest: 55, length: 71, shoulder: 53, sleeve: 23 },
  L: { size: 'L' as const, chest: 58, length: 74, shoulder: 56, sleeve: 24 },
  XL: { size: 'XL' as const, chest: 62, length: 77, shoulder: 59, sleeve: 25 },
};

const STD_ONE_SIZE_SPECS = {
  S: { size: 'S' as const, chest: 24, length: 28, shoulder: 12, sleeve: 8 },
  M: { size: 'M' as const, chest: 26, length: 30, shoulder: 14, sleeve: 9 },
  L: { size: 'L' as const, chest: 28, length: 32, shoulder: 15, sleeve: 10 },
  XL: { size: 'XL' as const, chest: 30, length: 34, shoulder: 16, sleeve: 11 },
};

export const CATALOG_PRODUCTS: Product[] = [
  // === BAJU (EXISTING BEST SELLERS + WOMEN POPLIN SHIRT) ===
  {
    id: 'boxy-tee-charcoal',
    slug: 'heavyweight-boxy-tee-charcoal',
    name: 'Heavyweight Boxy Tee - Charcoal',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Baju', 'Tees'],
    price: 189000,
    rating: 4.9,
    soldCount: 178,
    image: boxyTeeImg,
    imageAlt: 'Flatlay studio kaos boxy heavyweight warna charcoal dengan kerah tebal dan potongan presisi',
    fabricSpec: '100% Heavy Combed Cotton 24s',
    fitSilhouette: 'Boxy Oversized',
    colorway: 'Washed Charcoal',
    colorOptions: ['Washed Charcoal', 'Obsidian Black', 'Chalk White'],
    description:
      'Kaos boxy berstruktur dengan bahan katun tebal yang jatuh tegas tanpa menerawang. Dilengkapi kerah rib 3cm anti-melar dan jahitan rantai bahu berstandar ekspor.',
    measurements: STD_TOPS_MEASUREMENTS,
  },
  {
    id: 'utility-jacket-stone',
    slug: 'cropped-utility-jacket-stone-grey',
    name: 'Cropped Utility Jacket - Stone Grey',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Baju', 'Outerwear'],
    price: 349000,
    rating: 5.0,
    soldCount: 242,
    image: utilityJacketImg,
    imageAlt: 'Jaket utilitas potongan crop warna abu batu dengan resleting hitam matte dan saku kargo simetris',
    fabricSpec: 'Water-Repellent Cotton Twill',
    fitSilhouette: 'Cropped Boxy',
    colorway: 'Stone Grey',
    colorOptions: ['Stone Grey', 'Oat Sand', 'Obsidian Black'],
    description:
      'Jaket utilitas berpotongan cropped di pinggang dengan dua saku dada bervolume, resleting YKK two-way matte black, dan lapisan dalam breathable untuk komuter perkotaan.',
    measurements: {
      S: { size: 'S', chest: 54, length: 58, shoulder: 48, sleeve: 59 },
      M: { size: 'M', chest: 57, length: 61, shoulder: 50, sleeve: 61 },
      L: { size: 'L', chest: 60, length: 64, shoulder: 53, sleeve: 63 },
      XL: { size: 'XL', chest: 63, length: 66, shoulder: 55, sleeve: 64 },
    },
  },
  {
    id: 'poplin-shirt-chalk',
    slug: 'oversized-poplin-crisp-shirt-chalk-white',
    name: 'Oversized Poplin Crisp Shirt - Chalk White',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Baju', 'Outerwear'],
    price: 239000,
    rating: 4.9,
    soldCount: 156,
    image: poplinShirtChalkImg,
    imageAlt: 'Kemeja poplin katun oversized wanita warna chalk white dengan manset tegas',
    fabricSpec: '100% Combed Cotton Poplin 145 GSM',
    fitSilhouette: 'Relaxed Clean Drape',
    colorway: 'Chalk White',
    colorOptions: ['Chalk White', 'Soft Butter', 'Sky Blue'],
    description:
      'Kemeja katun poplin bertekstur halus dan sejuk untuk gaya kerja hybrid maupun kasual akhir pekan. Potongan bahu drop-shoulder memberi siluet rapi tanpa mudah kusut.',
    measurements: {
      S: { size: 'S', chest: 54, length: 69, shoulder: 47, sleeve: 56 },
      M: { size: 'M', chest: 57, length: 71, shoulder: 49, sleeve: 58 },
      L: { size: 'L', chest: 60, length: 73, shoulder: 51, sleeve: 60 },
      XL: { size: 'XL', chest: 63, length: 75, shoulder: 53, sleeve: 61 },
    },
  },
  {
    id: 'ripstop-workshirt-obsidian',
    slug: 'boxy-ripstop-workshirt-obsidian',
    name: 'Boxy Ripstop Workshirt - Obsidian',
    shortTag: 'Ripstop',
    tagVariant: 'volt',
    category: 'UNISEX',
    filterTags: ['Semua', 'Pria', 'Wanita', 'Baju', 'Tees', 'Outerwear'],
    price: 249000,
    rating: 4.9,
    soldCount: 112,
    image: workshirtObsidianImg,
    imageAlt: 'Kemeja kerja boxy lengan pendek bahan ripstop hitam obsidian dengan saku dada utilitas',
    fabricSpec: 'Micro-Grid Cotton Ripstop',
    fitSilhouette: 'Boxy Camp Collar',
    colorway: 'Obsidian Black',
    colorOptions: ['Obsidian Black', 'Olive Drab'],
    description:
      'Kemeja kerja lengan pendek dari tenunan micro-grid ripstop yang ringan namun tahan sobek. Kancing snap matte tersembunyi dan dua saku utilitas simetris.',
    measurements: {
      S: { size: 'S', chest: 53, length: 67, shoulder: 49, sleeve: 23 },
      M: { size: 'M', chest: 56, length: 70, shoulder: 52, sleeve: 24 },
      L: { size: 'L', chest: 59, length: 73, shoulder: 55, sleeve: 25 },
      XL: { size: 'XL', chest: 62, length: 75, shoulder: 58, sleeve: 26 },
    },
  },
  {
    id: 'acid-hoodie-sand',
    slug: 'acid-wash-hoodie-vintage-sand',
    name: 'Acid-Wash Hoodie - Vintage Sand',
    shortTag: 'HABIS',
    tagVariant: 'danger',
    category: 'UNISEX',
    filterTags: ['Semua', 'Pria', 'Wanita', 'Baju', 'Outerwear'],
    price: 319000,
    rating: null,
    soldCount: 210,
    batchLabel: 'Batch 03',
    soldOut: true,
    image: acidHoodieImg,
    imageAlt: 'Hoodie oversized acid wash warna pasir antik dengan detail raw hem',
    fabricSpec: 'Heavyweight Fleece Terry',
    fitSilhouette: 'Drop-Shoulder Oversized',
    colorway: 'Vintage Sand',
    description:
      'Hoodie fleece tebal dengan proses enzyme acid-wash eksklusif dan detail raw hem pada bagian pinggang serta manset.',
    measurements: {
      S: { size: 'S', chest: 56, length: 67, shoulder: 54, sleeve: 58 },
      M: { size: 'M', chest: 59, length: 70, shoulder: 57, sleeve: 60 },
      L: { size: 'L', chest: 62, length: 73, shoulder: 60, sleeve: 62 },
      XL: { size: 'XL', chest: 65, length: 76, shoulder: 63, sleeve: 64 },
    },
  },

  // === HEAD (TOPI PRIA & WANITA) ===
  {
    id: 'urban-twill-cap-obsidian',
    slug: 'urban-6-panel-washed-cap-obsidian',
    name: 'Urban 6-Panel Washed Cap - Obsidian',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Aksesori'],
    price: 139000,
    rating: 4.9,
    soldCount: 134,
    image: capObsidianImg,
    imageAlt: 'Topi baseball 6-panel katun twill hitam obsidian dengan pengait belakang adjustable',
    fabricSpec: 'Washed Cotton Twill 320 GSM',
    fitSilhouette: 'Unstructured Low-Crown (56–61 cm)',
    colorway: 'Obsidian Black',
    colorOptions: ['Obsidian Black', 'Washed Charcoal', 'Olive'],
    description:
      'Topi 6-panel terinspirasi rilisan headwear urban lokal dengan bahan twill washed yang lembut di kepala, lubang ventilasi bordir, serta strap gesper metal adjustable.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'clean-bucket-hat-sand',
    slug: 'clean-structured-bucket-hat-oat-sand',
    name: 'Clean Structured Bucket Hat - Oat Sand',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Aksesori'],
    price: 149000,
    rating: 4.9,
    soldCount: 118,
    image: bucketHatSandImg,
    imageAlt: 'Bucket hat katun terstruktur warna oat sand berpinggiran jahitan melingkar rapi',
    fabricSpec: 'Heavy Organic Canvas Cotton',
    fitSilhouette: 'All-Round Brim Fit (55–59 cm)',
    colorway: 'Oat Sand',
    colorOptions: ['Oat Sand', 'Stone Beige', 'Espresso'],
    description:
      'Bucket hat berstruktur kokoh dengan jahitan pinggiran presisi untuk perlindungan sinar matahari harian sekaligus menyempurnakan siluet kasual wanita.',
    measurements: STD_ONE_SIZE_SPECS,
  },

  // === CELANA (PRIA & WANITA) ===
  {
    id: 'cargo-pants-olive',
    slug: 'relaxed-cargo-pants-olive-drab',
    name: 'Relaxed Cargo Pants - Olive Drab',
    shortTag: 'Best Seller',
    tagVariant: 'secondary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Celana', 'Bottoms'],
    price: 279000,
    rating: 4.8,
    soldCount: 148,
    image: cargoPantsImg,
    imageAlt: 'Celana kargo relaxed fit warna olive drab dengan lipatan lutut ergonomis dan belt webbing',
    fabricSpec: 'Heavy Ripstop Cotton',
    fitSilhouette: 'Relaxed Wide Straight',
    colorway: 'Olive Drab',
    colorOptions: ['Olive Drab', 'Obsidian Black', 'Khaki'],
    description:
      'Celana kargo siluet lurus lebar dengan lipatan artikulasi pada lutut untuk mobilitas penuh. Dilengkapi sabuk webbing terintegrasi dan saku samping gusseted.',
    measurements: {
      S: { size: 'S', chest: 38, length: 98, shoulder: 30, sleeve: 22 },
      M: { size: 'M', chest: 40, length: 100, shoulder: 31, sleeve: 23 },
      L: { size: 'L', chest: 43, length: 102, shoulder: 33, sleeve: 24 },
      XL: { size: 'XL', chest: 46, length: 104, shoulder: 35, sleeve: 25 },
    },
  },
  {
    id: 'pleated-trousers-espresso',
    slug: 'high-waist-wide-pleated-trousers-espresso',
    name: 'High-Waist Wide Pleated Trousers - Espresso',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Celana', 'Bottoms'],
    price: 269000,
    rating: 5.0,
    soldCount: 164,
    image: pleatedTrousersEspressoImg,
    imageAlt: 'Celana kulot high-waist lipit dua depan warna cokelat espresso yang jatuh elegan',
    fabricSpec: 'Anti-Wrinkle Poly-Rayon Twill',
    fitSilhouette: 'High-Waist Wide Leg',
    colorway: 'Espresso Brown',
    colorOptions: ['Espresso Brown', 'Ivory', 'Charcoal'],
    description:
      'Celana panjang high-waist wanita beraksen double-pleat depan yang memberi efek jenjang dan jatuh halus di kaki. Nyaman dipakai seharian dari kantor hingga agenda santai.',
    measurements: {
      S: { size: 'S', chest: 34, length: 99, shoulder: 31, sleeve: 25 },
      M: { size: 'M', chest: 36, length: 101, shoulder: 33, sleeve: 26 },
      L: { size: 'L', chest: 39, length: 103, shoulder: 35, sleeve: 27 },
      XL: { size: 'XL', chest: 42, length: 104, shoulder: 37, sleeve: 28 },
    },
  },

  // === SEPATU (PRIA & WANITA) ===
  {
    id: 'vulcanized-low-sneakers-bone',
    slug: 'vulcanized-canvas-low-sneakers-bone-gum',
    name: 'Vulcanized Canvas Low Sneakers - Bone Gum',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Sepatu'],
    price: 329000,
    rating: 4.9,
    soldCount: 185,
    image: sneakersBoneImg,
    imageAlt: 'Sneakers kanvas vulkanisir pria warna bone white dengan toe cap suede abu lembut',
    fabricSpec: '12oz Heavy Canvas + Suede Toe Cap',
    fitSilhouette: 'Classic Low Vulcanized (EU 40–44)',
    colorway: 'Bone White',
    colorOptions: ['Bone White', 'Black Gum'],
    description:
      'Terinspirasi kualitas sneakers vulkanisir lokal Bandung: upper kanvas 12oz yang kokoh, bantalan insole empuk anti-pegel, serta outsole karet berdaya cengkeram tinggi.',
    measurements: {
      S: { size: 'S', chest: 10, length: 26, shoulder: 9, sleeve: 40 },
      M: { size: 'M', chest: 10, length: 27, shoulder: 9, sleeve: 41 },
      L: { size: 'L', chest: 11, length: 28, shoulder: 10, sleeve: 42 },
      XL: { size: 'XL', chest: 11, length: 29, shoulder: 10, sleeve: 43 },
    },
  },
  {
    id: 'minimal-court-sneakers-white',
    slug: 'minimalist-court-leather-sneakers-pure-white',
    name: 'Minimalist Court Leather Sneakers - Pure White',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Sepatu'],
    price: 369000,
    rating: 4.9,
    soldCount: 152,
    image: courtSneakersWhiteImg,
    imageAlt: 'Sneakers kulit minimalis wanita warna putih bersih dengan siluet low-top ramping',
    fabricSpec: 'Smooth Microfiber Vegan Leather',
    fitSilhouette: 'Slim Court Low-Top (EU 36–40)',
    colorway: 'Pure White',
    colorOptions: ['Pure White', 'Chalk Cream'],
    description:
      'Sneakers minimalis bernapas dengan permukaan kulit halus mudah dibersihkan dan bantalan tumit ergonomis. Mudah dipadukan dengan celana lebar maupun rok kasual.',
    measurements: {
      S: { size: 'S', chest: 9, length: 23, shoulder: 8, sleeve: 37 },
      M: { size: 'M', chest: 9, length: 24, shoulder: 8, sleeve: 38 },
      L: { size: 'L', chest: 10, length: 25, shoulder: 9, sleeve: 39 },
      XL: { size: 'XL', chest: 10, length: 26, shoulder: 9, sleeve: 40 },
    },
  },

  // === ASESORIS (PRIA & WANITA) ===
  {
    id: 'ripstop-sling-bag-matte',
    slug: 'urban-ripstop-crossbody-sling-bag-matte',
    name: 'Urban Ripstop Crossbody Sling Bag - Matte',
    shortTag: 'Best Seller',
    tagVariant: 'secondary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Aksesori'],
    price: 199000,
    rating: 4.9,
    soldCount: 129,
    image: slingBagMatteImg,
    imageAlt: 'Tas selempang crossbody pria bahan ripstop tahan air warna hitam matte',
    fabricSpec: 'Water-Resistant Nylon Ripstop',
    fitSilhouette: 'Compact Everyday 3.5L',
    colorway: 'Matte Black',
    colorOptions: ['Matte Black', 'Olive Drab'],
    description:
      'Tas selempang utilitarian dengan kompartemen cepat untuk ponsel, dompet, kunci, serta tablet mini. Tali webbing adjustable dengan buckle quick-release.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'field-watch-steel',
    slug: 'minimalist-field-watch-40mm-brushed-steel',
    name: 'Minimalist Field Watch 40mm - Steel',
    shortTag: 'Limited',
    tagVariant: 'primary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Aksesori'],
    price: 429000,
    rating: 5.0,
    soldCount: 91,
    image: fieldWatchSteelImg,
    imageAlt: 'Jam tangan analog minimalis 40mm rantai stainless steel dengan dial hitam matte',
    fabricSpec: '316L Stainless Steel + Mineral Glass',
    fitSilhouette: '40mm Case · 5 ATM Water Resistant',
    colorway: 'Brushed Steel',
    colorOptions: ['Brushed Steel', 'Matte Gunmetal'],
    description:
      'Jam tangan harian berdesain dial bersih dengan indeks jarum bercahaya lembut dan rantai stainless steel tahan karat untuk acara kasual maupun formal.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'pebble-leather-bag-dove',
    slug: 'minimalist-pebble-leather-bag-dove-grey',
    name: 'Minimalist Pebble Leather Bag - Dove Grey',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Aksesori'],
    price: 289000,
    rating: 4.9,
    soldCount: 147,
    image: pebbleBagDoveImg,
    imageAlt: 'Tas bahu dan selempang wanita berbahan kulit pebble warna abu dove dengan gesper emas halus',
    fabricSpec: 'Soft Pebble Vegan Leather',
    fitSilhouette: 'Structured Satchel Mini',
    colorway: 'Dove Grey',
    colorOptions: ['Dove Grey', 'Warm Taupe', 'Noir Black'],
    description:
      'Tas tangan sekaligus selempang wanita dengan kompartemen rapi dan aksen gesper minimalis. Muat ponsel, dompet lipat, sunscreen, dan perhiasan kecil tanpa terasa berat.',
    measurements: STD_ONE_SIZE_SPECS,
  },

  // === PERHIASAN (KHUSUS HALAMAN WANITA) ===
  {
    id: 'titanium-snake-necklace-gold',
    slug: 'dainty-titanium-snake-chain-necklace-gold',
    name: 'Dainty Titanium Snake Necklace - 18K Gold',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Aksesori'],
    price: 159000,
    rating: 5.0,
    soldCount: 196,
    image: necklaceGoldImg,
    imageAlt: 'Kalung rantai pipih herringbone titanium wanita lapis emas 18K di atas batu travertine',
    fabricSpec: '316L Titanium Steel · 18K Gold Plated',
    fitSilhouette: '42 cm + 5 cm Extender · Anti-Karat',
    colorway: '18K Warm Gold',
    colorOptions: ['18K Warm Gold', 'Polished Silver'],
    description:
      'Kalung rantai pipih herringbone berbahan titanium steel tahan air, anti-karat, dan hypoallergenic aman untuk kulit sensitif. Cocok dipakai tunggal maupun layering harian.',
    measurements: STD_ONE_SIZE_SPECS,
  },

  // === SKINCARE (WANITA, PRIA, UNISEX) ===
  {
    id: 'barrier-night-serum-30ml',
    slug: 'concentrated-barrier-repair-night-serum-30ml',
    name: 'Concentrated Barrier Repair Serum 30ml',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Skincare'],
    price: 169000,
    rating: 4.9,
    soldCount: 204,
    image: nightSerumImg,
    imageAlt: 'Botol pipet kaca serum perawatan skin barrier malam hari di atas latar studio minimalis',
    fabricSpec: 'Ceramide NP + Hyaluronic + Bifida',
    fitSilhouette: '30 ml · All Skin Types',
    colorway: 'Amber Dropper 30ml',
    colorOptions: ['30 ml Single'],
    description:
      'Serum konsentrat yang menenangkan kemerahan, mengunci kelembapan sepanjang malam, dan menjaga elastisitas skin barrier tanpa rasa lengket di iklim tropis.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'daily-sunscreen-spf35',
    slug: 'daily-defense-mineral-sunscreen-spf35',
    name: 'Daily Defense Mineral Sunscreen SPF 35',
    shortTag: 'Best Seller',
    tagVariant: 'volt',
    category: 'UNISEX',
    filterTags: ['Semua', 'Wanita', 'Pria', 'Skincare'],
    price: 89000,
    rating: 4.9,
    soldCount: 228,
    image: sunscreenGelImg,
    imageAlt: 'Botol pompa airless sunscreen harian SPF 35 PA++++ ringan bebas whitecast',
    fabricSpec: 'Water-Based SPF 35 PA++++ · Non-Comedogenic',
    fitSilhouette: '50 ml Airless Pump · No Whitecast',
    colorway: 'Matte White 50ml',
    colorOptions: ['50 ml Pump'],
    description:
      'Tabir surya bertekstur ringan berbasis air dengan botol pompa higienis. Cepat meresap, tidak berminyak, serta aman dipakai pria maupun wanita di bawah riasan atau aktivitas luar ruang.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'salises-oil-control-facewash',
    slug: 'oil-control-foamy-facial-wash-300ml',
    name: 'Oil-Control Foamy Facial Wash 300ml',
    shortTag: 'Best Seller',
    tagVariant: 'secondary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Skincare'],
    price: 119000,
    rating: 4.8,
    soldCount: 141,
    image: facewashSalisesImg,
    imageAlt: 'Botol pompa pembersih wajah bebas sabun dengan salicylic acid untuk kulit berminyak pria',
    fabricSpec: 'Salicylic Acid 1.5% + Zinc PCA',
    fitSilhouette: '300 ml Soap-Free Gentle Gel',
    colorway: 'Bottle 300ml',
    colorOptions: ['300 ml Pump'],
    description:
      'Pembersih wajah bebas sabun dengan pH seimbang yang mengangkat minyak berlebih, debu komuter, dan membantu meredakan komedo tanpa membuat kulit terasa kering ketarik.',
    measurements: STD_ONE_SIZE_SPECS,
  },

  // === PARFUM (UNISEX) ===
  {
    id: 'obsidian-cedar-edp-100ml',
    slug: 'obsidian-cedar-eau-de-parfum-100ml',
    name: 'Obsidian Cedar Eau de Parfum 100ml',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'UNISEX',
    filterTags: ['Semua', 'Pria', 'Wanita', 'Parfum'],
    price: 279000,
    rating: 4.9,
    soldCount: 168,
    image: parfumObsidianCedarImg,
    imageAlt: 'Botol kaca smoked obsidian parfum Obsidian Cedar Eau de Parfum 100ml dengan tutup hitam matte di atas batu travertine',
    fabricSpec: 'Bergamot · Atlas Cedarwood · White Musk',
    fitSilhouette: '100 ml Eau de Parfum · Tahan 8–10 Jam',
    colorway: 'Smoked Obsidian 100ml',
    colorOptions: ['100 ml Full Bottle'],
    description:
      'Parfum harian berkarakter woody-clean yang dibuka dengan kesegaran bergamot lembut lalu mengendap menjadi aroma cedarwood hangat dan white musk yang bersih. Ringan dipakai di iklim tropis untuk pria maupun wanita.',
    measurements: STD_ONE_SIZE_SPECS,
  },

  // === TOOLS (WANITA, PRIA, UNISEX) ===
  {
    id: 'rose-quartz-guasha-set',
    slug: 'natural-rose-quartz-gua-sha-facial-roller-set',
    name: 'Rose Quartz Gua Sha & Roller Marble Set',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Tools'],
    price: 149000,
    rating: 5.0,
    soldCount: 162,
    image: guashaRoseQuartzImg,
    imageAlt: 'Set batu pijat wajah gua sha dan facial roller rose quartz alami di atas marmer',
    fabricSpec: '100% Natural Rose Quartz Stone',
    fitSilhouette: 'Ergonomic Contoured Edge',
    colorway: 'Rose Quartz Pink',
    colorOptions: ['Rose Quartz Pink'],
    description:
      'Perangkat pijat wajah batu alam untuk merilekskan otot rahang, membantu penyerapan serum lebih optimal, serta mengurangi tampilan wajah sembab di pagi hari.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'vanity-brush-grooming-tools',
    slug: 'marble-soft-touch-makeup-grooming-brush-kit',
    name: 'Marble Soft-Touch Vanity Brush Kit (10 Pcs)',
    shortTag: 'Favorit',
    tagVariant: 'volt',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Tools'],
    price: 179000,
    rating: 4.9,
    soldCount: 94,
    image: marbleBrushToolsImg,
    imageAlt: 'Set 10 kuas rias dan perawatan wajah gagang motif marmer lembut bulu sintetis',
    fabricSpec: 'Ultra-Soft Vegan Bristles + Marble Handle',
    fitSilhouette: 'Full Face 10-Piece Kit',
    colorway: 'White Marble Gold',
    colorOptions: ['White Marble Gold'],
    description:
      'Set lengkap 10 alat kuas berbulu sintetis padat nan lembut dengan gagang seimbang. Ideal untuk pengaplikasian bedak, kontur, hingga perawatan mask wajah harian.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'precision-cordless-trimmer',
    slug: 'precision-cordless-hair-beard-trimmer-matte',
    name: 'Precision Cordless Hair & Beard Trimmer',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Tools'],
    price: 259000,
    rating: 4.9,
    soldCount: 151,
    image: cordlessTrimmerImg,
    imageAlt: 'Alat cukur rambut dan jenggot elektrik cordless warna hitam matte dengan sisir pengatur panjang',
    fabricSpec: 'Self-Sharpening Titanium Blades · USB-C',
    fitSilhouette: '0.5–10 mm Adjustable Dial · 90 Min',
    colorway: 'Matte Obsidian',
    colorOptions: ['Matte Obsidian'],
    description:
      'Alat cukur elektrik tanpa kabel berbilah baja presisi dengan roda pengatur panjang 20 langkah. Praktis untuk merapikan jambang, kumis, dan garis rambut sendiri di rumah.',
    measurements: STD_ONE_SIZE_SPECS,
  },
  {
    id: 'compact-garment-steamer',
    slug: 'compact-handheld-garment-fabric-steamer',
    name: 'Compact Handheld Garment Fabric Steamer',
    shortTag: 'Esensial',
    tagVariant: 'secondary',
    category: 'UNISEX',
    filterTags: ['Semua', 'Wanita', 'Pria', 'Tools'],
    price: 289000,
    rating: 4.8,
    soldCount: 108,
    image: garmentSteamerImg,
    imageAlt: 'Setrika uap pakaian genggam ringkas siap pakai dalam 30 detik untuk kemeja dan kaos',
    fabricSpec: '1200W Fast Steam · Tangki 280ml',
    fitSilhouette: 'Compact Handheld · Siap 30 Detik',
    colorway: 'Crimson Matte',
    colorOptions: ['Crimson Matte'],
    description:
      'Setrika uap genggam praktis untuk merapikan kaos boxy, kemeja poplin, dan celana lipit tanpa merusak serat kain katun atau rayon sebelum berangkat beraktivitas.',
    measurements: STD_ONE_SIZE_SPECS,
  },
];

export const BEST_SELLER_SORTED_PRODUCTS: Product[] = [...CATALOG_PRODUCTS].sort((a, b) => {
  const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
  const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
  if (aBest !== bBest) return bBest - aBest;
  const aSold = a.soldOut ? 1 : 0;
  const bSold = b.soldOut ? 1 : 0;
  if (aSold !== bSold) return aSold - bSold;
  return b.soldCount - a.soldCount;
});

export const SIZE_SPOTLIGHT_CHART = {
  S: { chest: 52, length: 68, sleeve: 22, shoulder: 50, fitLabel: 'Boxy Tailored' },
  M: { chest: 55, length: 71, sleeve: 23, shoulder: 53, fitLabel: 'Boxy Standard' },
  L: { chest: 58, length: 74, sleeve: 24, shoulder: 56, fitLabel: 'Boxy Oversized' },
  XL: { chest: 62, length: 77, sleeve: 25, shoulder: 59, fitLabel: 'Loose Street Fit' },
} as const;

export { calculateRecommendedSize, formatIDR } from '../utils/formatters';
