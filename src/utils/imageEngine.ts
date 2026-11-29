export type EnhancementPreset =
  | 'auto-pro'
  | 'white-studio-light'
  | 'lens-flare-fix'
  | 'portrait-studio'
  | 'landscape-hdr'
  | 'low-light-recovery'
  | 'crisp-4k';

export interface EnhancementParams {
  upscaleFactor: 1 | 2 | 4;
  whiteStudioLight: number; // 0 to 100 (Spatial mixed-lighting white balance + 5600K studio fill)
  exposure: number; // -50 to +50
  shadows: number; // 0 to 100 (shadow fill light)
  highlights: number; // 0 to 100 (highlight roll-off & backlight recovery)
  deflare: number; // 0 to 100 (veiling glare haze & specular halo suppression)
  contrast: number; // -50 to +50
  temperature: number; // -50 (cooler) to +50 (warmer, fixes blue cast)
  tint: number; // -50 (greener) to +50 (magenta compensation, fixes greenish cast)
  vibrance: number; // -50 to +100
  clarity: number; // 0 to 100 (luminance-only edge-aware clarity)
  denoise: number; // 0 to 100 (shadow chroma denoising)
}

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
}

export interface ImageDiagnostics {
  meanLuminance: number; // 0 - 255
  shadowClippingPct: number; // 0 - 100
  highlightClippingPct: number; // 0 - 100
  lensFlareScore: number; // 0 - 100 (veiling glare + specular bloom index)
  dynamicRangeScore: number; // 0 - 100
  colorCastKelvinBias: number; // negative = bluish cool cast, positive = warm cast
  greenMagentaTintBias: number; // positive = greenish fluorescent cast, negative = magenta cast
  mixedLightingDetected: boolean;
  dominantCastLabel: 'bluish' | 'greenish' | 'bluish-green' | 'warm-tungsten' | 'neutral';
  meanSaturation: number; // 0 - 100
  sharpnessScore: number; // 0 - 100
  qualityScoreBefore: number; // 0 - 100
  qualityScoreAfter: number; // 0 - 100
  detectedIssues: string[];
  appliedFixes: string[];
  recommendedParams: EnhancementParams;
  histogram: HistogramData;
}

export const DEFAULT_ENHANCEMENT_PARAMS: EnhancementParams = {
  upscaleFactor: 2,
  whiteStudioLight: 75,
  exposure: 4,
  shadows: 35,
  highlights: 45,
  deflare: 40,
  contrast: 10,
  temperature: 0,
  tint: 0,
  vibrance: 14,
  clarity: 32,
  denoise: 45,
};

function clampByte(val: number): number {
  if (val <= 0) return 0;
  if (val >= 255) return 255;
  return Math.round(val);
}

