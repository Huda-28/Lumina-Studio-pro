import React from 'react';
import { CheckCircle2, Sparkles, Download } from 'lucide-react';
import { PhotoItem } from '../types/studio';
import { calculateTargetDimensions } from '../utils/imageEngine';

interface BatchAuditSectionProps {
  photos: PhotoItem[];
  selectedPhotoId: string;
  onSelectPhoto: (id: string) => void;
  onEnhanceSingle: (id: string) => void;
  onEnhanceAll: () => void;
  onOpenSaveModal: (scope: 'current' | 'album') => void;
  isBatchEnhancing: boolean;
}

export const BatchAuditSection: React.FC<BatchAuditSectionProps> = ({
  photos,
  selectedPhotoId,
  onSelectPhoto,
  onEnhanceSingle,
  onEnhanceAll,
  onOpenSaveModal,
  isBatchEnhancing,
}) => {
  return (
    <section
      aria-label="Batch album diagnostic audit table"
      className="bg-[#09090B] border-t border-zinc-800/90 px-6 py-6"
    >
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100 font-display">
              Per-Image Album Diagnostic Audit
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Automated per-frame inspection of resolution scaling, shadow clipping, color balance,
              and gallery sync status
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onEnhanceAll}
              disabled={isBatchEnhancing || photos.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Enhance All Pending Photos</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSaveModal('album')}
              disabled={photos.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save Album to Gallery</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#121215]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 bg-zinc-900/60">
                <th className="py-3 px-4 font-medium">Photo Frame</th>
                <th className="py-3 px-4 font-medium">Detected Lighting &amp; Color Findings</th>
                <th className="py-3 px-4 font-medium text-right">Input Resolution</th>
                <th className="py-3 px-4 font-medium text-right">Enhanced Output</th>
                <th className="py-3 px-4 font-medium text-right">Optical Score</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {photos.map((photo) => {
                const isSelected = photo.id === selectedPhotoId;
                const isEnhanced = photo.status === 'enhanced';
                const dims = calculateTargetDimensions(
                  photo.nativeWidth,
                  photo.nativeHeight,
                  photo.params.upscaleFactor
                );
                const diag = photo.diagnostics;

                return (
                  <tr
                    key={photo.id}
                    onClick={() => onSelectPhoto(photo.id)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-950/25' : 'hover:bg-zinc-900/60'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-100">{photo.title}</div>
                      <div className="text-zinc-400 font-mono-tabular mt-0.5">
                        {photo.albumName} · {photo.source}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-zinc-300">
                      {diag ? (
                        <div>
                          <div>{diag.detectedIssues.join(' · ')}</div>
                          <div className="text-zinc-400 mt-0.5">
                            Fix: {diag.appliedFixes.slice(0, 2).join(' · ')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-zinc-500">Analyzing frame...</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-zinc-400 whitespace-nowrap">
                      {photo.nativeWidth}×{photo.nativeHeight}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-zinc-200 whitespace-nowrap">
                      {dims.width}×{dims.height} ({dims.megapixels})
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap">
                      {diag ? (
                        <span className={isEnhanced ? 'text-emerald-400 font-semibold' : 'text-zinc-300'}>
                          {diag.qualityScoreBefore} → {diag.qualityScoreAfter} / 100
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEnhanceSingle(photo.id);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          isEnhanced
                            ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-800/60'
                            : 'bg-blue-600 text-white hover:bg-blue-500'
                        }`}
                      >
                        {isEnhanced ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Enhanced</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Enhance</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
