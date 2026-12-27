-- ============================================================================
-- OerbanStore — Multi-Category Sample Catalog Seed (Pria, Wanita, Unisex)
-- Categories: Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, Tools
-- ============================================================================

-- Ensure color_options exists even if running against a fresh schema snapshot
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS color_options text[] NOT NULL DEFAULT ARRAY[]::text[];

-- 1. Update filter_tags & color_options on the original 5 core products
UPDATE public.products
SET filter_tags = ARRAY['Semua', 'Pria', 'Baju', 'Tees'],
    short_tag = 'Best Seller',
    sold_count = GREATEST(sold_count, 178),
    color_options = CASE
      WHEN COALESCE(array_length(color_options, 1), 0) <= 1
        THEN ARRAY['Washed Charcoal', 'Obsidian Black', 'Chalk White']
      ELSE color_options
    END
WHERE id = 'boxy-tee-charcoal';

UPDATE public.products
SET filter_tags = ARRAY['Semua', 'Wanita', 'Baju', 'Outerwear'],
    short_tag = 'Best Seller',
    sold_count = GREATEST(sold_count, 242),
    color_options = CASE
      WHEN COALESCE(array_length(color_options, 1), 0) <= 1
        THEN ARRAY['Stone Grey', 'Oat Sand', 'Obsidian Black']
      ELSE color_options
    END
WHERE id = 'utility-jacket-stone';

UPDATE public.products
SET filter_tags = ARRAY['Semua', 'Pria', 'Celana', 'Bottoms'],
    short_tag = 'Best Seller',
    sold_count = GREATEST(sold_count, 148),
    color_options = CASE
      WHEN COALESCE(array_length(color_options, 1), 0) <= 1
        THEN ARRAY['Olive Drab', 'Obsidian Black', 'Khaki']
      ELSE color_options
    END
WHERE id = 'cargo-pants-olive';

UPDATE public.products
SET filter_tags = ARRAY['Semua', 'Pria', 'Wanita', 'Baju', 'Outerwear'],
    color_options = CASE
      WHEN COALESCE(array_length(color_options, 1), 0) = 0
        THEN ARRAY['Vintage Sand']
      ELSE color_options
    END
WHERE id = 'acid-hoodie-sand';

UPDATE public.products
SET filter_tags = ARRAY['Semua', 'Pria', 'Wanita', 'Baju', 'Tees', 'Outerwear'],
    sold_count = GREATEST(sold_count, 112),
    color_options = CASE
      WHEN COALESCE(array_length(color_options, 1), 0) <= 1
        THEN ARRAY['Obsidian Black', 'Olive Drab']
      ELSE color_options
    END
WHERE id = 'ripstop-workshirt-obsidian';

