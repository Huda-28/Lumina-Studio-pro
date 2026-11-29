import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeImageStats,
  applyPixelEnhancement,
  calculateTargetDimensions,
  computeOptimalEnhancement,
} from './imageEngine';

function createSyntheticImage(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = 255;
  }
  return buf;
}

test('analyzeImageStats detects underexposed dark images and recommends positive exposure & shadow recovery', () => {
  const darkBuf = createSyntheticImage(16, 16, 12, 14, 15);
  const stats = analyzeImageStats(darkBuf, 16, 16);

  assert.equal(stats.meanLuminance < 25, true);
  assert.equal(stats.shadowClippingPct > 90, true);
  assert.equal(stats.recommendedParams.exposure > 0, true);
  assert.equal(stats.recommendedParams.shadows > 30, true);
  assert.equal(stats.detectedIssues.length >= 1, true);
  assert.equal(stats.qualityScoreAfter > stats.qualityScoreBefore, true);
});

test('analyzeImageStats and applyPixelEnhancement fix bluish poor-lighting photos into neutral white studio light', () => {
  const bluishDarkBuf = createSyntheticImage(24, 24, 52, 68, 132);
  const stats = analyzeImageStats(bluishDarkBuf, 24, 24);

  assert.equal(stats.dominantCastLabel === 'bluish' || stats.dominantCastLabel === 'bluish-green', true);
  assert.equal(stats.recommendedParams.whiteStudioLight >= 85, true);
  assert.equal(stats.recommendedParams.temperature >= 10, true);

  const corrected = applyPixelEnhancement(bluishDarkBuf, 24, 24, stats.recommendedParams);
  const oldBlueExcess = bluishDarkBuf[2] - bluishDarkBuf[0]; // 80
  const newBlueExcess = Math.abs(corrected[2] - corrected[0]);

  assert.equal(newBlueExcess < oldBlueExcess * 0.4, true);
  assert.equal(corrected[0] > bluishDarkBuf[0] + 25, true);
});

test('spatial white balance neutralizes cyan-green foreground even when background has bright warm/yellow lights', () => {
  const w = 32;
  const h = 32;
  const mixedBuf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (y < 12) {
        // Top half: bright warm yellow/orange background lights
        mixedBuf[idx] = 240;
        mixedBuf[idx + 1] = 200;
        mixedBuf[idx + 2] = 70;
      } else {
        // Bottom half: cyan-green LED flooded white dress (R=60, G=195, B=175)
        mixedBuf[idx] = 60;
        mixedBuf[idx + 1] = 195;
        mixedBuf[idx + 2] = 175;
      }
      mixedBuf[idx + 3] = 255;
    }
  }

  const stats = analyzeImageStats(mixedBuf, w, h);
  assert.equal(stats.mixedLightingDetected, true);

  const corrected = applyPixelEnhancement(mixedBuf, w, h, stats.recommendedParams);
  // Check bottom foreground pixel (y=24, x=16)
  const fgIdx = (24 * w + 16) * 4;
  const oldGreenExcess = mixedBuf[fgIdx + 1] - mixedBuf[fgIdx]; // 135
  const newGreenExcess = Math.abs(corrected[fgIdx + 1] - corrected[fgIdx]);

  // Foreground cyan-green dress must become dramatically closer to pure neutral white
  assert.equal(newGreenExcess < oldGreenExcess * 0.35, true);
  assert.equal(corrected[fgIdx] > mixedBuf[fgIdx] + 60, true);
});

test('shadow chroma denoising keeps black clothing rich and neutral without crushing luminance', () => {
  // Hazy purple-tinted black abaya (R=38, G=28, B=52)
  const darkCloth = createSyntheticImage(16, 16, 38, 28, 52);
  const enhanced = applyPixelEnhancement(darkCloth, 16, 16, {
    upscaleFactor: 2,
    whiteStudioLight: 80,
    exposure: 0,
    shadows: 40,
    highlights: 40,
    deflare: 50,
    contrast: 8,
    temperature: 0,
    tint: 0,
    vibrance: 10,
    clarity: 25,
    denoise: 70,
  });

  // Chroma spread in dark shadow should drop while luminance is preserved or gently lifted
  const oldSpread = Math.max(darkCloth[0], darkCloth[1], darkCloth[2]) - Math.min(darkCloth[0], darkCloth[1], darkCloth[2]);
  const newSpread = Math.max(enhanced[0], enhanced[1], enhanced[2]) - Math.min(enhanced[0], enhanced[1], enhanced[2]);
  assert.equal(newSpread < oldSpread, true);
  assert.equal(enhanced[1] >= darkCloth[1], true);
});

test('computeOptimalEnhancement tailors parameters for white-studio-light, lens-flare-fix, and crisp-4k presets', () => {
  const midBuf = createSyntheticImage(20, 20, 95, 100, 105);
  const stats = analyzeImageStats(midBuf, 20, 20);

  const whiteStudio = computeOptimalEnhancement(stats, 'white-studio-light');
  assert.equal(whiteStudio.whiteStudioLight >= 95, true);
  assert.equal(whiteStudio.shadows >= 40, true);

  const flarePreset = computeOptimalEnhancement(stats, 'lens-flare-fix');
  assert.equal(flarePreset.deflare >= 68, true);

  const crisp4k = computeOptimalEnhancement(stats, 'crisp-4k');
  assert.equal(crisp4k.upscaleFactor, 4);
});

test('calculateTargetDimensions scales width, height, and formats megapixel count accurately', () => {
  const dims2x = calculateTargetDimensions(1920, 1080, 2);
  assert.equal(dims2x.width, 3840);
  assert.equal(dims2x.height, 2160);
  assert.equal(dims2x.megapixels, '8.3 MP');
});
