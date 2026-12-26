import { supabase } from '../lib/supabase';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_DIMENSION = 1200;
const PRODUCT_IMAGES_BUCKET = 'product-images';
const PAYMENT_PROOFS_BUCKET = 'payment-proofs';

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser gagal mengonversi gambar ke WebP.'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality
    );
  });
}

export async function compressAndConvertToWebp(file: File): Promise<{
  webpFile: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, WebP, dll.).');
  }

  if (file.size > MAX_IMAGE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    throw new Error(`Ukuran file ${sizeMb} MB melebihi batas maksimal 5 MB.`);
  }

  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawSource: CanvasImageSource;
  let closeBitmap: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;
    drawSource = bitmap;
    closeBitmap = () => bitmap.close();
  } else {
    const img = await loadImageElement(file);
    sourceWidth = img.naturalWidth;
    sourceHeight = img.naturalHeight;
    drawSource = img;
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D tidak tersedia di browser ini.');
    }
    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

    const qualities = [0.82, 0.72, 0.62, 0.5];
    let finalBlob: Blob | null = null;

    for (const q of qualities) {
      const candidate = await canvasToWebpBlob(canvas, q);
      finalBlob = candidate;
      if (candidate.size <= MAX_IMAGE_BYTES) {
        break;
      }
    }

    if (!finalBlob || finalBlob.size > MAX_IMAGE_BYTES) {
      throw new Error('Hasil kompresi WebP masih melebihi 5 MB. Gunakan gambar dengan resolusi lebih kecil.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-');
    const webpFile = new File([finalBlob], `${baseName || 'product'}.webp`, {
      type: 'image/webp',
    });

    return {
      webpFile,
      originalBytes: file.size,
      compressedBytes: finalBlob.size,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    closeBitmap?.();
  }
}

async function uploadCompressedWebpToBucket(
  file: File,
  bucket: string,
  filePath: string,
  upsert: boolean = true
): Promise<{
  publicUrl: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  if (!supabase) {
    throw new Error('Supabase belum terkonfigurasi.');
  }

  const { webpFile, originalBytes, compressedBytes } = await compressAndConvertToWebp(file);

  const { error } = await supabase.storage.from(bucket).upload(filePath, webpFile, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert,
  });

  if (error) {
    if (error.message.toLowerCase().includes('bucket') || error.message.toLowerCase().includes('not found')) {
      throw new Error(
        `Penyimpanan "${bucket}" belum siap. Pastikan bucket "${bucket}" sudah dibuat di Supabase Storage.`
      );
    }
    throw new Error(`Gagal mengunggah foto: ${error.message}`);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);

  return {
    publicUrl: data.publicUrl,
    originalBytes,
    compressedBytes,
  };
}

export async function uploadProductWebpImage(
  file: File,
  productKey: string
): Promise<{
  publicUrl: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  const safeKey = productKey.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'item';
  const filePath = `products/${safeKey}-${Date.now()}.webp`;
  return uploadCompressedWebpToBucket(file, PRODUCT_IMAGES_BUCKET, filePath);
}

export async function uploadPaymentProofWebpImage(
  file: File,
  userId: string,
  orderNumber: string
): Promise<{
  publicUrl: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  const safeOrder = orderNumber.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'order';
  const filePath = `${userId}/${safeOrder}-${Date.now()}.webp`;
  return uploadCompressedWebpToBucket(file, PAYMENT_PROOFS_BUCKET, filePath, false);
}