-- 2. Insert curated sample products across all multi-category departments
INSERT INTO public.products (
  id, slug, name, short_tag, tag_variant, category, filter_tags,
  price, rating, sold_count, batch_label, image_url, image_alt,
  fabric_spec, fit_silhouette, description, colorway, color_options, is_active
) VALUES
(
  'poplin-shirt-chalk',
  'oversized-poplin-crisp-shirt-chalk-white',
  'Oversized Poplin Crisp Shirt - Chalk White',
  'Best Seller',
  'volt',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Baju', 'Outerwear'],
  239000,
  4.9,
  156,
  NULL,
  'local:poplin-shirt-chalk',
  'Kemeja poplin katun oversized wanita warna chalk white dengan manset tegas',
  '100% Combed Cotton Poplin 145 GSM',
  'Relaxed Clean Drape',
  'Kemeja katun poplin bertekstur halus dan sejuk untuk gaya kerja hybrid maupun kasual akhir pekan. Potongan bahu drop-shoulder memberi siluet rapi tanpa mudah kusut.',
  'Chalk White',
  ARRAY['Chalk White', 'Soft Butter', 'Sky Blue'],
  true
),
(
  'urban-twill-cap-obsidian',
  'urban-6-panel-washed-cap-obsidian',
  'Urban 6-Panel Washed Cap - Obsidian',
  'Best Seller',
  'primary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Aksesori'],
  139000,
  4.9,
  134,
  NULL,
  'local:urban-twill-cap-obsidian',
  'Topi baseball 6-panel katun twill hitam obsidian dengan pengait belakang adjustable',
  'Washed Cotton Twill 320 GSM',
  'Unstructured Low-Crown (56–61 cm)',
  'Topi 6-panel berbahan washed cotton twill lembut dan ringan dengan strap gesper metal adjustable.',
  'Obsidian Black',
  ARRAY['Obsidian Black', 'Washed Charcoal', 'Olive'],
  true
),
(
  'clean-bucket-hat-sand',
  'clean-structured-bucket-hat-oat-sand',
  'Clean Structured Bucket Hat - Oat Sand',
  'Best Seller',
  'volt',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Aksesori'],
  149000,
  4.9,
  118,
  NULL,
  'local:clean-bucket-hat-sand',
  'Bucket hat katun terstruktur warna oat sand berpinggiran jahitan melingkar rapi',
  'Heavy Organic Canvas Cotton',
  'All-Round Brim Fit (55–59 cm)',
  'Bucket hat berstruktur kokoh dengan jahitan pinggiran presisi untuk perlindungan matahari harian.',
  'Oat Sand',
  ARRAY['Oat Sand', 'Stone Beige', 'Espresso'],
  true
),
(
  'pleated-trousers-espresso',
  'high-waist-wide-pleated-trousers-espresso',
  'High-Waist Wide Pleated Trousers - Espresso',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Celana', 'Bottoms'],
  269000,
  5.0,
  164,
  NULL,
  'local:pleated-trousers-espresso',
  'Celana kulot high-waist lipit dua depan warna cokelat espresso yang jatuh elegan',
  'Anti-Wrinkle Poly-Rayon Twill',
  'High-Waist Wide Leg',
  'Celana panjang high-waist wanita beraksen double-pleat depan yang memberi efek jenjang dan jatuh halus di kaki.',
  'Espresso Brown',
  ARRAY['Espresso Brown', 'Ivory', 'Charcoal'],
  true
),
(
  'vulcanized-low-sneakers-bone',
  'vulcanized-canvas-low-sneakers-bone-gum',
  'Vulcanized Canvas Low Sneakers - Bone Gum',
  'Best Seller',
  'volt',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Sepatu'],
  329000,
  4.9,
  185,
  NULL,
  'local:vulcanized-low-sneakers-bone',
  'Sneakers kanvas vulkanisir pria warna bone white dengan toe cap suede abu lembut',
  '12oz Heavy Canvas + Suede Toe Cap',
  'Classic Low Vulcanized (EU 40–44)',
  'Sneakers kanvas 12oz dengan insole empuk dan outsole karet vulkanisir berdaya cengkeram tinggi.',
  'Bone White',
  ARRAY['Bone White', 'Black Gum'],
  true
),
(
  'minimal-court-sneakers-white',
  'minimalist-court-leather-sneakers-pure-white',
  'Minimalist Court Leather Sneakers - Pure White',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Sepatu'],
  369000,
  4.9,
  152,
  NULL,
  'local:minimal-court-sneakers-white',
  'Sneakers kulit minimalis wanita warna putih bersih dengan siluet low-top ramping',
  'Smooth Microfiber Vegan Leather',
  'Slim Court Low-Top (EU 36–40)',
  'Sneakers minimalis bernapas dengan permukaan kulit halus mudah dibersihkan.',
  'Pure White',
  ARRAY['Pure White', 'Chalk Cream'],
  true
),
(
  'ripstop-sling-bag-matte',
  'urban-ripstop-crossbody-sling-bag-matte',
  'Urban Ripstop Crossbody Sling Bag - Matte',
  'Best Seller',
  'secondary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Aksesori'],
  199000,
  4.9,
  129,
  NULL,
  'local:ripstop-sling-bag-matte',
  'Tas selempang crossbody pria bahan ripstop tahan air warna hitam matte',
  'Water-Resistant Nylon Ripstop',
  'Compact Everyday 3.5L',
  'Tas selempang utilitarian dengan kompartemen cepat untuk aktivitas harian.',
  'Matte Black',
  ARRAY['Matte Black', 'Olive Drab'],
  true
),
(
  'field-watch-steel',
  'minimalist-field-watch-40mm-brushed-steel',
  'Minimalist Field Watch 40mm - Steel',
  'Limited',
  'primary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Aksesori'],
  429000,
  5.0,
  91,
  NULL,
  'local:field-watch-steel',
  'Jam tangan analog minimalis 40mm rantai stainless steel dengan dial hitam matte',
  '316L Stainless Steel + Mineral Glass',
  '40mm Case · 5 ATM Water Resistant',
  'Jam tangan harian berdesain dial bersih dengan rantai stainless steel tahan karat.',
  'Brushed Steel',
  ARRAY['Brushed Steel', 'Matte Gunmetal'],
  true
),
(
  'pebble-leather-bag-dove',
  'minimalist-pebble-leather-bag-dove-grey',
  'Minimalist Pebble Leather Bag - Dove Grey',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Aksesori'],
  289000,
  4.9,
  147,
  NULL,
  'local:pebble-leather-bag-dove',
  'Tas bahu dan selempang wanita berbahan kulit pebble warna abu dove',
  'Soft Pebble Vegan Leather',
  'Structured Satchel Mini',
  'Tas tangan sekaligus selempang wanita dengan kompartemen rapi dan aksen gesper minimalis.',
  'Dove Grey',
  ARRAY['Dove Grey', 'Warm Taupe', 'Noir Black'],
  true
),
(
  'titanium-snake-necklace-gold',
  'dainty-titanium-snake-chain-necklace-gold',
  'Dainty Titanium Snake Necklace - 18K Gold',
  'Best Seller',
  'volt',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Aksesori'],
  159000,
  5.0,
  196,
  NULL,
  'local:titanium-snake-necklace-gold',
  'Kalung rantai pipih herringbone titanium wanita lapis emas 18K di atas batu travertine',
  '316L Titanium Steel · 18K Gold Plated',
  '42 cm + 5 cm Extender · Anti-Karat',
  'Kalung rantai herringbone titanium tahan air, anti-karat, dan hypoallergenic untuk kulit sensitif.',
  '18K Warm Gold',
  ARRAY['18K Warm Gold', 'Polished Silver'],
  true
),
(
  'barrier-night-serum-30ml',
  'concentrated-barrier-repair-night-serum-30ml',
  'Concentrated Barrier Repair Serum 30ml',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Skincare'],
  169000,
  4.9,
  204,
  NULL,
  'local:barrier-night-serum-30ml',
  'Botol pipet kaca serum perawatan skin barrier malam hari',
  'Ceramide NP + Hyaluronic + Bifida',
  '30 ml · All Skin Types',
  'Serum konsentrat yang menenangkan kemerahan dan menjaga elastisitas skin barrier sepanjang malam.',
  'Amber Dropper 30ml',
  ARRAY['30 ml Single'],
  true
),
(
  'daily-sunscreen-spf35',
  'daily-defense-mineral-sunscreen-spf35',
  'Daily Defense Mineral Sunscreen SPF 35',
  'Best Seller',
  'volt',
  'UNISEX',
  ARRAY['Semua', 'Wanita', 'Pria', 'Skincare'],
  89000,
  4.9,
  228,
  NULL,
  'local:daily-sunscreen-spf35',
  'Botol pompa airless sunscreen harian SPF 35 PA++++ ringan bebas whitecast',
  'Water-Based SPF 35 PA++++ · Non-Comedogenic',
  '50 ml Airless Pump · No Whitecast',
  'Tabir surya ringan berbasis air tanpa whitecast yang cepat meresap.',
  'Matte White 50ml',
  ARRAY['50 ml Pump'],
  true
),
(
  'salises-oil-control-facewash',
  'oil-control-foamy-facial-wash-300ml',
  'Oil-Control Foamy Facial Wash 300ml',
  'Best Seller',
  'secondary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Skincare'],
  119000,
  4.8,
  141,
  NULL,
  'local:salises-oil-control-facewash',
  'Botol pompa pembersih wajah bebas sabun dengan salicylic acid untuk kulit berminyak pria',
  'Salicylic Acid 1.5% + Zinc PCA',
  '300 ml Soap-Free Gentle Gel',
  'Pembersih wajah bebas sabun dengan pH seimbang yang mengangkat minyak berlebih tanpa membuat kering.',
  'Bottle 300ml',
  ARRAY['300 ml Pump'],
  true
),
(
  'obsidian-cedar-edp-100ml',
  'obsidian-cedar-eau-de-parfum-100ml',
  'Obsidian Cedar Eau de Parfum 100ml',
  'Best Seller',
  'primary',
  'UNISEX',
  ARRAY['Semua', 'Pria', 'Wanita', 'Parfum'],
  279000,
  4.9,
  168,
  NULL,
  'local:obsidian-cedar-edp-100ml',
  'Botol kaca smoked obsidian parfum Obsidian Cedar Eau de Parfum 100ml dengan tutup hitam matte di atas batu travertine',
  'Bergamot · Atlas Cedarwood · White Musk',
  '100 ml Eau de Parfum · Tahan 8–10 Jam',
  'Parfum harian berkarakter woody-clean yang dibuka dengan kesegaran bergamot lembut lalu mengendap menjadi aroma cedarwood hangat dan white musk yang bersih. Ringan dipakai di iklim tropis untuk pria maupun wanita.',
  'Smoked Obsidian 100ml',
  ARRAY['100 ml Full Bottle'],
  true
),
(
  'rose-quartz-guasha-set',
  'natural-rose-quartz-gua-sha-facial-roller-set',
  'Rose Quartz Gua Sha & Roller Marble Set',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Tools'],
  149000,
  5.0,
  162,
  NULL,
  'local:rose-quartz-guasha-set',
  'Set batu pijat wajah gua sha dan facial roller rose quartz alami di atas marmer',
  '100% Natural Rose Quartz Stone',
  'Ergonomic Contoured Edge',
  'Perangkat pijat wajah batu alam untuk merilekskan otot rahang dan memaksimalkan penyerapan skincare.',
  'Rose Quartz Pink',
  ARRAY['Rose Quartz Pink'],
  true
),
(
  'vanity-brush-grooming-tools',
  'marble-soft-touch-makeup-grooming-brush-kit',
  'Marble Soft-Touch Vanity Brush Kit (10 Pcs)',
  'Favorit',
  'volt',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Tools'],
  179000,
  4.9,
  94,
  NULL,
  'local:vanity-brush-grooming-tools',
  'Set 10 kuas rias dan perawatan wajah gagang motif marmer lembut',
  'Ultra-Soft Vegan Bristles + Marble Handle',
  'Full Face 10-Piece Kit',
  'Set lengkap 10 alat kuas berbulu sintetis padat nan lembut dengan gagang seimbang.',
  'White Marble Gold',
  ARRAY['White Marble Gold'],
  true
),
(
  'precision-cordless-trimmer',
  'precision-cordless-hair-beard-trimmer-matte',
  'Precision Cordless Hair & Beard Trimmer',
  'Best Seller',
  'primary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Tools'],
  259000,
  4.9,
  151,
  NULL,
  'local:precision-cordless-trimmer',
  'Alat cukur rambut dan jenggot elektrik cordless warna hitam matte',
  'Self-Sharpening Titanium Blades · USB-C',
  '0.5–10 mm Adjustable Dial · 90 Min',
  'Alat cukur elektrik tanpa kabel berbilah baja presisi dengan roda pengatur panjang 20 langkah.',
  'Matte Obsidian',
  ARRAY['Matte Obsidian'],
  true
),
(
  'compact-garment-steamer',
  'compact-handheld-garment-fabric-steamer',
  'Compact Handheld Garment Fabric Steamer',
  'Esensial',
  'secondary',
  'UNISEX',
  ARRAY['Semua', 'Wanita', 'Pria', 'Tools'],
  289000,
  4.8,
  108,
  NULL,
  'local:compact-garment-steamer',
  'Setrika uap pakaian genggam ringkas siap pakai dalam 30 detik',
  '1200W Fast Steam · Tangki 280ml',
  'Compact Handheld · Siap 30 Detik',
  'Setrika uap genggam praktis untuk merapikan pakaian tanpa merusak serat kain.',
  'Crimson Matte',
  ARRAY['Crimson Matte'],
  true
)
ON CONFLICT (id) DO NOTHING;

