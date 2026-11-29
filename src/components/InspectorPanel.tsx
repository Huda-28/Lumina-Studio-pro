import React, { useState } from 'react';
import {
  Sparkles,
  RotateCcw,
  Check,
  AlertTriangle,
  Wand2,
  Loader2,
} from 'lucide-react';
import { PhotoItem } from '../types/studio';
import {
  calculateTargetDimensions,
  EnhancementParams,
  EnhancementPreset,
} from '../utils/imageEngine';

interface InspectorPanelProps {
  photo: PhotoItem;
  onSelectPreset: (preset: EnhancementPreset) => void;
  onUpdateParam: <K extends keyof EnhancementParams>(
    key: K,
    value: EnhancementParams[K]
  ) => void;
  onResetParams: () => void;
  onRunGeminiAudit: (photoId: string) => Promise<void>;
  isRunningGeminiAudit: boolean;
  geminiAuditError: string | null;
}

const PRESETS: { id: EnhancementPreset; label: string; summary: string }[] = [
  {
    id: 'auto-pro',
    label: 'Auto Studio Master',
    summary: 'Auto-neutralizes blue/green casts, balances light & 2x resolution',
  },
  {
    id: 'white-studio-light',
    label: 'Pure White Studio Light (5600K)',
    summary: 'Eliminates bluish & greenish bad lighting into crisp white studio light',
  },
  {
    id: 'lens-flare-fix',
    label: 'Lens Flare & Glare Fix',
    summary: 'Eliminates veiling glare haze, specular halos & chromatic ghosting',
  },
  {
    id: 'portrait-studio',
    label: 'Portrait & Skin',
    summary: 'Soft white fill light, natural skin tones & gentle clarity',
  },
  {
    id: 'landscape-hdr',
    label: 'Landscape HDR',
    summary: 'Deep shadow recovery, sky roll-off & crisp micro-detail',
  },
  {
    id: 'low-light-recovery',
    label: 'Low-Light Recovery',
    summary: 'Lifts dark twilight shadows & suppresses street-lamp flare',
  },
  {
    id: 'crisp-4k',
    label: '4K Print Upscale',
    summary: '4x super-resolution scaling & high-acutance edge detail',
  },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  photo,
  onSelectPreset,
  onUpdateParam,
  onResetParams,
  onRunGeminiAudit,
  isRunningGeminiAudit,
  geminiAuditError,
}) => {
  const [activeTab, setActiveTab] = useState<'audit' | 'calibrate'>('audit');
  const diag = photo.diagnostics;
  const targetDims = calculateTargetDimensions(
    photo.nativeWidth,
    photo.nativeHeight,
    photo.params.upscaleFactor
  );

  return (
    <aside
      aria-label="Image diagnostic check and enhancement controls"
      className="w-full lg:w-[360px] xl:w-[380px] shrink-0 bg-[#121215] border-t lg:border-t-0 lg:border-l border-zinc-800/90 flex flex-col"
    >
      {/* Segmented Mode Header */}
      <div className="p-3.5 border-b border-zinc-800/90 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Inspector views"
          className="grid grid-cols-2 gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg w-full"
        >
          <button
            role="tab"
            aria-selected={activeTab === 'audit'}
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Diagnostic Check
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'calibrate'}
            type="button"
            onClick={() => setActiveTab('calibrate')}
            className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'calibrate'
                ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Fine-Tune Optics
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5 overflow-y-auto flex-1">
        {/* Live Luminance & RGB Histogram */}
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="font-medium text-zinc-200">Luminance &amp; Color Histogram</span>
            <span className="font-mono-tabular">
              {diag ? `Avg Luma ${diag.meanLuminance}` : 'Analyzing...'}
            </span>
          </div>
          <div className="h-24 w-full bg-zinc-950 border border-zinc-800/90 rounded-lg p-2 flex items-end gap-0.5">
            {(diag?.histogram.luma || new Array(32).fill(20)).map((val, idx) => {
              const rVal = diag?.histogram.r[idx] ?? val;
              const bVal = diag?.histogram.b[idx] ?? val;
              return (
                <div key={idx} className="flex-1 h-full flex items-end relative">
                  <div
                    style={{ height: `${Math.max(6, val)}%` }}
                    className="w-full bg-zinc-400/50 rounded-t-xs transition-all duration-150"
                  />
                  <div
                    style={{ height: `${Math.max(4, rVal * 0.7)}%` }}
                    className="absolute bottom-0 inset-x-0 bg-amber-500/25 pointer-events-none"
                  />
                  <div
                    style={{ height: `${Math.max(4, bVal * 0.7)}%` }}
                    className="absolute bottom-0 inset-x-0 bg-blue-500/25 pointer-events-none"
                  />
                </div>
              );
            })}
          </div>
          {diag && (
            <div className="flex items-center justify-between text-xs text-zinc-400 font-mono-tabular mt-2">
              <span>Shadows Clip {diag.shadowClippingPct}%</span>
              <span aria-hidden="true">·</span>
              <span>DR {diag.dynamicRangeScore}/100</span>
              <span aria-hidden="true">·</span>
              <span>Acutance {diag.sharpnessScore}/100</span>
            </div>
          )}
        </div>

        {activeTab === 'audit' ? (
          <>
            {/* Per-Image Automated Inspection Summary */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-200">
                  01. Per-Image Inspection Check
                </h2>
                {diag && (
                  <span className="text-xs font-mono-tabular text-emerald-400">
                    {diag.qualityScoreBefore} → {diag.qualityScoreAfter} / 100
                  </span>
                )}
              </div>

              {diag ? (
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="text-zinc-400 font-medium">Detected Optical Findings:</div>
                    {diag.detectedIssues.map((issue, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-zinc-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>{issue}</span>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="text-zinc-400 font-medium">
                      One-Click Professional Corrections:
                    </div>
                    {diag.appliedFixes.map((fix, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-zinc-200">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{fix}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-400">Inspecting photo pixel buffer...</p>
              )}

              {/* Optional Gemini AI Deep Scene Calibration */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onRunGeminiAudit(photo.id)}
                  disabled={isRunningGeminiAudit}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isRunningGeminiAudit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 text-blue-400" />
                  )}
                  <span>
                    {isRunningGeminiAudit
                      ? 'Running AI Scene Colorist...'
                      : 'AI Scene & Lighting Calibration'}
                  </span>
                </button>
                {photo.aiSceneNote && (
                  <p className="mt-2 text-xs text-blue-300 bg-blue-950/30 border border-blue-900/50 rounded-lg p-2.5">
                    {photo.aiSceneNote}
                  </p>
                )}
                {geminiAuditError && (
                  <p className="mt-2 text-xs text-amber-300 bg-amber-950/30 border border-amber-900/50 rounded-lg p-2.5">
                    {geminiAuditError}
                  </p>
                )}
              </div>
            </div>

            {/* 1-Click Professional Enhancement Profiles */}
            <div className="space-y-2.5 pt-3 border-t border-zinc-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-200">
                  02. One-Click Master Profiles
                </h2>
                <span className="text-xs text-zinc-400 font-mono-tabular">
                  {targetDims.width}×{targetDims.height}
                </span>
              </div>

              <div className="space-y-1.5">
                {PRESETS.map((preset) => {
                  const isSelected = photo.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-950/40 border-blue-600/80 text-zinc-100'
                          : 'bg-zinc-900/70 border-zinc-800/90 text-zinc-300 hover:bg-zinc-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{preset.label}</span>
                        {isSelected && <Sparkles className="w-3.5 h-3.5 text-blue-400" />}
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">{preset.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          /* Manual Optical Calibration Sliders */
          <div className="space-y-4 pt-2 border-t border-zinc-800/80">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-200">
                Resolution &amp; Tonal Controls
              </h2>
              <button
                type="button"
                onClick={onResetParams}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset to Auto</span>
              </button>
            </div>

            {/* Resolution Upscale Factor Selector */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-300">Super-Resolution Upscale</span>
                <span className="font-mono-tabular text-blue-400">
                  {photo.params.upscaleFactor}x ({targetDims.width}×{targetDims.height})
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
                {([1, 2, 4] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => onUpdateParam('upscaleFactor', factor)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer font-mono-tabular ${
                      photo.params.upscaleFactor === factor
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {factor === 1 ? '1x Native' : `${factor}x Super-Res`}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            {(
              [
                {
                  key: 'whiteStudioLight',
                  label: 'Pure White Studio Light (5600K)',
                  min: 0,
                  max: 100,
                  unit: '%',
                },
                {
                  key: 'deflare',
                  label: 'Lens Flare & Glare Suppression',
                  min: 0,
                  max: 100,
                  unit: '%',
                },
                {
                  key: 'exposure',
                  label: 'Exposure Balance',
                  min: -40,
                  max: 40,
                  unit: '%',
                },
                {
                  key: 'shadows',
                  label: 'Shadow Recovery',
                  min: 0,
                  max: 95,
                  unit: '%',
                },
                {
                  key: 'highlights',
                  label: 'Highlight Roll-Off',
                  min: 0,
                  max: 90,
                  unit: '%',
                },
                {
                  key: 'contrast',
                  label: 'Dynamic Contrast',
                  min: -35,
                  max: 45,
                  unit: '%',
                },
                {
                  key: 'temperature',
                  label: 'Color Temperature (WB)',
                  min: -35,
                  max: 35,
                  unit: 'K',
                },
                {
                  key: 'tint',
                  label: 'Green / Magenta Tint',
                  min: -35,
                  max: 35,
                  unit: 'M',
                },
                {
                  key: 'vibrance',
                  label: 'Natural Vibrance',
                  min: -30,
                  max: 80,
                  unit: '%',
                },
                {
                  key: 'clarity',
                  label: 'Optical Micro-Clarity',
                  min: 0,
                  max: 85,
                  unit: '%',
                },
                {
                  key: 'denoise',
                  label: 'Shadow Chroma Denoise',
                  min: 0,
                  max: 100,
                  unit: '%',
                },
              ] as const
            ).map((ctrl) => {
              const val = photo.params[ctrl.key];
              const sliderId = `slider-${ctrl.key}`;
              return (
                <div key={ctrl.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={sliderId} className="text-zinc-300">
                      {ctrl.label}
                    </label>
                    <span className="font-mono-tabular text-zinc-400">
                      {val > 0 ? `+${val}` : val}
                      {ctrl.unit}
                    </span>
                  </div>
                  <input
                    id={sliderId}
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={val}
                    onChange={(e) => onUpdateParam(ctrl.key, Number(e.target.value))}
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
