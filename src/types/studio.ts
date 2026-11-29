import { EnhancementParams, EnhancementPreset, ImageDiagnostics } from '../utils/imageEngine';

export type PhotoStatus = 'uninspected' | 'inspecting' | 'needs-enhancement' | 'enhancing' | 'enhanced';

export type PhotoSource = 'sample-album' | 'device-upload' | 'google-photos';

export interface PhotoItem {
  id: string;
  title: string;
  albumName: string;
  source: PhotoSource;
  driveFileId?: string;
  originalUrl: string;
  enhancedDataUrl?: string;
  thumbnailUrl?: string;
  nativeWidth: number;
  nativeHeight: number;
  exifSummary: string; // e.g., "35mm · f/2.0 · 1/125s · ISO 400"
  status: PhotoStatus;
  preset: EnhancementPreset;
  params: EnhancementParams;
  diagnostics?: ImageDiagnostics;
  aiSceneNote?: string;
  savedToDeviceCount: number;
  savedToGoogleCloud: boolean;
  lastSavedAt?: string;
}

export interface DriveMediaItem {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
  createdTime?: string;
  size?: string;
  parents?: string[];
  imageMediaMetadata?: {
    width?: number;
    height?: number;
    cameraMake?: string;
    cameraModel?: string;
  };
}

export interface DriveFolderItem {
  id: string;
  name: string;
}
