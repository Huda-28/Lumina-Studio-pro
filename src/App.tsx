/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { User } from 'firebase/auth';
import { TopBar, StudioSection } from './components/TopBar';
import { BeforeAfterViewport } from './components/BeforeAfterViewport';
import { InspectorPanel } from './components/InspectorPanel';
import { AlbumQueueStrip, AlbumFilterMode } from './components/AlbumQueueStrip';
import { BatchAuditSection } from './components/BatchAuditSection';
import { GoogleLibraryModal, SaveGalleryModal } from './components/GooglePhotosModal';
import { DriveFolderItem, DriveMediaItem, PhotoItem } from './types/studio';
import { INITIAL_SAMPLE_ALBUM } from './utils/sampleAlbum';
import {
  ExportImageFormat,
  inspectPhotoUrl,
  processEnhancedPhotoUrl,
} from './utils/canvasProcessor';
import { buildZipArchive, dataUrlToUint8Array } from './utils/zipBuilder';
import {
  computeOptimalEnhancement,
  DEFAULT_ENHANCEMENT_PARAMS,
  EnhancementParams,
  EnhancementPreset,
} from './utils/imageEngine';
import {
  downloadDrivePhotoDataUrl,
  googleSignIn,
  initAuth,
  listGooglePhotosAndAlbums,
  logoutGoogle,
  uploadEnhancedPhotoToGoogleGallery,
} from './services/googleDriveService';

