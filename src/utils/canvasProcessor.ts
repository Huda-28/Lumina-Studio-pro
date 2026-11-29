import {
  analyzeImageStats,
  applyPixelEnhancement,
  EnhancementParams,
  ImageDiagnostics,
} from './imageEngine';

export type ExportImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/**
 * Loads an image URL into an offscreen canvas, inspects its pixel buffer,
 * and returns automated diagnostics + native dimensions.
 */
export async function inspectPhotoUrl(url: string): Promise<{
  diagnostics: ImageDiagnostics;
  nativeWidth: number;
  nativeHeight: number;
}> {
  const img = await loadImageElement(url);
  const nativeWidth = img.naturalWidth || 1600;
  const nativeHeight = img.naturalHeight || 1200;

  // Use a reasonable analysis canvas size for fast inspection
  const maxAnalysisDim = 640;
  const scale = Math.min(1, maxAnalysisDim / Math.max(nativeWidth, nativeHeight));
  const w = Math.max(16, Math.round(nativeWidth * scale));
  const h = Math.max(16, Math.round(nativeHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const diagnostics = analyzeImageStats(imgData.data, w, h);

  return {
    diagnostics,
    nativeWidth,
    nativeHeight,
  };
}

/**
 * Renders the enhanced high-resolution version of an image using progressive
 * multi-step bicubic interpolation + pixel-level spatial white balance, Retinex shadow/highlight recovery,
 * bilateral shadow denoising, and dual-scale luminance acutance.
 */
export async function processEnhancedPhotoUrl(
  url: string,
  params: EnhancementParams,
  format: ExportImageFormat = 'image/jpeg',
  quality = 0.94
): Promise<string> {
  const img = await loadImageElement(url);
  const baseW = img.naturalWidth || 1280;
  const baseH = img.naturalHeight || 960;

  const requestedScale = params.upscaleFactor === 4 ? 1.75 : params.upscaleFactor === 2 ? 1.4 : 1;
  const maxLongEdge = 2200;
  const rawW = Math.round(baseW * requestedScale);
  const rawH = Math.round(baseH * requestedScale);
  const capFactor = Math.min(1, maxLongEdge / Math.max(rawW, rawH));

  const targetW = Math.max(32, Math.round(rawW * capFactor));
  const targetH = Math.max(32, Math.round(rawH * capFactor));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Progressive 2-pass super-resolution scaling when upscaling significantly (> 1.35x)
  if (targetW > baseW * 1.35 && targetH > baseH * 1.35) {
    const midW = Math.round((baseW + targetW) * 0.5);
    const midH = Math.round((baseH + targetH) * 0.5);
    const midCanvas = document.createElement('canvas');
    midCanvas.width = midW;
    midCanvas.height = midH;
    const midCtx = midCanvas.getContext('2d');
    if (midCtx) {
      midCtx.imageSmoothingEnabled = true;
      midCtx.imageSmoothingQuality = 'high';
      midCtx.drawImage(img, 0, 0, midW, midH);
      ctx.drawImage(midCanvas, 0, 0, targetW, targetH);
    } else {
      ctx.drawImage(img, 0, 0, targetW, targetH);
    }
  } else {
    ctx.drawImage(img, 0, 0, targetW, targetH);
  }

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const enhancedPixels = applyPixelEnhancement(imageData.data, targetW, targetH, params);
  const outImageData = new ImageData(new Uint8ClampedArray(enhancedPixels), targetW, targetH);
  ctx.putImageData(outImageData, 0, 0);

  return format === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL(format, quality);
}
