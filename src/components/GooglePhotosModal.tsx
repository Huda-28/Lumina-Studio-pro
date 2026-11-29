import React, { useState } from 'react';
import {
  X,
  Cloud,
  Download,
  CheckCircle2,
  Folder,
  Image as ImageIcon,
  Loader2,
  AlertCircle,
  ShieldAlert,
  LogOut,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DriveFolderItem, DriveMediaItem, PhotoItem } from '../types/studio';
import { calculateTargetDimensions } from '../utils/imageEngine';
import { ExportImageFormat } from '../utils/canvasProcessor';

interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
}

export const OfficialGoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onClick,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="gsi-material-button"
  >
    <div className="gsi-material-button-state"></div>
    <div className="gsi-material-button-content-wrapper">
      <div className="gsi-material-button-icon">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          xmlnsXlink="http://www.w3.org/1999/xlink"
          style={{ display: 'block' }}
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          ></path>
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          ></path>
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          ></path>
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          ></path>
          <path fill="none" d="M0 0h48v48H0z"></path>
        </svg>
      </div>
      <span className="gsi-material-button-contents">Sign in with Google</span>
      <span style={{ display: 'none' }}>Sign in with Google</span>
    </div>
  </button>
);

interface GoogleLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  needsAuth: boolean;
  isSigningIn: boolean;
  onSignIn: (minimalScopeOnly?: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  drivePhotos: DriveMediaItem[];
  driveAlbums: DriveFolderItem[];
  isLoadingDrive: boolean;
  driveError: string | null;
  onRefreshDrive: (folderId?: string, folderName?: string) => Promise<void>;
  onImportDriveItems: (items: DriveMediaItem[], albumName: string) => Promise<void>;
  isImporting: boolean;
  onFallbackDeviceAlbum?: () => void;
}