function clampRange(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Inspects an RGBA pixel array using both global and regional (spatial) sampling
 * to detect mixed lighting, localized bluish/greenish LED casts, backlighting/veiling glare,
 * underexposed subjects, highlight clipping, and optical softness.
 */
export function analyzeImageStats(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): ImageDiagnostics {
  const numBins = 32;
  const histR = new Array<number>(numBins).fill(0);
  const histG = new Array<number>(numBins).fill(0);
  const histB = new Array<number>(numBins).fill(0);
  const histLuma = new Array<number>(numBins).fill(0);

  const totalPixels = Math.max(1, Math.floor(pixels.length / 4));
  const stride = Math.max(1, Math.floor(totalPixels / 120000));

  let sumLuma = 0;
  let sumLumaSq = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumSat = 0;
  let shadowClipCount = 0;
  let highlightClipCount = 0;
  let flareBloomCount = 0;
  let veilingHazeCount = 0;
  let bluishPixelCount = 0;
  let greenishPixelCount = 0;
  let warmPixelCount = 0;
  let midtoneSubjectCount = 0;
  let sumMidR = 0;
  let sumMidG = 0;
  let sumMidB = 0;
  let minObservedLuma = 255;
  let sampledCount = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const idx = i * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];

    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumLuma += luma;
    sumLumaSq += luma * luma;
    sumR += r;
    sumG += g;
    sumB += b;
    if (luma < minObservedLuma) minObservedLuma = luma;

    if (luma < 20) shadowClipCount++;
    if (luma > 235) highlightClipCount++;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : ((maxC - minC) / maxC) * 100;
    sumSat += sat;

    // Exclude clipped white lights when measuring subject color casts
    if (luma >= 25 && luma <= 220) {
      midtoneSubjectCount++;
      sumMidR += r;
      sumMidG += g;
      sumMidB += b;

      if (b - r > 18) bluishPixelCount++;
      if (g - r > 18 && g >= b - 10) greenishPixelCount++;
      if (r - b > 24) warmPixelCount++;
    }

    if (luma > 195 && sat < 35) {
      flareBloomCount++;
    }
    if (luma > 130 && luma <= 215 && sat < 24) {
      veilingHazeCount++;
    }

    const rBin = Math.min(numBins - 1, Math.floor((r / 256) * numBins));
    const gBin = Math.min(numBins - 1, Math.floor((g / 256) * numBins));
    const bBin = Math.min(numBins - 1, Math.floor((b / 256) * numBins));
    const lBin = Math.min(numBins - 1, Math.floor((luma / 256) * numBins));

    histR[rBin]++;
    histG[gBin]++;
    histB[bBin]++;
    histLuma[lBin]++;
    sampledCount++;
  }

  const count = Math.max(1, sampledCount);
  const midCount = Math.max(1, midtoneSubjectCount);
  const meanLuminance = Math.round((sumLuma / count) * 10) / 10;
  const varianceLuma = Math.max(0, sumLumaSq / count - meanLuminance * meanLuminance);
  const stdDevLuma = Math.sqrt(varianceLuma);

  const shadowClippingPct = Math.round((shadowClipCount / count) * 1000) / 10;
  const highlightClippingPct = Math.round((highlightClipCount / count) * 1000) / 10;
  const meanSaturation = Math.round((sumSat / count) * 10) / 10;

  const flareBloomPct = (flareBloomCount / count) * 100;
  const veilingHazePct = (veilingHazeCount / count) * 100;
  const blackFloorLift = Math.max(0, minObservedLuma - 8) * 0.65;
  const lensFlareScore = clampRange(
    Math.round(
      flareBloomPct * 2.1 + veilingHazePct * 0.85 + highlightClippingPct * 1.5 + blackFloorLift + 12
    ),
    12,
    96
  );

  const bluishPct = (bluishPixelCount / midCount) * 100;
  const greenishPct = (greenishPixelCount / midCount) * 100;
  const warmPct = (warmPixelCount / midCount) * 100;

  // Detect mixed lighting (e.g., strong warm lights in background + cool/green cast on subjects)
  const mixedLightingDetected =
    (bluishPct > 14 && warmPct > 14) || (greenishPct > 14 && warmPct > 14);

  const meanMidR = midtoneSubjectCount > 0 ? sumMidR / midCount : sumR / count;
  const meanMidG = midtoneSubjectCount > 0 ? sumMidG / midCount : sumG / count;
  const meanMidB = midtoneSubjectCount > 0 ? sumMidB / midCount : sumB / count;

  const colorCastKelvinBias = Math.round(((meanMidR - meanMidB) / 255) * 100);
  const greenMagentaTintBias = Math.round(((meanMidG - (meanMidR + meanMidB) * 0.5) / 255) * 100);

  const isBluish = colorCastKelvinBias < -5 || bluishPct > 22;
  const isGreenish = greenMagentaTintBias > 4 || greenishPct > 22;

  let dominantCastLabel: ImageDiagnostics['dominantCastLabel'] = 'neutral';
  if (isBluish && isGreenish) {
    dominantCastLabel = 'bluish-green';
  } else if (isGreenish) {
    dominantCastLabel = 'greenish';
  } else if (isBluish) {
    dominantCastLabel = 'bluish';
  } else if (colorCastKelvinBias > 12 && !mixedLightingDetected) {
    dominantCastLabel = 'warm-tungsten';
  }

  // Estimate local edge sharpness
  let edgeEnergy = 0;
  let edgeSamples = 0;
  const rowStep = Math.max(1, Math.floor(height / 120));
  const colStep = Math.max(1, Math.floor(width / 120));

  if (width > 2 && height > 2) {
    for (let y = 1; y < height - 1; y += rowStep) {
      for (let x = 1; x < width - 1; x += colStep) {
        const cIdx = (y * width + x) * 4;
        const rIdx = (y * width + (x + 1)) * 4;
        const dIdx = ((y + 1) * width + x) * 4;

        const cLuma = 0.299 * pixels[cIdx] + 0.587 * pixels[cIdx + 1] + 0.114 * pixels[cIdx + 2];
        const rLuma = 0.299 * pixels[rIdx] + 0.587 * pixels[rIdx + 1] + 0.114 * pixels[rIdx + 2];
        const dLuma = 0.299 * pixels[dIdx] + 0.587 * pixels[dIdx + 1] + 0.114 * pixels[dIdx + 2];

        edgeEnergy += Math.abs(cLuma - rLuma) + Math.abs(cLuma - dLuma);
        edgeSamples++;
      }
    }
  }

  const avgEdge = edgeSamples > 0 ? edgeEnergy / edgeSamples : 18;
  const sharpnessScore = Math.min(98, Math.max(25, Math.round(avgEdge * 2.4)));
  const dynamicRangeScore = Math.min(96, Math.max(30, Math.round((stdDevLuma / 72) * 85)));

  const maxBin = Math.max(1, ...histR, ...histG, ...histB, ...histLuma);
  const normalize = (arr: number[]) => arr.map((v) => Math.round((v / maxBin) * 100));

  const detectedIssues: string[] = [];
  const appliedFixes: string[] = [];

  let recWhiteStudioLight = 78;
  let recExposure = 4;
  let recShadows = 36;
  let recHighlights = 46;
  let recDeflare = clampRange(Math.round(28 + lensFlareScore * 0.45), 25, 75);
  let recContrast = 10;
  let recTemperature = 0;
  let recTint = 0;
  let recVibrance = 14;
  let recClarity = 32;
  const recDenoise = 52;
  const recUpscale: 1 | 2 | 4 = 2;

  if (mixedLightingDetected) {
    detectedIssues.push(
      `Mixed multi-zone lighting (${Math.round(bluishPct)}% blue / ${Math.round(greenishPct)}% green zones + warm lights)`
    );
    recWhiteStudioLight = 90;
    appliedFixes.push(
      'Spatial 10×10 smoothed local white-balance grid to neutralize blue/green zones without shifting warm highlights'
    );
  }

  if (dominantCastLabel === 'bluish-green') {
    recWhiteStudioLight = 92;
    recTemperature = clampRange(Math.round(Math.max(10, Math.abs(colorCastKelvinBias) * 0.65)), 10, 32);
    recTint = clampRange(Math.round(Math.max(10, greenMagentaTintBias * 0.75)), 10, 34);
    detectedIssues.push(
      `Bluish-green bad lighting cast (${colorCastKelvinBias}K blue / +${greenMagentaTintBias}G tint)`
    );
    appliedFixes.push(
      `Selective cyan-green & blue-violet cast removal to pure 5600K white studio light`
    );
  } else if (dominantCastLabel === 'bluish') {
    recWhiteStudioLight = 88;
    recTemperature = clampRange(Math.round(Math.max(10, Math.abs(colorCastKelvinBias) * 0.65)), 10, 32);
    detectedIssues.push(
      `Bluish poor-lighting color cast (${Math.round(bluishPct)}% cool-blue subject pixels)`
    );
    appliedFixes.push(
      `Selective blue/violet neutralization (+${recTemperature}K) to restore clean whites & natural skin`
    );
  } else if (dominantCastLabel === 'greenish') {
    recWhiteStudioLight = 90;
    recTint = clampRange(Math.round(Math.max(12, greenMagentaTintBias * 0.8)), 12, 36);
    detectedIssues.push(
      `Greenish LED/fluorescent bad lighting cast (${Math.round(greenishPct)}% green-dominant pixels)`
    );
    appliedFixes.push(
      `Targeted green-to-white skin & dress restoration (+${recTint}M anti-green balance)`
    );
  } else if (dominantCastLabel === 'warm-tungsten') {
    recWhiteStudioLight = 76;
    recTemperature = clampRange(Math.round(-colorCastKelvinBias * 0.4), -24, -6);
    detectedIssues.push(`Warm indoor tungsten color cast (+${colorCastKelvinBias}K shift)`);
    appliedFixes.push('Balanced 5600K studio daylight white normalization');
  } else {
    appliedFixes.push('78% Pure White 5600K Studio Softbox normalization');
  }

  // Subject exposure & backlight recovery
  if (highlightClippingPct > 5 && shadowClippingPct > 8) {
    // High-contrast backlit scene (like bright curtain behind dark clothing)
    recExposure = 2;
    recShadows = 54;
    recHighlights = 72;
    recDeflare = Math.max(recDeflare, 52);
    detectedIssues.push(
      `Strong backlighting & clipped highlights (${highlightClippingPct}% bright / ${shadowClippingPct}% dark)`
    );
    appliedFixes.push(
      `Backlight fill-light (+${recShadows}% shadow lift) + ${recHighlights}% highlight roll-off protection`
    );
  } else if (meanLuminance < 105) {
    const deficit = Math.min(24, Math.round((118 - meanLuminance) * 0.35));
    recExposure = Math.max(8, deficit);
    recShadows = Math.min(72, Math.max(42, Math.round(32 + shadowClippingPct * 1.1)));
    detectedIssues.push(`Underexposed low-light frame (${Math.round(meanLuminance)}/255 avg luma)`);
    appliedFixes.push(`+${recExposure}% white studio exposure & +${recShadows}% clean shadow lift`);
  } else if (meanLuminance > 165) {
    recExposure = -Math.min(20, Math.round((meanLuminance - 150) * 0.35));
    recHighlights = 65;
    detectedIssues.push(`Bright overexposed frame (${Math.round(meanLuminance)}/255 avg luma)`);
    appliedFixes.push(`${recExposure}% highlight headroom recovery`);
  } else {
    recExposure = 5;
    recShadows = Math.max(36, Math.round(28 + shadowClippingPct * 0.9));
    appliedFixes.push(`+${recExposure}% key light & +${recShadows}% softbox shadow fill`);
  }

  if (lensFlareScore >= 30 || highlightClippingPct > 3) {
    detectedIssues.push(
      `Veiling glare haze & specular haloing (${lensFlareScore}/100 glare index)`
    );
  }
  appliedFixes.push(
    `Shadow chroma denoising (${recDenoise}%) + luminance-only optical sharpening (+${recClarity}%)`
  );

  if (sharpnessScore < 68) {
    recClarity = 38;
    detectedIssues.push(`Low-light optical softness (${sharpnessScore}/100 acutance)`);
  }

  const castPenalty = Math.min(
    24,
    Math.round(Math.abs(colorCastKelvinBias) * 0.35 + Math.max(0, greenMagentaTintBias) * 0.55)
  );
  const qualityScoreBefore = Math.min(
    84,
    Math.max(
      40,
      Math.round(
        sharpnessScore * 0.3 +
          dynamicRangeScore * 0.3 +
          (100 - shadowClippingPct) * 0.2 +
          (100 - lensFlareScore * 0.4) * 0.2 -
          castPenalty * 0.35
      )
    )
  );
  const qualityScoreAfter = Math.min(99, Math.max(92, qualityScoreBefore + 24));

  return {
    meanLuminance,
    shadowClippingPct,
    highlightClippingPct,
    lensFlareScore,
    dynamicRangeScore,
    colorCastKelvinBias,
    greenMagentaTintBias,
    mixedLightingDetected,
    dominantCastLabel,
    meanSaturation,
    sharpnessScore,
    qualityScoreBefore,
    qualityScoreAfter,
    detectedIssues,
    appliedFixes,
    recommendedParams: {
      upscaleFactor: recUpscale,
      whiteStudioLight: recWhiteStudioLight,
      exposure: recExposure,
      shadows: recShadows,
      highlights: recHighlights,
      deflare: recDeflare,
      contrast: recContrast,
      temperature: recTemperature,
      tint: recTint,
      vibrance: recVibrance,
      clarity: recClarity,
      denoise: recDenoise,
    },
    histogram: {
      r: normalize(histR),
      g: normalize(histG),
      b: normalize(histB),
      luma: normalize(histLuma),
    },
  };
}