-- 3. Insert accurate 1:1 size variants for sized apparel & footwear products
-- (For footwear, sleeve encodes the EU shoe size so PDP & Cart display EU 40–43 / EU 37–40 accurately)
INSERT INTO public.product_variants (product_id, size, stock, chest, length, shoulder, sleeve)
VALUES
  -- Oversized Poplin Crisp Shirt (Baju Wanita)
  ('poplin-shirt-chalk', 'S'::public.garment_size, 15, 54, 69, 47, 56),
  ('poplin-shirt-chalk', 'M'::public.garment_size, 15, 57, 71, 49, 58),
  ('poplin-shirt-chalk', 'L'::public.garment_size, 15, 60, 73, 51, 60),
  ('poplin-shirt-chalk', 'XL'::public.garment_size, 15, 63, 75, 53, 61),

  -- High-Waist Wide Pleated Trousers (Celana Wanita)
  ('pleated-trousers-espresso', 'S'::public.garment_size, 15, 34, 99, 31, 25),
  ('pleated-trousers-espresso', 'M'::public.garment_size, 15, 36, 101, 33, 26),
  ('pleated-trousers-espresso', 'L'::public.garment_size, 15, 39, 103, 35, 27),
  ('pleated-trousers-espresso', 'XL'::public.garment_size, 15, 42, 104, 37, 28),

  -- Vulcanized Canvas Low Sneakers (Sepatu Pria · EU 40–43, Insole 26–29 cm)
  ('vulcanized-low-sneakers-bone', 'S'::public.garment_size, 15, 10, 26, 9, 40),
  ('vulcanized-low-sneakers-bone', 'M'::public.garment_size, 15, 10, 27, 9, 41),
  ('vulcanized-low-sneakers-bone', 'L'::public.garment_size, 15, 11, 28, 10, 42),
  ('vulcanized-low-sneakers-bone', 'XL'::public.garment_size, 15, 11, 29, 10, 43),

  -- Minimalist Court Leather Sneakers (Sepatu Wanita · EU 37–40, Insole 23–26 cm)
  ('minimal-court-sneakers-white', 'S'::public.garment_size, 15, 9, 23, 8, 37),
  ('minimal-court-sneakers-white', 'M'::public.garment_size, 15, 9, 24, 8, 38),
  ('minimal-court-sneakers-white', 'L'::public.garment_size, 15, 10, 25, 9, 39),
  ('minimal-court-sneakers-white', 'XL'::public.garment_size, 15, 10, 26, 9, 40)
