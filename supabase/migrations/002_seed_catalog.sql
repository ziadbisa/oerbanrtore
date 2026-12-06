-- ============================================================================
-- OerbanStore — Seed Catalog, Per-Size Stock & Promo Codes
-- ============================================================================

INSERT INTO public.products (
  id, slug, name, short_tag, tag_variant, category, filter_tags,
  price, rating, sold_count, batch_label, image_url, image_alt,
  fabric_spec, fit_silhouette, description, colorway, is_active
) VALUES
(
  'boxy-tee-charcoal',
  'heavyweight-boxy-tee-charcoal',
  'Heavyweight Boxy Tee - Charcoal',
  '24s Heavy',
  'volt',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Tees'],
  189000,
  4.9,
  78,
  NULL,
  'local:boxy-tee-charcoal',
  'Flatlay studio kaos boxy heavyweight warna charcoal dengan kerah tebal dan potongan presisi',
  '100% Heavy Combed Cotton 24s',
  'Boxy Oversized',
  'Kaos boxy berstruktur dengan bahan katun tebal yang jatuh tegas tanpa menerawang. Dilengkapi kerah rib 3cm anti-melar dan jahitan rantai bahu berstandar ekspor.',
  'Washed Charcoal',
  true
),
(
  'utility-jacket-stone',
  'cropped-utility-jacket-stone-grey',
  'Cropped Utility Jacket - Stone Grey',
  'Best Seller',
  'primary',
  'WANITA',
  ARRAY['Semua', 'Wanita', 'Outerwear'],
  349000,
  5.0,
  142,
  NULL,
  'local:utility-jacket-stone',
  'Jaket utilitas potongan crop warna abu batu dengan resleting hitam matte dan saku kargo simetris',
  'Water-Repellent Cotton Twill',
  'Cropped Boxy',
  'Jaket utilitas berpotongan cropped di pinggang dengan dua saku dada bervolume, resleting YKK two-way matte black, dan lapisan dalam breathable untuk komuter perkotaan.',
  'Stone Grey',
  true
),
(
  'cargo-pants-olive',
  'relaxed-cargo-pants-olive-drab',
  'Relaxed Cargo Pants - Olive Drab',
  'Limited',
  'secondary',
  'PRIA',
  ARRAY['Semua', 'Pria', 'Bottoms'],
  279000,
  4.8,
  64,
  NULL,
  'local:cargo-pants-olive',
  'Celana kargo relaxed fit warna olive drab dengan lipatan lutut ergonomis dan belt webbing',
  'Heavy Ripstop Cotton',
  'Relaxed Wide Straight',
  'Celana kargo siluet lurus lebar dengan lipatan artikulasi pada lutut untuk mobilitas penuh. Dilengkapi sabuk webbing terintegrasi dan saku samping gusseted.',
  'Olive Drab',
  true
),
(
  'acid-hoodie-sand',
  'acid-wash-hoodie-vintage-sand',
  'Acid-Wash Hoodie - Vintage Sand',
  'HABIS',
  'danger',
  'UNISEX',
  ARRAY['Semua', 'Pria', 'Wanita', 'Outerwear'],
  319000,
  NULL,
  210,
  'Batch 03',
  'local:acid-hoodie-sand',
  'Hoodie oversized acid wash warna pasir antik dengan detail raw hem',
  'Heavyweight Fleece Terry',
  'Drop-Shoulder Oversized',
  'Hoodie fleece tebal dengan proses enzyme acid-wash eksklusif dan detail raw hem pada bagian pinggang serta manset.',
  'Vintage Sand',
  true
),
(
  'ripstop-workshirt-obsidian',
  'boxy-ripstop-workshirt-obsidian',
  'Boxy Ripstop Workshirt - Obsidian',
  'Ripstop',
  'volt',
  'UNISEX',
  ARRAY['Semua', 'Pria', 'Wanita', 'Tees', 'Outerwear'],
  249000,
  4.9,
  41,
  NULL,
  'local:ripstop-workshirt-obsidian',
  'Kemeja kerja boxy lengan pendek bahan ripstop hitam obsidian dengan saku dada utilitas',
  'Micro-Grid Cotton Ripstop',
  'Boxy Camp Collar',
  'Kemeja kerja lengan pendek dari tenunan micro-grid ripstop yang ringan namun tahan sobek. Kancing snap matte tersembunyi dan dua saku utilitas simetris.',
  'Obsidian Black',
  true
)
ON CONFLICT (id) DO NOTHING;

-- Variants: stock + 1:1 measurements per size
INSERT INTO public.product_variants (product_id, size, stock, chest, length, shoulder, sleeve) VALUES
  -- Boxy Tee Charcoal
  ('boxy-tee-charcoal', 'S', 14, 52, 68, 50, 22),
  ('boxy-tee-charcoal', 'M', 20, 55, 71, 53, 23),
  ('boxy-tee-charcoal', 'L', 18, 58, 74, 56, 24),
  ('boxy-tee-charcoal', 'XL', 10, 62, 77, 59, 25),
  -- Utility Jacket Stone
  ('utility-jacket-stone', 'S', 10, 54, 58, 48, 59),
  ('utility-jacket-stone', 'M', 15, 57, 61, 50, 61),
  ('utility-jacket-stone', 'L', 12, 60, 64, 53, 63),
  ('utility-jacket-stone', 'XL', 6, 63, 66, 55, 64),
  -- Cargo Pants Olive
  ('cargo-pants-olive', 'S', 8, 38, 98, 30, 22),
  ('cargo-pants-olive', 'M', 12, 40, 100, 31, 23),
  ('cargo-pants-olive', 'L', 11, 43, 102, 33, 24),
  ('cargo-pants-olive', 'XL', 5, 46, 104, 35, 25),
  -- Acid Hoodie Sand (Sold Out)
  ('acid-hoodie-sand', 'S', 0, 56, 67, 54, 58),
  ('acid-hoodie-sand', 'M', 0, 59, 70, 57, 60),
  ('acid-hoodie-sand', 'L', 0, 62, 73, 60, 62),
  ('acid-hoodie-sand', 'XL', 0, 65, 76, 63, 64),
  -- Ripstop Workshirt Obsidian
  ('ripstop-workshirt-obsidian', 'S', 9, 53, 67, 49, 23),
  ('ripstop-workshirt-obsidian', 'M', 16, 56, 70, 52, 24),
  ('ripstop-workshirt-obsidian', 'L', 14, 59, 73, 55, 25),
  ('ripstop-workshirt-obsidian', 'XL', 7, 62, 75, 58, 26)
ON CONFLICT (product_id, size) DO NOTHING;

-- Promo Codes
INSERT INTO public.promo_codes (code, discount_percent, min_subtotal, is_active) VALUES
  ('OERBAN10', 10, 0, true),
  ('URBAN10', 10, 0, true)
ON CONFLICT (code) DO NOTHING;