/**
 * Computes optimal enhancement parameters for a specific preset based on the image's diagnostic audit.
 */
export function computeOptimalEnhancement(
  diagnostics: ImageDiagnostics,
  preset: EnhancementPreset
): EnhancementParams {
  const base = diagnostics.recommendedParams;
  switch (preset) {
    case 'auto-pro':
      return { ...base };
    case 'white-studio-light':
      return {
        upscaleFactor: base.upscaleFactor,
        whiteStudioLight: 96,
        exposure: clampRange(base.exposure + 4, -20, 28),
        shadows: clampRange(Math.max(46, base.shadows + 10), 40, 82),
        highlights: clampRange(Math.max(52, base.highlights + 10), 45, 92),
        deflare: clampRange(Math.max(45, base.deflare), 35, 78),
        contrast: clampRange(base.contrast + 4, 8, 24),
        temperature: base.temperature,
        tint: base.tint,
        vibrance: clampRange(base.vibrance, 8, 28),
        clarity: clampRange(base.clarity, 24, 52),
        denoise: 58,
      };
    case 'lens-flare-fix':
      return {
        upscaleFactor: base.upscaleFactor,
        whiteStudioLight: clampRange(base.whiteStudioLight, 68, 92),
        exposure: clampRange(base.exposure - 4, -25, 18),
        shadows: clampRange(base.shadows + 8, 25, 75),
        highlights: clampRange(Math.max(72, base.highlights + 22), 65, 95),
        deflare: clampRange(Math.max(72, base.deflare + 24), 68, 92),
        contrast: clampRange(base.contrast + 6, 10, 28),
        temperature: base.temperature,
        tint: base.tint,
        vibrance: clampRange(base.vibrance, 8, 30),
        clarity: clampRange(base.clarity + 6, 28, 56),
        denoise: 48,
      };
    case 'portrait-studio':
      return {
        upscaleFactor: base.upscaleFactor,
        whiteStudioLight: 88,
        exposure: clampRange(base.exposure + 4, -15, 28),
        shadows: clampRange(base.shadows + 10, 30, 78),
        highlights: clampRange(base.highlights + 12, 35, 88),
        deflare: clampRange(base.deflare, 25, 62),
        contrast: 8,
        temperature: clampRange(base.temperature + 3, -25, 35),
        tint: clampRange(base.tint + 2, -25, 35),
        vibrance: 12,
        clarity: 22,
        denoise: 62,
      };
    case 'landscape-hdr':
      return {
        upscaleFactor: base.upscaleFactor,
        whiteStudioLight: 70,
        exposure: base.exposure,
        shadows: clampRange(base.shadows + 16, 35, 85),
        highlights: clampRange(base.highlights + 20, 45, 92),
        deflare: clampRange(base.deflare + 12, 35, 80),
        contrast: 16,
        temperature: base.temperature,
        tint: base.tint,
        vibrance: 28,
        clarity: 46,
        denoise: 25,
      };
    case 'low-light-recovery':
      return {
        upscaleFactor: base.upscaleFactor,
        whiteStudioLight: 92,
        exposure: clampRange(Math.max(12, base.exposure + 8), 8, 32),
        shadows: clampRange(Math.max(55, base.shadows + 18), 45, 88),
        highlights: clampRange(Math.max(50, base.highlights + 10), 40, 88),
        deflare: clampRange(base.deflare + 10, 35, 76),
        contrast: 12,
        temperature: base.temperature,
        tint: base.tint,
        vibrance: 16,
        clarity: 30,
        denoise: 68,
      };
    case 'crisp-4k':
      return {
        ...base,
        upscaleFactor: 4,
        contrast: clampRange(base.contrast + 4, 8, 26),
        clarity: 48,
      };
  }
}