export const GoogleLibraryModal: React.FC<GoogleLibraryModalProps> = ({
  isOpen,
  onClose,
  user,
  needsAuth,
  isSigningIn,
  onSignIn,
  onSignOut,
  drivePhotos,
  driveAlbums,
  isLoadingDrive,
  driveError,
  onRefreshDrive,
  onImportDriveItems,
  isImporting,
  onFallbackDeviceAlbum,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeFolderName, setActiveFolderName] = useState<string>('Google Photos & Drive');
  const [show403Help, setShow403Help] = useState<boolean>(true);

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedItems = drivePhotos.filter((p) => selectedIds.includes(p.id));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-photos-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-[#121215] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-blue-400" />
            <div>
              <h2 id="google-photos-modal-title" className="text-base font-semibold text-zinc-100">
                Google Photos &amp; Drive Library
              </h2>
              <p className="text-xs text-zinc-400">
                Import a single photo or an entire album for automated 1-click studio enhancement
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Google Photos dialog"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {needsAuth || !user ? (
            <div className="space-y-4">
              <div className="p-6 rounded-xl bg-zinc-900/80 border border-zinc-800 text-center space-y-4">
                <Cloud className="w-9 h-9 text-blue-400 mx-auto" />
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Connect Google Photos &amp; Google Drive
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Sign in with your Google account to browse your cloud photos and albums, enhance
                    their resolution and lighting, and save improved masters back to your gallery.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <OfficialGoogleSignInButton
                    onClick={() => onSignIn(false)}
                    disabled={isSigningIn}
                  />
                  <button
                    type="button"
                    onClick={() => onSignIn(true)}
                    disabled={isSigningIn}
                    className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors cursor-pointer"
                  >
                    Sign in with Basic Drive Scope Only (drive.file)
                  </button>
                </div>

                {driveError && (
                  <p className="text-xs text-amber-300 max-w-md mx-auto">{driveError}</p>
                )}
              </div>

              {/* Error 403: access_denied Quick Fix Card */}
              <div className="p-4 rounded-xl bg-amber-950/25 border border-amber-800/60 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-amber-200">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Seeing &ldquo;Error 403: access_denied&rdquo; (App is currently being tested)?</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShow403Help((v) => !v)}
                    className="text-amber-400 hover:text-amber-300 underline cursor-pointer"
                  >
                    {show403Help ? 'Hide Steps' : 'Show Fix'}
                  </button>
                </div>

                {show403Help && (
                  <div className="space-y-2 text-zinc-300 leading-relaxed">
                    <p>
                      New Google Cloud OAuth clients start in <strong>Testing</strong> mode and block
                      sign-in until your email is listed as an approved test user. To fix this in 20
                      seconds:
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-zinc-300">
                      <li>
                        Open the{' '}
                        <a
                          href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0412101454"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:text-blue-300 underline font-medium"
                        >
                          Google Cloud OAuth Audience / Consent Screen (gen-lang-client-0412101454)
                        </a>
                        .
                      </li>
                      <li>
                        Scroll to <strong>Test users</strong>, click <strong>+ Add Users</strong>,
                        enter <code className="text-amber-300 font-mono-tabular">shahdmohamed555666@gmail.com</code> (or click{' '}
                        <strong>Publish App</strong>), and click <strong>Save</strong>.
                      </li>
                      <li>
                        Return here and click <strong>Sign in with Google</strong> again.
                      </li>
                    </ol>
                    {onFallbackDeviceAlbum && (
                      <div className="pt-2 flex items-center justify-between border-t border-amber-800/40">
                        <span className="text-zinc-400">
                          Want to enhance an album right away without waiting for OAuth?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onFallbackDeviceAlbum();
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-zinc-900 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                        >
                          Upload Photo or Album from Device
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Connected Account Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs">
                <div className="flex items-center gap-2 text-zinc-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Signed in as {user.email || user.displayName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-400">{activeFolderName}</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFolderName('All Photos & Drive');
                      onRefreshDrive(undefined, 'All Photos & Drive');
                    }}
                    className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                  >
                    Refresh Library
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Albums / Folders Selector */}
              {driveAlbums.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-300">
                    Albums &amp; Photo Folders
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolderName('All Cloud Photos');
                        onRefreshDrive(undefined, 'All Cloud Photos');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                        activeFolderName === 'All Cloud Photos'
                          ? 'bg-blue-950/60 border-blue-600 text-blue-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <Folder className="w-3.5 h-3.5 text-blue-400" />
                      <span>All Cloud Photos</span>
                    </button>
                    {driveAlbums.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          setActiveFolderName(folder.name);
                          onRefreshDrive(folder.id, folder.name);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                          activeFolderName === folder.name
                            ? 'bg-blue-950/60 border-blue-600 text-blue-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5 text-amber-400" />
                        <span>{folder.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Photo Selection Grid */}
              {isLoadingDrive ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                  <span className="text-xs">Loading photos from your Google account...</span>
                </div>
              ) : driveError ? (
                <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-800/70 text-xs text-amber-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{driveError}</span>
                </div>
              ) : drivePhotos.length === 0 ? (
                <div className="p-8 rounded-xl bg-zinc-900/60 border border-zinc-800 text-center text-xs text-zinc-400">
                  No image files found in this Google Drive / Photos folder. You can upload photos
                  from your device and save the enhanced masters directly to your Google Gallery.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">
                      Select individual photos or import the entire album ({drivePhotos.length}{' '}
                      available)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.length === drivePhotos.length
                            ? []
                            : drivePhotos.map((p) => p.id)
                        )
                      }
                      className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                    >
                      {selectedIds.length === drivePhotos.length
                        ? 'Clear Selection'
                        : `Select Entire Album (${drivePhotos.length})`}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {drivePhotos.map((item) => {
                      const checked = selectedIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleSelect(item.id)}
                          className={`group text-left rounded-xl border p-2 transition-all cursor-pointer ${
                            checked
                              ? 'bg-blue-950/40 border-blue-500'
                              : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div className="h-24 w-full rounded-lg bg-zinc-950 overflow-hidden flex items-center justify-center mb-2 relative">
                            {item.thumbnailLink ? (
                              <img
                                src={item.thumbnailLink}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ImageIcon className="w-6 h-6 text-zinc-600" />
                            )}
                            {checked && (
                              <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </div>
                          <div className="text-xs font-medium text-zinc-200 truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-zinc-400 font-mono-tabular">
                            {item.imageMediaMetadata?.width
                              ? `${item.imageMediaMetadata.width}×${item.imageMediaMetadata.height}`
                              : 'Cloud Photo'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-900/60 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
          >
            Cancel
          </button>

          {user && !needsAuth && drivePhotos.length > 0 && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => onImportDriveItems(drivePhotos, activeFolderName)}
                className="px-4 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Import Entire Album ({drivePhotos.length})
              </button>
              <button
                type="button"
                disabled={selectedItems.length === 0 || isImporting}
                onClick={() => onImportDriveItems(selectedItems, activeFolderName)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Import Selected ({selectedItems.length})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SaveGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  scope: 'current' | 'album';
  currentPhoto: PhotoItem;
  allPhotos: PhotoItem[];
  user: User | null;
  needsAuth: boolean;
  onSignIn: () => Promise<void>;
  onSaveToDevice: (photosToSave: PhotoItem[], format: ExportImageFormat) => Promise<void>;
  onSaveAlbumZip?: (photosToSave: PhotoItem[], format: ExportImageFormat) => Promise<void>;
  onSaveToGoogleCloud: (
    photosToSave: PhotoItem[],
    writeMode: 'create-new' | 'overwrite'
  ) => Promise<void>;
  isSavingCloud: boolean;
  saveStatusMessage: string | null;
}

export const SaveGalleryModal: React.FC<SaveGalleryModalProps> = ({
  isOpen,
  onClose,
  scope,
  currentPhoto,
  allPhotos,
  user,
  needsAuth,
  onSignIn,
  onSaveToDevice,
  onSaveAlbumZip,
  onSaveToGoogleCloud,
  isSavingCloud,
  saveStatusMessage,
}) => {
  const [selectedScope, setSelectedScope] = useState<'current' | 'album'>(scope);
  const [exportFormat, setExportFormat] = useState<ExportImageFormat>('image/jpeg');
  const [cloudWriteMode, setCloudWriteMode] = useState<'create-new' | 'overwrite'>('create-new');
  const [showCloudConfirmStep, setShowCloudConfirmStep] = useState<boolean>(false);

  React.useEffect(() => {
    setSelectedScope(scope);
    setShowCloudConfirmStep(false);
  }, [scope, isOpen]);

  if (!isOpen) return null;

  const targetPhotos = selectedScope === 'current' ? [currentPhoto] : allPhotos;
  const formatExt =
    exportFormat === 'image/png' ? 'png' : exportFormat === 'image/webp' ? 'webp' : 'jpg';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-gallery-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl bg-[#121215] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 id="save-gallery-modal-title" className="text-base font-semibold text-zinc-100">
              Save Enhanced Photos to Gallery
            </h2>
            <p className="text-xs text-zinc-400">
              Export high-resolution masters to your device gallery or sync back to Google Photos
              &amp; Drive
            </p>
          </div>
          <button
            type="button"
            aria-label="Close save dialog"
            onClick={() => {
              setShowCloudConfirmStep(false);
              onClose();
            }}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Scope Selector: Single Photo vs Full Album */}
          <div>
            <div className="text-xs font-medium text-zinc-300 mb-2">Export Selection</div>
            <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setSelectedScope('current');
                  setShowCloudConfirmStep(false);
                }}
                className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  selectedScope === 'current'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Current Photo (1)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedScope('album');
                  setShowCloudConfirmStep(false);
                }}
                className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  selectedScope === 'album'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Entire Album ({allPhotos.length} Photos)
              </button>
            </div>
          </div>

          {/* Affected Items Preview List */}
          <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2 max-h-44 overflow-y-auto">
            <div className="text-xs font-medium text-zinc-400">
              Improved Versions Ready for Gallery Save ({targetPhotos.length}):
            </div>
            {targetPhotos.map((item) => {
              const dims = calculateTargetDimensions(
                item.nativeWidth,
                item.nativeHeight,
                item.params.upscaleFactor
              );
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 text-xs py-1 border-b border-zinc-800/60 last:border-0"
                >
                  <span className="text-zinc-200 font-medium truncate max-w-[350px]">
                    {item.title.replace(/\.(RAW|jpg|jpeg|png|webp)$/i, '')}_Enhanced_
                    {item.params.upscaleFactor}x.{formatExt}
                  </span>
                  <span className="font-mono-tabular text-zinc-400 whitespace-nowrap shrink-0">
                    {dims.width}×{dims.height} · {dims.megapixels}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Mastering Export Format */}
          <div>
            <div className="text-xs font-medium text-zinc-300 mb-2">Mastering Format</div>
            <div className="grid grid-cols-3 gap-2 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
              {(
                [
                  { id: 'image/jpeg', label: 'JPEG (94% Studio)' },
                  { id: 'image/png', label: 'PNG (Lossless)' },
                  { id: 'image/webp', label: 'WebP (94% Modern)' },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setExportFormat(fmt.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    exportFormat === fmt.id
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Destination 1: On-Device Gallery Download */}
          <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[200px] flex-1">
              <div className="text-xs font-semibold text-zinc-100">Save to On-Device Gallery</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {targetPhotos.length > 1
                  ? 'Export all enhanced masters as one clean .ZIP archive or individual files'
                  : 'Downloads full-resolution enhanced master file directly to your device'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {targetPhotos.length > 1 && onSaveAlbumZip && (
                <button
                  type="button"
                  onClick={() => onSaveAlbumZip(targetPhotos, exportFormat)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Album (.ZIP)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSaveToDevice(targetPhotos, exportFormat)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  targetPhotos.length > 1 && onSaveAlbumZip
                    ? 'text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700'
                    : 'text-zinc-900 bg-amber-400 hover:bg-amber-300'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {targetPhotos.length === 1
                    ? 'Download Master'
                    : `Save Individual (${targetPhotos.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Destination 2: Google Photos / Google Drive Cloud Gallery (with Mandatory Confirmation Step) */}
          <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  Save Back to Google Photos &amp; Drive Gallery
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Sync improved high-resolution versions directly to your connected Google account
                </p>
              </div>
              {needsAuth || !user ? (
                <OfficialGoogleSignInButton onClick={onSignIn} />
              ) : (
                !showCloudConfirmStep && (
                  <button
                    type="button"
                    onClick={() => setShowCloudConfirmStep(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Save to Google Gallery</span>
                  </button>
                )
              )}
            </div>

            {user && !needsAuth && (
              <div className="flex items-center gap-4 text-xs text-zinc-300 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="cloudWriteMode"
                    checked={cloudWriteMode === 'create-new'}
                    onChange={() => setCloudWriteMode('create-new')}
                    className="accent-blue-500"
                  />
                  <span>Save as new enhanced copy (Recommended)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="cloudWriteMode"
                    checked={cloudWriteMode === 'overwrite'}
                    onChange={() => setCloudWriteMode('overwrite')}
                    className="accent-blue-500"
                  />
                  <span>Update existing Drive file (if imported from Drive)</span>
                </label>
              </div>
            )}

            {/* MANDATORY Explicit User Confirmation Dialog before executing Google Drive mutation */}
            {showCloudConfirmStep && user && !needsAuth && (
              <div
                role="alertdialog"
                aria-labelledby="confirm-cloud-write-heading"
                className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-700/80 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div
                      id="confirm-cloud-write-heading"
                      className="font-semibold text-zinc-100"
                    >
                      Confirm Google Drive / Photos Write Operation
                    </div>
                    <p className="text-zinc-300">
                      {cloudWriteMode === 'overwrite'
                        ? `You are about to update or write ${targetPhotos.length} enhanced photo file(s) in your Google Drive (${user.email}). Existing cloud files with matching IDs will be overwritten.`
                        : `You are about to create ${targetPhotos.length} new enhanced photo file(s) in your Google Drive (${user.email}).`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCloudConfirmStep(false)}
                    disabled={isSavingCloud}
                    className="px-3 py-1.5 text-xs font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveToGoogleCloud(targetPhotos, cloudWriteMode);
                      setShowCloudConfirmStep(false);
                    }}
                    disabled={isSavingCloud}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {isSavingCloud && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      Confirm &amp; Save {targetPhotos.length} Photo(s)
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {saveStatusMessage && (
            <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-700/70 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saveStatusMessage}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
