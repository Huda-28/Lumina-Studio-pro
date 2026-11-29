import React from 'react';
import {
  CheckCircle2,
  Sparkles,
  Loader2,
  FolderPlus,
  Cloud,
  Download,
  Trash2,
} from 'lucide-react';
import { PhotoItem } from '../types/studio';
import { calculateTargetDimensions } from '../utils/imageEngine';

export type AlbumFilterMode = 'all' | 'needs-enhancement' | 'enhanced';

interface AlbumQueueStripProps {
  photos: PhotoItem[];
  selectedPhotoId: string;
  onSelectPhoto: (id: string) => void;
  onEnhanceSingle: (id: string) => void;
  onEnhanceAll: () => void;
  onRemovePhoto: (id: string) => void;
  onTriggerUpload: (multiple: boolean) => void;
  onOpenGooglePhotos: () => void;
  onOpenBatchSave: () => void;
  filterMode: AlbumFilterMode;
  onChangeFilterMode: (mode: AlbumFilterMode) => void;
  isBatchEnhancing: boolean;
  expandedView?: boolean;
}

export const AlbumQueueStrip: React.FC<AlbumQueueStripProps> = ({
  photos,
  selectedPhotoId,
  onSelectPhoto,
  onEnhanceSingle,
  onEnhanceAll,
  onRemovePhoto,
  onTriggerUpload,
  onOpenGooglePhotos,
  onOpenBatchSave,
  filterMode,
  onChangeFilterMode,
  isBatchEnhancing,
  expandedView = false,
}) => {
  const filteredPhotos = photos.filter((p) => {
    if (filterMode === 'enhanced') return p.status === 'enhanced';
    if (filterMode === 'needs-enhancement') return p.status !== 'enhanced';
    return true;
  });

  const enhancedCount = photos.filter((p) => p.status === 'enhanced').length;

  return (
    <section
      aria-label="Album photo inspection queue"
      className="bg-[#121215] border-t border-zinc-800/90 px-5 py-4"
    >
      {/* Header Row: Album Stats, Filter Tabs, and Batch Save Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-semibold text-zinc-100 font-display">
            Album Inspection Queue
          </h2>
          <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono-tabular">
            <span>{photos.length} Photos Checked</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">{enhancedCount} Enhanced</span>
            <span aria-hidden="true">·</span>
            <span>{photos.length - enhancedCount} Pending</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Interactive Filter Segmented Controls */}
          <div
            role="group"
            aria-label="Filter album photos by enhancement state"
            className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg"
          >
            {(
              [
                { id: 'all', label: `All (${photos.length})` },
                {
                  id: 'needs-enhancement',
                  label: `Needs Enhance (${photos.length - enhancedCount})`,
                },
                { id: 'enhanced', label: `Enhanced (${enhancedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFilterMode(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onEnhanceAll}
            disabled={isBatchEnhancing || photos.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isBatchEnhancing ? 'Checking & Enhancing Album...' : '1-Click Enhance Album'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBatchSave}
            disabled={photos.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-900 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save Album to Gallery</span>
          </button>
        </div>
      </div>

      {/* Photo Cards Grid / Filmstrip */}
      {filteredPhotos.length === 0 ? (
        <div className="p-8 rounded-xl bg-zinc-900/50 border border-zinc-800 text-center space-y-3">
          <p className="text-sm text-zinc-300">
            No photos match the current filter ({filterMode}).
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onChangeFilterMode('all')}
              className="px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
            >
              Show All Album Photos
            </button>
            <button
              type="button"
              onClick={() => onTriggerUpload(true)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
            >
              Add Device Album
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            expandedView
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-5'
          }`}
        >
          {filteredPhotos.map((item) => {
            const isSelected = item.id === selectedPhotoId;
            const isEnhanced = item.status === 'enhanced';
            const isBusy = item.status === 'enhancing' || item.status === 'inspecting';
            const targetDims = calculateTargetDimensions(
              item.nativeWidth,
              item.nativeHeight,
              item.params.upscaleFactor
            );

            return (
              <div
                key={item.id}
                onClick={() => onSelectPhoto(item.id)}
                className={`group relative rounded-xl border transition-all overflow-hidden flex flex-col cursor-pointer ${
                  isSelected
                    ? 'bg-zinc-900 border-blue-500 ring-1 ring-blue-500/40'
                    : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                {/* Thumbnail Preview */}
                <div className="relative h-32 w-full bg-zinc-950 overflow-hidden">
                  <img
                    src={item.enhancedDataUrl || item.originalUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

                  {/* Top Right Delete Action (only if > 1 photo) */}
                  {photos.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${item.title} from album`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePhoto(item.id);
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-md bg-black/60 text-zinc-300 hover:text-white hover:bg-red-600/80 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Bottom Scrim Status text */}
                  <div className="absolute bottom-2 inset-x-2.5 flex items-center justify-between text-xs font-mono-tabular">
                    {isBusy ? (
                      <span className="inline-flex items-center gap-1 text-blue-300">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Enhancing...</span>
                      </span>
                    ) : isEnhanced ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Enhanced {item.params.upscaleFactor}x</span>
                      </span>
                    ) : (
                      <span className="text-amber-300">Needs Enhancement</span>
                    )}
                    <span className="text-zinc-300">
                      {targetDims.width}×{targetDims.height}
                    </span>
                  </div>
                </div>

                {/* Card Details & Per-Image Audit Check */}
                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                      {item.diagnostics
                        ? item.diagnostics.detectedIssues[0]
                        : 'Checking lighting & resolution...'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs">
                    <span className="font-mono-tabular text-zinc-400">
                      {item.diagnostics
                        ? `Score ${item.diagnostics.qualityScoreBefore} → ${item.diagnostics.qualityScoreAfter}`
                        : item.source}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEnhanceSingle(item.id);
                      }}
                      disabled={isBusy}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
                    >
                      {isEnhanced ? 'Re-Enhance' : '1-Click Fix'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Quick Add Photo / Album Tile */}
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-3 flex flex-col items-center justify-center gap-2 min-h-[180px]">
            <button
              type="button"
              onClick={() => onTriggerUpload(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-blue-400" />
              <span>Add Device Photos / Album</span>
            </button>
            <button
              type="button"
              onClick={onOpenGooglePhotos}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-300 hover:text-blue-200 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Import from Google Photos</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