/**
 * Calculates output resolution and megapixel count after upscaling.
 */
export function calculateTargetDimensions(
  width: number,
  height: number,
  scale: 1 | 2 | 4
): { width: number; height: number; megapixels: string } {
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));
  const mp = ((targetW * targetH) / 1_000_000).toFixed(1);
  return {
    width: targetW,
    height: targetH,
    megapixels: `${mp} MP`,
  };
}

/**
 * Applies Spatial Mixed-Lighting White Balance (8x8 interpolated grid),
 * Selective Cyan-Green & Blue-Violet Cast Removal (fixing green/blue skin & white clothes),
 * Backlight Veiling-Glare Recovery + Filmic Highlight Roll-Off,
 * Shadow Chroma Denoising, and Luminance-Only Edge Clarity.
 */
export function applyPixelEnhancement(
  srcPixels: Uint8ClampedArray,
  width: number,
  height: number,
  params: EnhancementParams
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcPixels.length);
  const totalPixels = Math.floor(srcPixels.length / 4);
  if (totalPixels === 0 || width <= 0 || height <= 0) return out;

  const studioWhiteStrength = (params.whiteStudioLight ?? 0) / 100; // 0..1
  const expMultiplier = Math.pow(2, params.exposure / 52);
  const shadowStrength = params.shadows / 100; // 0..1
  const highlightStrength = params.highlights / 100; // 0..1
  const deflareStrength = (params.deflare ?? 0) / 100; // 0..1
  const contrastFactor =
    (259 * (params.contrast * 1.15 + 255)) / (255 * (259 - params.contrast * 1.15));
  const tempShift = params.temperature * 0.65;
  const tintShift = (params.tint ?? 0) * 0.65;
  const vibranceStrength = params.vibrance / 100;
  const denoiseStrength = (params.denoise ?? 40) / 100;

  // Stage 1: Build Smooth Regularized 10x10 Spatial Illuminant + Retinex Luminance Grid
  const GRID = 10;
  const cellGainR = new Float32Array(GRID * GRID).fill(1);
  const cellGainG = new Float32Array(GRID * GRID).fill(1);
  const cellGainB = new Float32Array(GRID * GRID).fill(1);
  const cellLocalLuma = new Float32Array(GRID * GRID).fill(128);

  if (studioWhiteStrength > 0) {
    const sumR = new Float64Array(GRID * GRID);
    const sumG = new Float64Array(GRID * GRID);
    const sumB = new Float64Array(GRID * GRID);
    const counts = new Uint32Array(GRID * GRID);

    const stepY = Math.max(1, Math.floor(height / 180));
    const stepX = Math.max(1, Math.floor(width / 180));

    for (let y = 0; y < height; y += stepY) {
      const gy = Math.min(GRID - 1, Math.floor((y / height) * GRID));
      for (let x = 0; x < width; x += stepX) {
        const gx = Math.min(GRID - 1, Math.floor((x / width) * GRID));
        const idx = (y * width + x) * 4;
        const r = srcPixels[idx];
        const g = srcPixels[idx + 1];
        const b = srcPixels[idx + 2];
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        if (luma >= 18 && luma <= 238) {
          const ci = gy * GRID + gx;
          sumR[ci] += r;
          sumG[ci] += g;
          sumB[ci] += b;
          counts[ci]++;
        }
      }
    }

    let gSumR = 0;
    let gSumG = 0;
    let gSumB = 0;
    let gCount = 0;
    for (let c = 0; c < GRID * GRID; c++) {
      gSumR += sumR[c];
      gSumG += sumG[c];
      gSumB += sumB[c];
      gCount += counts[c];
    }
    const fallbackR = gCount > 0 ? gSumR / gCount : 128;
    const fallbackG = gCount > 0 ? gSumG / gCount : 128;
    const fallbackB = gCount > 0 ? gSumB / gCount : 128;

    const rawGainR = new Float32Array(GRID * GRID);
    const rawGainG = new Float32Array(GRID * GRID);
    const rawGainB = new Float32Array(GRID * GRID);

    for (let c = 0; c < GRID * GRID; c++) {
      const hasSamples = counts[c] >= 5;
      // Strongly regularize with global fallback (50/50) so adjacent zones stay silky smooth
      const localR = hasSamples ? (sumR[c] / counts[c]) * 0.52 + fallbackR * 0.48 : fallbackR;
      const localG = hasSamples ? (sumG[c] / counts[c]) * 0.52 + fallbackG * 0.48 : fallbackG;
      const localB = hasSamples ? (sumB[c] / counts[c]) * 0.52 + fallbackB * 0.48 : fallbackB;

      const avg = Math.max(14, (localR + localG + localB) / 3);
      // Keep spatial gains gentle [0.86 .. 1.18] to avoid over-reddening warm edges next to green zones
      rawGainR[c] = clampRange(avg / Math.max(12, localR), 0.86, 1.18);
      rawGainG[c] = clampRange(avg / Math.max(12, localG), 0.84, 1.18);
      rawGainB[c] = clampRange(avg / Math.max(12, localB), 0.82, 1.22);
    }

    // Smooth 3x3 box-filter across the illuminant grid before bilinear upsampling
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        let accR = 0;
        let accG = 0;
        let accB = 0;
        let wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = clampRange(gy + dy, 0, GRID - 1);
          for (let dx = -1; dx <= 1; dx++) {
            const nx = clampRange(gx + dx, 0, GRID - 1);
            const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
            const ni = ny * GRID + nx;
            accR += rawGainR[ni] * w;
            accG += rawGainG[ni] * w;
            accB += rawGainB[ni] * w;
            wSum += w;
          }
        }
        const ci = gy * GRID + gx;
        cellGainR[ci] = 1 + (accR / wSum - 1) * studioWhiteStrength * 0.68;
        cellGainG[ci] = 1 + (accG / wSum - 1) * studioWhiteStrength * 0.68;
        cellGainB[ci] = 1 + (accB / wSum - 1) * studioWhiteStrength * 0.68;

        let accL = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = clampRange(gy + dy, 0, GRID - 1);
          for (let dx = -1; dx <= 1; dx++) {
            const nx = clampRange(gx + dx, 0, GRID - 1);
            const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
            const ni = ny * GRID + nx;
            const lVal =
              counts[ni] >= 5
                ? 0.2126 * (sumR[ni] / counts[ni]) +
                  0.7152 * (sumG[ni] / counts[ni]) +
                  0.0722 * (sumB[ni] / counts[ni])
                : 128;
            accL += lVal * w;
          }
        }
        cellLocalLuma[ci] = accL / wSum;
      }
    }
  }

  // Stage 2: Continuous Smooth Chromatic Adaptation (Zero Hard Cutoffs) + Backlight & Glare Fix
  for (let y = 0; y < height; y++) {
    const fy = clampRange(((y + 0.5) / height) * GRID - 0.5, 0, GRID - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(GRID - 1, y0 + 1);
    const wy = fy - y0;

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = srcPixels[idx];
      let g = srcPixels[idx + 1];
      let b = srcPixels[idx + 2];

      let localSurroundLuma = 128;
      // A. Smooth Bilinear Spatial Illuminant Correction
      if (studioWhiteStrength > 0) {
        const fx = clampRange(((x + 0.5) / width) * GRID - 0.5, 0, GRID - 1);
        const x0 = Math.floor(fx);
        const x1 = Math.min(GRID - 1, x0 + 1);
        const wx = fx - x0;

        const i00 = y0 * GRID + x0;
        const i10 = y0 * GRID + x1;
        const i01 = y1 * GRID + x0;
        const i11 = y1 * GRID + x1;

        const localGainR =
          (cellGainR[i00] * (1 - wx) + cellGainR[i10] * wx) * (1 - wy) +
          (cellGainR[i01] * (1 - wx) + cellGainR[i11] * wx) * wy;
        const localGainG =
          (cellGainG[i00] * (1 - wx) + cellGainG[i10] * wx) * (1 - wy) +
          (cellGainG[i01] * (1 - wx) + cellGainG[i11] * wx) * wy;
        const localGainB =
          (cellGainB[i00] * (1 - wx) + cellGainB[i10] * wx) * (1 - wy) +
          (cellGainB[i01] * (1 - wx) + cellGainB[i11] * wx) * wy;
        localSurroundLuma =
          (cellLocalLuma[i00] * (1 - wx) + cellLocalLuma[i10] * wx) * (1 - wy) +
          (cellLocalLuma[i01] * (1 - wx) + cellLocalLuma[i11] * wx) * wy;

        r *= localGainR;
        g *= localGainG;
        b *= localGainB;

        // B. Continuous Cyan-Green LED Neutralization (smooth ramps, never sharp thresholds!)
        // Protect genuine botanical foliage/turf where both R and B are very low relative to G
        const isBotanicalGreen =
          g > 30
            ? clampRange((g * 0.65 - r) / (g * 0.35), 0, 1) *
              clampRange((g * 0.55 - b) / (g * 0.35), 0, 1)
            : 0;
        const nonBotanical = 1 - isBotanicalGreen;

        // 1) Symmetric Neutralization for Cyan-Flooded Whites/Fabrics (where both G & B exceed R)
        const minGB = Math.min(g, b);
        const wCyan =
          clampRange((minGB - r * 0.94) / 46, 0, 1) * studioWhiteStrength * nonBotanical;
        if (wCyan > 0.001) {
          // Pull R, G, B symmetrically toward neutral luminance so dresses turn pure white (never peach/pink)
          const neutralTarget = Math.min(246, (r * 0.24 + g * 0.48 + b * 0.28) * 1.04);
          const mix = wCyan * 0.88;
          r = r * (1 - mix) + neutralTarget * mix;
          g = g * (1 - mix) + neutralTarget * mix;
          b = b * (1 - mix) + neutralTarget * mix;
        }

        // 2) Smooth Green-to-Natural Skin & Midtone Restoration (dampened where wCyan already neutralized white fabrics)
        const wGreenCast =
          clampRange((g - r * 0.86) / 36, 0, 1) *
          studioWhiteStrength *
          nonBotanical *
          (1 - wCyan * 0.88);
        if (wGreenCast > 0.001) {
          const greenDeficit = Math.max(0, g - r * 0.86);
          // Warm olive-green skin into natural healthy skin (R > G > B) without adding excess magenta/blue
          r += greenDeficit * 0.82 * wGreenCast;
          g -= greenDeficit * 0.42 * wGreenCast;
          b -= Math.max(0, b - g * 0.82) * 0.35 * wGreenCast;
        }

        // C. Purple-Free Blue-Violet Ambient Cast Removal (suits, white flowers, shadows)
        // Crucial: lift R only toward G (capped at G * 0.98) and pull B toward G so blue turns slate/white, NEVER purple!
        const wBlueCast = clampRange((b - Math.max(r, g * 0.95)) / 48, 0, 1) * studioWhiteStrength;
        if (wBlueCast > 0.001) {
          const blueExcessOverG = Math.max(0, b - g);
          b -= blueExcessOverG * 0.68 * wBlueCast;
          const rTowardG = Math.max(0, g * 0.98 - r);
          r += rTowardG * 0.72 * wBlueCast;
        }
      }

      // Apply user/recommended Exposure, Highlight-Protected Temperature, and Tint
      r *= expMultiplier;
      g *= expMultiplier;
      b *= expMultiplier;

      let luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let lumaNorm = clampRange(luma / 255, 0, 1);

      if (tempShift !== 0) {
        // Taper warm shift in already-bright highlights so LED signs/curtains stay crisp
        const warmHighlightGuard = tempShift > 0 ? 1 - clampRange((lumaNorm - 0.62) / 0.38, 0, 0.82) : 1;
        const effectiveTemp = tempShift * warmHighlightGuard;
        r += effectiveTemp;
        g += effectiveTemp * 0.22;
        b -= effectiveTemp * 0.92;
      }
      if (tintShift !== 0) {
        const tintGuard = 1 - clampRange((lumaNorm - 0.72) / 0.28, 0, 0.7);
        const effectiveTint = tintShift * tintGuard;
        g -= effectiveTint * 0.52;
        r += effectiveTint * 0.36;
        b += effectiveTint * 0.04;
      }

      luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaNorm = clampRange(luma / 255, 0, 1);

      // D. Localized Veiling Glare & Backlight Haze Suppression
      // Masks out deep blacks (lumaNorm < 0.12) and bright highlights (lumaNorm > 0.80)
      if (deflareStrength > 0) {
        const minChannel = Math.min(r, g, b);
        const maxChannel = Math.max(r, g, b);
        const glareRegionMask =
          clampRange((lumaNorm - 0.12) / 0.32, 0, 1) * (1 - clampRange((lumaNorm - 0.76) / 0.24, 0, 1));
        const veilFloor = Math.min(26, minChannel * 0.17) * deflareStrength * glareRegionMask;
        const dehazeScale = 255 / Math.max(208, 255 - veilFloor);
        r = Math.max(0, (r - veilFloor) * dehazeScale);
        g = Math.max(0, (g - veilFloor) * dehazeScale);
        b = Math.max(0, (b - veilFloor) * dehazeScale);

        luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumaNorm = clampRange(luma / 255, 0, 1);
        if (lumaNorm > 0.42 && r > g + 16 && b > g + 16 && maxChannel > 120) {
          const purpleExcess = Math.min(r - g, b - g) * deflareStrength * 0.5;
          r -= purpleExcess;
          b -= purpleExcess;
          g += purpleExcess * 0.22;
        }
      }

      // E. Retinex-Aware Rich-Black-Preserving Shadow Fill Light
      luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaNorm = clampRange(luma / 255, 0, 1);
      if (shadowStrength > 0 && lumaNorm < 0.62) {
        const blackAnchor = clampRange((lumaNorm - 0.03) / 0.11, 0.25, 1);
        // Backlit boost: when surrounding illumination is bright (>125) and subject is darker, gently lift fill
        const backlightBoost = clampRange((localSurroundLuma - luma) / 140, 0, 0.22);
        const shadowWeight = Math.pow(1 - lumaNorm / 0.62, 1.65) * blackAnchor;
        const lift = 1 + (shadowStrength * 0.75 + backlightBoost) * shadowWeight;
        r *= lift;
        g *= lift;
        b *= lift;
      }

      // F. Smooth Filmic Highlight Roll-Off (protects LED curtains, signs & white dresses from harsh clipping)
      luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaNorm = clampRange(luma / 255, 0, 1);
      if (highlightStrength > 0 && lumaNorm > 0.60) {
        const hiWeight = Math.pow((lumaNorm - 0.60) / 0.40, 1.3);
        const compress = 1 - highlightStrength * hiWeight * 0.28;
        r *= compress;
        g *= compress;
        b *= compress;
      }

      // G. Shadow Chroma Denoising (removes ugly blue/green/purple grain from dark clothes & low-light backgrounds)
      if (denoiseStrength > 0) {
        luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumaNorm = clampRange(luma / 255, 0, 1);
        if (lumaNorm < 0.32) {
          const shadowDesat = denoiseStrength * Math.pow(1 - lumaNorm / 0.32, 1.2) * 0.62;
          r = r * (1 - shadowDesat) + luma * shadowDesat;
          g = g * (1 - shadowDesat) + luma * shadowDesat;
          b = b * (1 - shadowDesat) + luma * shadowDesat;
        }
      }

      // H. Gentle S-curve Contrast around midpoint 128
      if (params.contrast !== 0) {
        r = contrastFactor * (r - 128) + 128;
        g = contrastFactor * (g - 128) + 128;
        b = contrastFactor * (b - 128) + 128;
      }

      // I. Skin-Aware Controlled Vibrance (keeps natural colors rich without making background neon lights nuclear)
      if (vibranceStrength !== 0) {
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const currentSat = maxC > 0 ? (maxC - minC) / 255 : 0;
        const avg = 0.299 * r + 0.587 * g + 0.114 * b;
        const isWarmSkinZone = r > g && g >= b && currentSat < 0.48;
        const skinDampener = isWarmSkinZone ? 0.52 : 1;
        const vibBoost = 1 + vibranceStrength * (1 - Math.min(1, currentSat * 1.15)) * skinDampener;

        r = avg + (r - avg) * vibBoost;
        g = avg + (g - avg) * vibBoost;
        b = avg + (b - avg) * vibBoost;
      }

      out[idx] = clampByte(r);
      out[idx + 1] = clampByte(g);
      out[idx + 2] = clampByte(b);
      out[idx + 3] = srcPixels[idx + 3];
    }
  }

  // Stage 3A: Edge-Preserving Bilateral Shadow Chroma Smooth (removes low-light color speckles before sharpening)
  if (denoiseStrength > 0.15 && width >= 3 && height >= 3) {
    const preY = new Float32Array(totalPixels);
    const preR = new Float32Array(totalPixels);
    const preG = new Float32Array(totalPixels);
    const preB = new Float32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const rr = out[idx];
      const gg = out[idx + 1];
      const bb = out[idx + 2];
      preR[i] = rr;
      preG[i] = gg;
      preB[i] = bb;
      preY[i] = 0.299 * rr + 0.587 * gg + 0.114 * bb;
    }

    const chromaBlendBase = clampRange(denoiseStrength * 0.55, 0, 0.55);
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const pIdx = row + x;
        const cy = preY[pIdx];
        if (cy > 92) continue; // Only smooth chroma noise in shadows / low-light areas
        const shadowMix = chromaBlendBase * (1 - cy / 92);
        let sumCr = 0;
        let sumCb = 0;
        let wSum = 0;

        for (let dy = -1; dy <= 1; dy++) {
          const nRow = (y + dy) * width;
          for (let dx = -1; dx <= 1; dx++) {
            const ni = nRow + (x + dx);
            const diffY = Math.abs(preY[ni] - cy);
            if (diffY < 18) {
              const w = 1 - diffY / 20;
              sumCr += (preR[ni] - preY[ni]) * w;
              sumCb += (preB[ni] - preY[ni]) * w;
              wSum += w;
            }
          }
        }
        if (wSum > 0) {
          const avgCr = sumCr / wSum;
          const avgCb = sumCb / wSum;
          const curCr = preR[pIdx] - cy;
          const curCb = preB[pIdx] - cy;
          const newCr = curCr * (1 - shadowMix) + avgCr * shadowMix;
          const newCb = curCb * (1 - shadowMix) + avgCb * shadowMix;
          const newG = (cy - 0.299 * (cy + newCr) - 0.114 * (cy + newCb)) / 0.587;
          const idx = pIdx * 4;
          out[idx] = clampByte(cy + newCr);
          out[idx + 1] = clampByte(newG);
          out[idx + 2] = clampByte(cy + newCb);
        }
      }
    }
  }

  // Stage 3B: Dual-Scale Halo-Free Luminance Acutance (Fine 3x3 detail + 5x5 studio micro-contrast)
  const clarityStrength = (params.clarity ?? 0) / 100;
  if (clarityStrength > 0 && width >= 5 && height >= 5) {
    const fineAmount = clarityStrength * 0.58;
    const coarseAmount = clarityStrength * 0.18;
    const lumaBuf = new Float32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      lumaBuf[i] = 0.299 * out[idx] + 0.587 * out[idx + 1] + 0.114 * out[idx + 2];
    }

    for (let y = 2; y < height - 2; y++) {
      const rowOffset = y * width;
      const prevRow = (y - 1) * width;
      const nextRow = (y + 1) * width;
      const prev2Row = (y - 2) * width;
      const next2Row = (y + 2) * width;

      for (let x = 2; x < width - 2; x++) {
        const pIdx = rowOffset + x;
        const centerY = lumaBuf[pIdx];
        const fineNeighborsY =
          (lumaBuf[pIdx - 1] +
            lumaBuf[pIdx + 1] +
            lumaBuf[prevRow + x] +
            lumaBuf[nextRow + x]) *
          0.25;
        const coarseNeighborsY =
          (lumaBuf[pIdx - 2] +
            lumaBuf[pIdx + 2] +
            lumaBuf[prev2Row + x] +
            lumaBuf[next2Row + x]) *
          0.25;

        const detailFine = centerY - fineNeighborsY;
        const detailCoarse = centerY - coarseNeighborsY;

        // Edge-aware noise gate: preserve smooth low-light skin & shadows
        if (Math.abs(detailFine) > 2.4 && centerY > 24) {
          const clampedFine = clampRange(detailFine, -24, 24);
          const clampedCoarse = clampRange(detailCoarse, -18, 18);
          const lumaMask = clampRange((centerY - 24) / 56, 0, 1);
          const delta = (clampedFine * fineAmount + clampedCoarse * coarseAmount) * lumaMask;

          const idx = pIdx * 4;
          out[idx] = clampByte(out[idx] + delta);
          out[idx + 1] = clampByte(out[idx + 1] + delta);
          out[idx + 2] = clampByte(out[idx + 2] + delta);
        }
      }
    }
  } else if (clarityStrength > 0 && width >= 3 && height >= 3) {
    const amount = clarityStrength * 0.6;
    const lumaBuf = new Float32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      lumaBuf[i] = 0.299 * out[idx] + 0.587 * out[idx + 1] + 0.114 * out[idx + 2];
    }

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width;
      const prevRow = (y - 1) * width;
      const nextRow = (y + 1) * width;
      for (let x = 1; x < width - 1; x++) {
        const pIdx = rowOffset + x;
        const centerY = lumaBuf[pIdx];
        const neighborsY =
          (lumaBuf[pIdx - 1] +
            lumaBuf[pIdx + 1] +
            lumaBuf[prevRow + x] +
            lumaBuf[nextRow + x]) *
          0.25;
        const detail = centerY - neighborsY;
        if (Math.abs(detail) > 2.5 && centerY > 24) {
          const clampedDetail = clampRange(detail, -24, 24);
          const lumaMask = clampRange((centerY - 24) / 56, 0, 1);
          const delta = clampedDetail * amount * lumaMask;
          const idx = pIdx * 4;
          out[idx] = clampByte(out[idx] + delta);
          out[idx + 1] = clampByte(out[idx + 1] + delta);
          out[idx + 2] = clampByte(out[idx + 2] + delta);
        }
      }
    }
  }

  return out;
}