export default function App() {
  const [photos, setPhotos] = useState<PhotoItem[]>(INITIAL_SAMPLE_ALBUM);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>(INITIAL_SAMPLE_ALBUM[0].id);
  const [activeSection, setActiveSection] = useState<StudioSection>('workspace');
  const [filterMode, setFilterMode] = useState<AlbumFilterMode>('all');
  const [isBatchEnhancing, setIsBatchEnhancing] = useState<boolean>(false);

  // Gemini AI Colorist Audit state
  const [isRunningGeminiAudit, setIsRunningGeminiAudit] = useState<boolean>(false);
  const [geminiAuditError, setGeminiAuditError] = useState<string | null>(null);

  // Google Workspace / Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [drivePhotos, setDrivePhotos] = useState<DriveMediaItem[]>([]);
  const [driveAlbums, setDriveAlbums] = useState<DriveFolderItem[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState<boolean>(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [isImportingDrive, setIsImportingDrive] = useState<boolean>(false);

  // Modals state
  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState<boolean>(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [saveModalScope, setSaveModalScope] = useState<'current' | 'album'>('current');
  const [isSavingCloud, setIsSavingCloud] = useState<boolean>(false);
  const [saveStatusMessage, setSaveStatusMessage] = useState<string | null>(null);

  // Hidden File Inputs for Single Photo & Album/Multiple Photo Upload
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);
  const albumFileInputRef = useRef<HTMLInputElement | null>(null);

  // Initialize Firebase Auth Listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Automatically inspect any uninspected photos in the album when loaded or added
  useEffect(() => {
    let cancelled = false;

    async function inspectPendingPhotos() {
      const uninspected = photos.filter((p) => p.status === 'uninspected');
      if (uninspected.length === 0) return;

      for (const item of uninspected) {
        if (cancelled) break;
        try {
          const { diagnostics, nativeWidth, nativeHeight } = await inspectPhotoUrl(
            item.originalUrl
          );
          if (cancelled) break;

          setPhotos((prev) =>
            prev.map((p) =>
              p.id === item.id
                ? {
                    ...p,
                    nativeWidth,
                    nativeHeight,
                    diagnostics,
                    params: diagnostics.recommendedParams,
                    status: p.status === 'enhanced' ? 'enhanced' : 'needs-enhancement',
                  }
                : p
            )
          );
        } catch (err) {
          console.error('Failed to inspect photo:', item.title, err);
        }
      }
    }

    inspectPendingPhotos();
    return () => {
      cancelled = true;
    };
  }, [photos]);

  const activePhoto = photos.find((p) => p.id === selectedPhotoId) || photos[0];
  const enhancedCount = photos.filter((p) => p.status === 'enhanced').length;

  // Arrow-key navigation between album frames
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isGoogleModalOpen || isSaveModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (photos.length <= 1) return;

      const idx = photos.findIndex((p) => p.id === selectedPhotoId);
      if (idx === -1) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedPhotoId(photos[(idx + 1) % photos.length].id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedPhotoId(photos[(idx - 1 + photos.length) % photos.length].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photos, selectedPhotoId, isGoogleModalOpen, isSaveModalOpen]);

  // One-Click Enhance a Single Photo
  const handleEnhanceSingle = useCallback(
    async (photoId: string, overrideParams?: EnhancementParams, overridePreset?: EnhancementPreset) => {
      const target = photos.find((p) => p.id === photoId);
      if (!target) return;

      setPhotos((prev) =>
        prev.map((p) => (p.id === photoId ? { ...p, status: 'enhancing' } : p))
      );

      try {
        let diag = target.diagnostics;
        let nativeW = target.nativeWidth;
        let nativeH = target.nativeHeight;

        if (!diag) {
          const inspected = await inspectPhotoUrl(target.originalUrl);
          diag = inspected.diagnostics;
          nativeW = inspected.nativeWidth;
          nativeH = inspected.nativeHeight;
        }

        const paramsToUse = overrideParams || target.params || diag.recommendedParams;
        const enhancedDataUrl = await processEnhancedPhotoUrl(target.originalUrl, paramsToUse);

        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photoId
              ? {
                  ...p,
                  nativeWidth: nativeW,
                  nativeHeight: nativeH,
                  diagnostics: diag,
                  params: paramsToUse,
                  preset: overridePreset || p.preset,
                  enhancedDataUrl,
                  status: 'enhanced',
                }
              : p
          )
        );
      } catch (err) {
        console.error('Enhancement failed:', err);
        setPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? { ...p, status: 'needs-enhancement' } : p))
        );
      }
    },
    [photos]
  );

  // One-Click Check & Enhance Entire Album
  const handleEnhanceEntireAlbum = useCallback(async () => {
    if (isBatchEnhancing || photos.length === 0) return;
    setIsBatchEnhancing(true);

    try {
      for (const item of photos) {
        setSelectedPhotoId(item.id);
        setPhotos((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, status: 'enhancing' } : p))
        );

        let diag = item.diagnostics;
        let nativeW = item.nativeWidth;
        let nativeH = item.nativeHeight;

        if (!diag) {
          const inspected = await inspectPhotoUrl(item.originalUrl);
          diag = inspected.diagnostics;
          nativeW = inspected.nativeWidth;
          nativeH = inspected.nativeHeight;
        }

        const optimalParams = computeOptimalEnhancement(diag, item.preset);
        const enhancedDataUrl = await processEnhancedPhotoUrl(item.originalUrl, optimalParams);

        setPhotos((prev) =>
          prev.map((p) =>
            p.id === item.id
              ? {
                  ...p,
                  nativeWidth: nativeW,
                  nativeHeight: nativeH,
                  diagnostics: diag,
                  params: optimalParams,
                  enhancedDataUrl,
                  status: 'enhanced',
                }
              : p
          )
        );
      }
    } catch (err) {
      console.error('Batch enhancement error:', err);
    } finally {
      setIsBatchEnhancing(false);
    }
  }, [isBatchEnhancing, photos]);

  // Preset Selection on Active Photo
  const handleSelectPreset = async (preset: EnhancementPreset) => {
    if (!activePhoto) return;
    const diag = activePhoto.diagnostics;
    const nextParams = diag
      ? computeOptimalEnhancement(diag, preset)
      : { ...DEFAULT_ENHANCEMENT_PARAMS };

    await handleEnhanceSingle(activePhoto.id, nextParams, preset);
  };

  // Manual Parameter Slider Update on Active Photo
  const handleUpdateParam = async <K extends keyof EnhancementParams>(
    key: K,
    value: EnhancementParams[K]
  ) => {
    if (!activePhoto) return;
    const nextParams: EnhancementParams = {
      ...activePhoto.params,
      [key]: value,
    };

    setPhotos((prev) =>
      prev.map((p) => (p.id === activePhoto.id ? { ...p, params: nextParams } : p))
    );

    try {
      const enhancedDataUrl = await processEnhancedPhotoUrl(activePhoto.originalUrl, nextParams);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === activePhoto.id
            ? { ...p, params: nextParams, enhancedDataUrl, status: 'enhanced' }
            : p
        )
      );
    } catch (err) {
      console.error('Failed to update parameter live:', err);
    }
  };

  const handleResetParams = async () => {
    if (!activePhoto) return;
    const baseParams = activePhoto.diagnostics
      ? activePhoto.diagnostics.recommendedParams
      : { ...DEFAULT_ENHANCEMENT_PARAMS };
    await handleEnhanceSingle(activePhoto.id, baseParams, 'auto-pro');
  };

  // Optional Server-Side Gemini Vision Scene Calibration
  const handleRunGeminiAudit = async (photoId: string) => {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;

    setIsRunningGeminiAudit(true);
    setGeminiAuditError(null);

    try {
      // Ensure we have a base64 representation of the image
      const dataUrl =
        target.enhancedDataUrl ||
        (await processEnhancedPhotoUrl(target.originalUrl, {
          ...DEFAULT_ENHANCEMENT_PARAMS,
          upscaleFactor: 1,
        }));

      const res = await fetch('/api/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          fileName: target.title,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini scene analysis unavailable.');
      }

      const aiParams: EnhancementParams = {
        upscaleFactor: target.params.upscaleFactor || 2,
        whiteStudioLight: data.recommendedWhiteStudioLight ?? target.params.whiteStudioLight ?? 85,
        exposure: data.recommendedExposure ?? target.params.exposure,
        shadows: data.recommendedShadows ?? target.params.shadows,
        highlights: data.recommendedHighlights ?? target.params.highlights,
        deflare: data.recommendedDeflare ?? target.params.deflare,
        contrast: data.recommendedContrast ?? target.params.contrast,
        temperature: data.recommendedTemperature ?? target.params.temperature,
        tint: data.recommendedTint ?? target.params.tint ?? 0,
        vibrance: data.recommendedVibrance ?? target.params.vibrance,
        clarity: data.recommendedClarity ?? target.params.clarity,
        denoise: data.recommendedDenoise ?? target.params.denoise ?? 45,
      };

      const enhancedDataUrl = await processEnhancedPhotoUrl(target.originalUrl, aiParams);

      setPhotos((prev) =>
        prev.map((p) =>
          p.id === photoId
            ? {
                ...p,
                params: aiParams,
                enhancedDataUrl,
                status: 'enhanced',
                aiSceneNote: `${data.sceneCategory}: ${data.lightingDiagnosis}`,
              }
            : p
        )
      );
    } catch (err: any) {
      setGeminiAuditError(err?.message || 'Could not reach AI Scene Colorist endpoint.');
    } finally {
      setIsRunningGeminiAudit(false);
    }
  };

  // Device Single Photo or Album File Upload Handler
  const handleFilesSelected = async (fileList: FileList | null, isAlbumBatch: boolean) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const albumLabel =
      isAlbumBatch && files.length > 1
        ? `Device Album (${files.length} Photos)`
        : 'On-Device Gallery';

    const readAsDataUrl = (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });

    const newItems: PhotoItem[] = [];
    for (const file of files) {
      const dataUrl = await readAsDataUrl(file);
      newItems.push({
        id: `device-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name,
        albumName: albumLabel,
        source: 'device-upload',
        originalUrl: dataUrl,
        nativeWidth: 1600,
        nativeHeight: 1200,
        exifSummary: `Device Upload · ${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        status: 'uninspected',
        preset: 'auto-pro',
        params: { ...DEFAULT_ENHANCEMENT_PARAMS },
        savedToDeviceCount: 0,
        savedToGoogleCloud: false,
      });
    }

    setPhotos((prev) => [...newItems, ...prev]);
    setSelectedPhotoId(newItems[0].id);
  };

  const handleRemovePhoto = (photoId: string) => {
    setPhotos((prev) => {
      const remaining = prev.filter((p) => p.id !== photoId);
      if (remaining.length > 0 && selectedPhotoId === photoId) {
        setSelectedPhotoId(remaining[0].id);
      }
      return remaining;
    });
  };

  // Google Photos & Drive Library Handlers
  const handleRefreshDrive = useCallback(async (folderId?: string) => {
    setIsLoadingDrive(true);
    setDriveError(null);
    try {
      const { photos: cloudPhotos, albums: cloudAlbums } =
        await listGooglePhotosAndAlbums(folderId);
      setDrivePhotos(cloudPhotos);
      if (!folderId) {
        setDriveAlbums(cloudAlbums);
      }
    } catch (err: any) {
      if (err?.message === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setDriveError(err?.message || 'Failed to load Google Photos & Drive library.');
      }
    } finally {
      setIsLoadingDrive(false);
    }
  }, []);

  const handleGoogleSignIn = async (minimalScopeOnly?: boolean) => {
    setIsSigningIn(true);
    setDriveError(null);
    try {
      const result = await googleSignIn({ minimalScopeOnly });
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        await handleRefreshDrive();
      } else {
        setDriveError(
          'Sign-in popup was closed before completing login. If Google showed Error 403 (access_denied), add your email to Test Users using the link below, or upload your photos/album directly from your device.'
        );
      }
    } catch (err: any) {
      setDriveError(
        err?.message ||
          'Google sign-in returned Error 403 (access_denied). Add your email to Test Users in the Google Cloud OAuth Consent Screen or use Device Album upload.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setUser(null);
    setNeedsAuth(true);
    setDrivePhotos([]);
    setDriveAlbums([]);
  };

  const handleImportDriveItems = async (items: DriveMediaItem[], albumName: string) => {
    if (items.length === 0) return;
    setIsImportingDrive(true);
    setDriveError(null);

    try {
      const imported: PhotoItem[] = [];
      for (const item of items) {
        const dataUrl = await downloadDrivePhotoDataUrl(item.id);
        const w = item.imageMediaMetadata?.width || 1600;
        const h = item.imageMediaMetadata?.height || 1200;
        const cam = item.imageMediaMetadata?.cameraModel || 'Google Photos Cloud';

        imported.push({
          id: `gdrive-${item.id}-${Date.now()}`,
          driveFileId: item.id,
          title: item.name,
          albumName: albumName || 'Google Photos Album',
          source: 'google-photos',
          originalUrl: dataUrl,
          nativeWidth: w,
          nativeHeight: h,
          exifSummary: `${cam} · Cloud Original`,
          status: 'uninspected',
          preset: 'auto-pro',
          params: { ...DEFAULT_ENHANCEMENT_PARAMS },
          savedToDeviceCount: 0,
          savedToGoogleCloud: false,
        });
      }

      setPhotos((prev) => [...imported, ...prev]);
      setSelectedPhotoId(imported[0].id);
      setIsGoogleModalOpen(false);
    } catch (err: any) {
      if (err?.message === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setDriveError(err?.message || 'Failed to import selected Google Photos.');
      }
    } finally {
      setIsImportingDrive(false);
    }
  };

  // Save Improved Versions to On-Device Gallery
  const handleSaveToDevice = async (
    photosToSave: PhotoItem[],
    format: ExportImageFormat = 'image/jpeg'
  ) => {
    setSaveStatusMessage(null);
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';

    for (const item of photosToSave) {
      const dataUrl =
        format === 'image/jpeg' && item.enhancedDataUrl
          ? item.enhancedDataUrl
          : await processEnhancedPhotoUrl(item.originalUrl, item.params, format);

      const cleanTitle = item.title.replace(/\.(RAW|jpg|jpeg|png|webp)$/i, '');
      const fileName = `${cleanTitle}_Enhanced_${item.params.upscaleFactor}x.${ext}`;

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setPhotos((prev) =>
        prev.map((p) =>
          p.id === item.id
            ? {
                ...p,
                enhancedDataUrl: format === 'image/jpeg' ? dataUrl : p.enhancedDataUrl || dataUrl,
                status: 'enhanced',
                savedToDeviceCount: p.savedToDeviceCount + 1,
                lastSavedAt: new Date().toLocaleTimeString(),
              }
            : p
        )
      );
    }

    setSaveStatusMessage(
      `Saved ${photosToSave.length} enhanced high-resolution photo(s) (${ext.toUpperCase()}) to your device gallery.`
    );
  };

  // Bundle Entire Enhanced Album into a Single ZIP Archive
  const handleSaveAlbumZip = async (
    photosToSave: PhotoItem[],
    format: ExportImageFormat = 'image/jpeg'
  ) => {
    setSaveStatusMessage(null);
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    const entries: { fileName: string; data: Uint8Array }[] = [];

    for (const item of photosToSave) {
      const dataUrl =
        format === 'image/jpeg' && item.enhancedDataUrl
          ? item.enhancedDataUrl
          : await processEnhancedPhotoUrl(item.originalUrl, item.params, format);

      const cleanTitle = item.title.replace(/\.(RAW|jpg|jpeg|png|webp)$/i, '');
      const fileName = `${cleanTitle}_Enhanced_${item.params.upscaleFactor}x.${ext}`;
      const bytes = await dataUrlToUint8Array(dataUrl);
      entries.push({ fileName, data: bytes });
    }

    const zipBytes = buildZipArchive(entries);
    const zipBlob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
    const zipUrl = URL.createObjectURL(zipBlob);
    const link = document.createElement('a');
    link.href = zipUrl;
    link.download = `Lumina_Studio_Enhanced_Album_${entries.length}_Photos.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(zipUrl), 1500);

    const savedIds = new Set(photosToSave.map((p) => p.id));
    setPhotos((prev) =>
      prev.map((p) =>
        savedIds.has(p.id)
          ? {
              ...p,
              status: 'enhanced',
              savedToDeviceCount: p.savedToDeviceCount + 1,
              lastSavedAt: new Date().toLocaleTimeString(),
            }
          : p
      )
    );

    setSaveStatusMessage(
      `Exported ${entries.length} enhanced master photos (${ext.toUpperCase()}) in a single ZIP archive.`
    );
  };

  // Save Improved Versions Back to Google Photos / Drive Gallery
  const handleSaveToGoogleCloud = async (
    photosToSave: PhotoItem[],
    writeMode: 'create-new' | 'overwrite'
  ) => {
    setIsSavingCloud(true);
    setSaveStatusMessage(null);

    try {
      for (const item of photosToSave) {
        let dataUrl = item.enhancedDataUrl;
        if (!dataUrl) {
          dataUrl = await processEnhancedPhotoUrl(item.originalUrl, item.params);
        }

        const cleanTitle = item.title.replace(/\.(RAW|jpg|jpeg|png)$/i, '');
        const fileName = `${cleanTitle}_Enhanced_${item.params.upscaleFactor}x.jpg`;

        await uploadEnhancedPhotoToGoogleGallery({
          fileName,
          dataUrl,
          overwriteFileId: writeMode === 'overwrite' ? item.driveFileId : undefined,
        });

        setPhotos((prev) =>
          prev.map((p) =>
            p.id === item.id
              ? {
                  ...p,
                  enhancedDataUrl: dataUrl,
                  status: 'enhanced',
                  savedToGoogleCloud: true,
                  lastSavedAt: new Date().toLocaleTimeString(),
                }
              : p
          )
        );
      }

      setSaveStatusMessage(
        `Successfully synced ${photosToSave.length} enhanced master photo(s) back to your Google Gallery.`
      );
    } catch (err: any) {
      if (err?.message === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        setSaveStatusMessage(err?.message || 'Error saving enhanced photos to Google Gallery.');
      }
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleSelectTopNav = (section: StudioSection) => {
    setActiveSection(section);
    if (section === 'export-gallery') {
      setSaveModalScope('album');
      setSaveStatusMessage(null);
      setIsSaveModalOpen(true);
      return;
    }
    const el = document.getElementById(section);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#09090B] text-zinc-100">
      {/* Hidden File Inputs for Single Photo & Multiple Album Upload */}
      <input
        ref={singleFileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload single photo from device"
        onChange={(e) => {
          handleFilesSelected(e.target.files, false);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={albumFileInputRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="Upload photo album from device"
        onChange={(e) => {
          handleFilesSelected(e.target.files, true);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Strict 3-Zone Top Bar */}
      <TopBar
        activeSection={activeSection}
        onSelectSection={handleSelectTopNav}
        onEnhanceAll={handleEnhanceEntireAlbum}
        isBatchEnhancing={isBatchEnhancing}
        totalPhotos={photos.length}
        enhancedCount={enhancedCount}
      />

      {/* Main Studio Workspace Split: Optical Before/After Stage + Right Diagnostic & Tuning Drawer */}
      <main id="workspace" className="flex-1 flex flex-col">
        {activePhoto && (
          <div className="flex flex-col lg:flex-row flex-1">
            <div className="flex-1 min-w-0">
              <BeforeAfterViewport
                photo={activePhoto}
                onEnhanceSingle={(id) => handleEnhanceSingle(id)}
                onEnhanceAlbum={handleEnhanceEntireAlbum}
                onOpenSaveModal={(scope) => {
                  setSaveModalScope(scope);
                  setSaveStatusMessage(null);
                  setIsSaveModalOpen(true);
                }}
                onOpenGoogleModal={() => {
                  setIsGoogleModalOpen(true);
                  if (!needsAuth && user) {
                    handleRefreshDrive();
                  }
                }}
                onTriggerDeviceUpload={(multiple) => {
                  if (multiple) {
                    albumFileInputRef.current?.click();
                  } else {
                    singleFileInputRef.current?.click();
                  }
                }}
                onDropFiles={(files) => handleFilesSelected(files, files.length > 1)}
                isBatchEnhancing={isBatchEnhancing}
                totalAlbumCount={photos.length}
                enhancedAlbumCount={enhancedCount}
              />
            </div>

            <InspectorPanel
              photo={activePhoto}
              onSelectPreset={handleSelectPreset}
              onUpdateParam={handleUpdateParam}
              onResetParams={handleResetParams}
              onRunGeminiAudit={handleRunGeminiAudit}
              isRunningGeminiAudit={isRunningGeminiAudit}
              geminiAuditError={geminiAuditError}
            />
          </div>
        )}

        {/* Album Inspection Filmstrip / Queue */}
        <div id="album-queue">
          <AlbumQueueStrip
            photos={photos}
            selectedPhotoId={selectedPhotoId}
            onSelectPhoto={setSelectedPhotoId}
            onEnhanceSingle={(id) => handleEnhanceSingle(id)}
            onEnhanceAll={handleEnhanceEntireAlbum}
            onRemovePhoto={handleRemovePhoto}
            onTriggerUpload={(multiple) => {
              if (multiple) {
                albumFileInputRef.current?.click();
              } else {
                singleFileInputRef.current?.click();
              }
            }}
            onOpenGooglePhotos={() => {
              setIsGoogleModalOpen(true);
              if (!needsAuth && user) {
                handleRefreshDrive();
              }
            }}
            onOpenBatchSave={() => {
              setSaveModalScope('album');
              setSaveStatusMessage(null);
              setIsSaveModalOpen(true);
            }}
            filterMode={filterMode}
            onChangeFilterMode={setFilterMode}
            isBatchEnhancing={isBatchEnhancing}
            expandedView={activeSection === 'album-queue'}
          />
        </div>

        {/* Batch Album Diagnostic Audit Table */}
        <div id="batch-audit">
          <BatchAuditSection
            photos={photos}
            selectedPhotoId={selectedPhotoId}
            onSelectPhoto={setSelectedPhotoId}
            onEnhanceSingle={(id) => handleEnhanceSingle(id)}
            onEnhanceAll={handleEnhanceEntireAlbum}
            onOpenSaveModal={(scope) => {
              setSaveModalScope(scope);
              setSaveStatusMessage(null);
              setIsSaveModalOpen(true);
            }}
            isBatchEnhancing={isBatchEnhancing}
          />
        </div>
      </main>

      {/* Google Photos & Drive Cloud Import Modal */}
      <GoogleLibraryModal
        isOpen={isGoogleModalOpen}
        onClose={() => setIsGoogleModalOpen(false)}
        user={user}
        needsAuth={needsAuth}
        isSigningIn={isSigningIn}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        drivePhotos={drivePhotos}
        driveAlbums={driveAlbums}
        isLoadingDrive={isLoadingDrive}
        driveError={driveError}
        onRefreshDrive={(folderId) => handleRefreshDrive(folderId)}
        onImportDriveItems={handleImportDriveItems}
        isImporting={isImportingDrive}
        onFallbackDeviceAlbum={() => albumFileInputRef.current?.click()}
      />

      {/* Save Improved Versions to Device or Google Gallery Modal */}
      {activePhoto && (
        <SaveGalleryModal
          isOpen={isSaveModalOpen}
          onClose={() => setIsSaveModalOpen(false)}
          scope={saveModalScope}
          currentPhoto={activePhoto}
          allPhotos={photos}
          user={user}
          needsAuth={needsAuth}
          onSignIn={handleGoogleSignIn}
          onSaveToDevice={handleSaveToDevice}
          onSaveAlbumZip={handleSaveAlbumZip}
          onSaveToGoogleCloud={handleSaveToGoogleCloud}
          isSavingCloud={isSavingCloud}
          saveStatusMessage={saveStatusMessage}
        />
      )}
    </div>
  );
}