ON CONFLICT (product_id, size) DO NOTHING;

-- 4. Insert One-Size variants for Aksesori, Skincare, Parfum, and Tools
INSERT INTO public.product_variants (product_id, size, stock, chest, length, shoulder, sleeve)
SELECT p.id, s.size, 15, s.chest, s.length, s.shoulder, s.sleeve
FROM public.products p
CROSS JOIN (
  VALUES
    ('S'::public.garment_size, 24, 28, 12, 8),
    ('M'::public.garment_size, 26, 30, 14, 9),
    ('L'::public.garment_size, 28, 32, 15, 10),
    ('XL'::public.garment_size, 30, 34, 16, 11)
) AS s(size, chest, length, shoulder, sleeve)
WHERE p.id IN (
  'urban-twill-cap-obsidian',
  'clean-bucket-hat-sand',
  'ripstop-sling-bag-matte',
  'field-watch-steel',
  'pebble-leather-bag-dove',
  'titanium-snake-necklace-gold',
  'barrier-night-serum-30ml',
  'daily-sunscreen-spf35',
  'salises-oil-control-facewash',
  'obsidian-cedar-edp-100ml',
  'rose-quartz-guasha-set',
  'vanity-brush-grooming-tools',
  'precision-cordless-trimmer',
  'compact-garment-steamer'
)
ON CONFLICT (product_id, size) DO NOTHING;
