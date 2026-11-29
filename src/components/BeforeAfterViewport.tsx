import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Download,
  SlidersHorizontal,
  Columns,
  Eye,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  FolderUp,
  Cloud,
  ZoomIn,
  ZoomOut,
  UploadCloud,
} from 'lucide-react';
import { PhotoItem } from '../types/studio';
import { calculateTargetDimensions } from '../utils/imageEngine';

export type CompareViewMode = 'split' | 'side-by-side' | 'before' | 'after';

interface BeforeAfterViewportProps {
  photo: PhotoItem;
  onEnhanceSingle: (photoId: string) => void;
  onEnhanceAlbum: () => void;
  onOpenSaveModal: (scope: 'current' | 'album') => void;
  onOpenGoogleModal: () => void;
  onTriggerDeviceUpload: (multiple: boolean) => void;
  onDropFiles?: (fileList: FileList) => void;
  isBatchEnhancing: boolean;
  totalAlbumCount: number;
  enhancedAlbumCount: number;
}

export const BeforeAfterViewport: React.FC<BeforeAfterViewportProps> = ({
  photo,
  onEnhanceSingle,
  onEnhanceAlbum,
  onOpenSaveModal,
  onOpenGoogleModal,
  onTriggerDeviceUpload,
  onDropFiles,
  isBatchEnhancing,
  totalAlbumCount,
  enhancedAlbumCount,
}) => {
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [viewMode, setViewMode] = useState<CompareViewMode>('split');
  const [zoomScale, setZoomScale] = useState<1 | 2 | 3>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const isEnhanced = photo.status === 'enhanced' && Boolean(photo.enhancedDataUrl);
  const isWorking = photo.status === 'enhancing' || photo.status === 'inspecting';

  const targetDims = calculateTargetDimensions(
    photo.nativeWidth,
    photo.nativeHeight,
    photo.params.upscaleFactor
  );

  const handlePointerMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rel = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(2, Math.min(98, Math.round(rel))));
  };

  const handleCycleZoom = () => {
    setZoomScale((prev) => {
      const next = prev === 1 ? 2 : prev === 2 ? 3 : 1;
      if (next === 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const zoomTransformStyle =
    zoomScale > 1
      ? {
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale})`,
          transformOrigin: 'center center',
        }
      : undefined;

  return (
    <section
      aria-label="Photo comparison and one-click enhancement stage"
      onDragOver={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        setIsDraggingFile(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
      className="relative flex flex-col h-full bg-[#09090B]"
    >
      {/* Drag & Drop Album Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 rounded-2xl border-2 border-dashed border-blue-500 bg-zinc-950/90 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
          <UploadCloud className="w-10 h-10 text-blue-400" />
          <p className="text-sm font-semibold text-zinc-100">
            Drop Single Photo or Full Album Here
          </p>
          <p className="text-xs text-zinc-400">
            Instant optical inspection, lighting restoration &amp; 2x/4x super-resolution
          </p>
        </div>
      )}

      {/* Workspace Toolbar: Source Import Controls, View Mode & Pixel Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#121215] border-b border-zinc-800/90">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onTriggerDeviceUpload(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800/90 hover:bg-zinc-700/80 border border-zinc-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
            <span>Upload Single Photo</span>
          </button>

          <button
            type="button"
            onClick={() => onTriggerDeviceUpload(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800/90 hover:bg-zinc-700/80 border border-zinc-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderUp className="w-3.5 h-3.5 text-zinc-400" />
            <span>Upload Device Album</span>
          </button>

          <button
            type="button"
            onClick={onOpenGoogleModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-300 bg-blue-950/50 hover:bg-blue-900/50 border border-blue-800/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5 text-blue-400" />
            <span>Google Photos &amp; Drive</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive View Mode Segmented Control */}
          <div
            role="group"
            aria-label="Comparison view mode"
            className="flex flex-wrap items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg max-w-full"
          >
            {(
              [
                { id: 'split', label: 'Split Curtain', icon: SlidersHorizontal },
                { id: 'side-by-side', label: 'Side by Side', icon: Columns },
                { id: 'before', label: 'Original', icon: Eye },
                { id: 'after', label: 'Enhanced Master', icon: Sparkles },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-zinc-800 text-zinc-100 shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {/* Pixel Loupe Zoom Control */}
          <button
            type="button"
            onClick={handleCycleZoom}
            aria-label={`Inspect detail zoom (${zoomScale}x)`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular ${
              zoomScale > 1
                ? 'bg-blue-950/60 border-blue-600 text-blue-200'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-zinc-100'
            }`}
          >
            {zoomScale > 1 ? (
              <ZoomOut className="w-3.5 h-3.5" />
            ) : (
              <ZoomIn className="w-3.5 h-3.5" />
            )}
            <span>{zoomScale === 1 ? 'Fit' : `${zoomScale}x Loupe`}</span>
          </button>
        </div>
      </div>

      {/* Main Optical Viewport */}
      <div className="relative flex-1 min-h-[420px] lg:min-h-[500px] flex flex-col items-center justify-start p-4 lg:p-5 select-none overflow-hidden bg-[#09090B]">
        {imgError ? (
          <div className="flex flex-col items-center justify-center w-full max-w-xl h-80 rounded-xl bg-zinc-900 border border-zinc-800 p-8 text-center">
            <ImageIcon className="w-10 h-10 text-zinc-500 mb-3" />
            <p className="text-sm font-medium text-zinc-200">{photo.title}</p>
            <p className="text-xs text-zinc-400 mt-1">
              {photo.nativeWidth} × {photo.nativeHeight} · Ready for Optical Enhancement
            </p>
          </div>
        ) : viewMode === 'side-by-side' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-5xl items-start">
            <div className="relative rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 flex flex-col">
              <div className="px-3.5 py-2 bg-zinc-900/95 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-400 font-mono-tabular">
                <span>Original Source</span>
                <span>
                  {photo.nativeWidth}×{photo.nativeHeight}
                </span>
              </div>
              <div className="overflow-hidden bg-zinc-950">
                <img
                  src={photo.originalUrl}
                  alt={`Original ${photo.title}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  style={zoomTransformStyle}
                  className="w-full h-[340px] lg:h-[440px] object-contain bg-zinc-950 transition-transform duration-150"
                />
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 flex flex-col">
              <div className="px-3.5 py-2 bg-zinc-900/95 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-200 font-mono-tabular">
                <span>
                  {isEnhanced
                    ? `Enhanced Master (${photo.params.upscaleFactor}x)`
                    : 'Preview Pending Enhancement'}
                </span>
                <span>
                  {targetDims.width}×{targetDims.height} · {targetDims.megapixels}
                </span>
              </div>
              <div className="overflow-hidden bg-zinc-950">
                <img
                  src={photo.enhancedDataUrl || photo.originalUrl}
                  alt={`Enhanced ${photo.title}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  style={zoomTransformStyle}
                  className="w-full h-[340px] lg:h-[440px] object-contain bg-zinc-950 transition-transform duration-150"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-5xl flex-1 flex flex-col rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 shadow-xl">
            {/* Dedicated Frame Header Bar for Original vs Enhanced Telemetry */}
            <div className="px-4 py-2.5 bg-zinc-900/95 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-200">
              <div className="flex items-center gap-2 font-mono-tabular">
                <span className="font-semibold text-zinc-100">Before (Original)</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-zinc-300">
                  {photo.nativeWidth}×{photo.nativeHeight}
                </span>
                {photo.diagnostics && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-zinc-400">
                      Optical Score {photo.diagnostics.qualityScoreBefore}/100
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 font-mono-tabular">
                <span className="font-semibold text-blue-400">
                  {isEnhanced
                    ? `After (Enhanced ${photo.params.upscaleFactor}x Master)`
                    : 'Target Enhanced Output'}
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-zinc-200">
                  {targetDims.width}×{targetDims.height} ({targetDims.megapixels})
                </span>
                {photo.diagnostics && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-emerald-400 font-semibold">
                      Score {photo.diagnostics.qualityScoreAfter}/100
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Interactive Split / Zoom Canvas Surface */}
            <div
              ref={containerRef}
              onPointerDown={(e) => {
                if (zoomScale > 1 && viewMode !== 'split') {
                  panStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    origX: panOffset.x,
                    origY: panOffset.y,
                  };
                  return;
                }
                if (viewMode !== 'split') return;
                isDraggingRef.current = true;
                handlePointerMove(e.clientX);
              }}
              onPointerMove={(e) => {
                if (panStartRef.current && zoomScale > 1 && viewMode !== 'split') {
                  setPanOffset({
                    x: panStartRef.current.origX + (e.clientX - panStartRef.current.x),
                    y: panStartRef.current.origY + (e.clientY - panStartRef.current.y),
                  });
                  return;
                }
                if (!isDraggingRef.current || viewMode !== 'split') return;
                handlePointerMove(e.clientX);
              }}
              onPointerUp={() => {
                isDraggingRef.current = false;
                panStartRef.current = null;
              }}
              onPointerLeave={() => {
                isDraggingRef.current = false;
                panStartRef.current = null;
              }}
              className={`relative flex-1 min-h-[360px] lg:min-h-[450px] w-full bg-[#0C0C0F] overflow-hidden ${
                viewMode === 'split'
                  ? 'cursor-ew-resize'
                  : zoomScale > 1
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-default'
              }`}
            >
              {/* Base Layer: Enhanced Master (or Original if not enhanced yet) */}
              <img
                src={
                  viewMode === 'before'
                    ? photo.originalUrl
                    : photo.enhancedDataUrl || photo.originalUrl
                }
                alt={`Enhanced view of ${photo.title}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                style={zoomTransformStyle}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none transition-transform duration-150"
              />

              {/* Top Clipped Layer: Original Before Image (only in Split Curtain mode) */}
              {viewMode === 'split' && (
                <div
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <img
                    src={photo.originalUrl}
                    alt={`Original before view of ${photo.title}`}
                    referrerPolicy="no-referrer"
                    style={zoomTransformStyle}
                    className="w-full h-full object-contain transition-transform duration-150"
                  />
                </div>
              )}

              {/* Split Curtain Divider Line & Handle */}
              {viewMode === 'split' && (
                <div
                  style={{ left: `${splitPercent}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-white/90 shadow-md pointer-events-none"
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-zinc-900/95 border border-zinc-300 text-zinc-100 flex items-center justify-center shadow-lg">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </div>
                </div>
              )}

              {/* Processing Overlay when enhancing */}
              {isWorking && (
                <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-zinc-100 z-10">
                  <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
                  <p className="text-sm font-medium">
                    {photo.status === 'inspecting'
                      ? 'Inspecting Lighting, Color Cast & Resolution...'
                      : 'Applying Super-Resolution Upscale & Dynamic Range Recovery...'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action & Split Control Bar */}
      <div className="px-5 py-3.5 bg-[#121215] border-t border-zinc-800/90 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Active Photo Title & EXIF Metadata */}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-zinc-100 truncate">{photo.title}</h1>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="text-xs text-zinc-400 font-mono-tabular whitespace-nowrap">
              {photo.albumName}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono-tabular mt-0.5">
            <span>{photo.exifSummary}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isEnhanced
                ? `Enhanced (${targetDims.width}×${targetDims.height})`
                : 'Awaiting 1-Click Master Enhancement'}
            </span>
            {photo.savedToGoogleCloud && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">Synced to Google Gallery</span>
              </>
            )}
            {photo.savedToDeviceCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-400">Saved to Device</span>
              </>
            )}
          </div>
        </div>

        {/* Center: Accessible Split Slider */}
        {viewMode === 'split' && (
          <div className="hidden xl:flex items-center gap-2.5 text-xs text-zinc-400">
            <label htmlFor="split-range-slider" className="whitespace-nowrap">
              Before / After Curtain
            </label>
            <input
              id="split-range-slider"
              type="range"
              min={5}
              max={95}
              value={splitPercent}
              onChange={(e) => setSplitPercent(Number(e.target.value))}
              className="w-28 accent-blue-500 cursor-pointer"
            />
            <span className="font-mono-tabular w-9 text-right">{splitPercent}%</span>
          </div>
        )}

        {/* Right: Primary One-Click Enhance & Save to Gallery Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onEnhanceSingle(photo.id)}
            disabled={isWorking || isBatchEnhancing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isWorking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isEnhanced ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{isEnhanced ? 'Re-Apply 1-Click Pro Enhance' : '1-Click Pro Enhance'}</span>
          </button>

          {totalAlbumCount > 1 && (
            <button
              type="button"
              onClick={onEnhanceAlbum}
              disabled={isWorking || isBatchEnhancing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                Enhance Album ({enhancedAlbumCount}/{totalAlbumCount})
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenSaveModal('current')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save to Gallery</span>
          </button>
        </div>
      </div>
    </section>
  );
};
