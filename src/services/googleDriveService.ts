import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { DriveFolderItem, DriveMediaItem } from '../types/studio';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
];

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (options?: {
  minimalScopeOnly?: boolean;
}): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const activeProvider = new GoogleAuthProvider();
    if (options?.minimalScopeOnly) {
      activeProvider.addScope('https://www.googleapis.com/auth/drive.file');
    } else {
      SCOPES.forEach((scope) => activeProvider.addScope(scope));
    }
    activeProvider.setCustomParameters({
      prompt: 'consent',
    });

    const result = await signInWithPopup(auth, activeProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      return null;
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    const code = error?.code || '';
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/popup-blocked'
    ) {
      return null;
    }
    throw new Error(
      error?.message || 'Google authentication could not be completed.'
    );
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logoutGoogle = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

/**
 * Lists image files and photo folders/albums from the user's Google Photos & Google Drive.
 */
export async function listGooglePhotosAndAlbums(folderId?: string): Promise<{
  photos: DriveMediaItem[];
  albums: DriveFolderItem[];
}> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }

  const folderClause = folderId ? ` and '${folderId}' in parents` : '';
  const photoQuery = encodeURIComponent(
    `mimeType contains 'image/' and trashed = false${folderClause}`
  );
  const albumQuery = encodeURIComponent(
    `mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );

  const [photosRes, albumsRes] = await Promise.all([
    fetch(
      `https://www.googleapis.com/drive/v3/files?q=${photoQuery}&pageSize=30&spaces=drive,photos&fields=files(id,name,mimeType,thumbnailLink,createdTime,size,parents,imageMediaMetadata)`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    ),
    fetch(
      `https://www.googleapis.com/drive/v3/files?q=${albumQuery}&pageSize=20&spaces=drive&fields=files(id,name)`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    ),
  ]);

  if (photosRes.status === 401 || photosRes.status === 403) {
    cachedAccessToken = null;
    throw new Error('AUTH_REQUIRED');
  }

  if (!photosRes.ok) {
    const errText = await photosRes.text();
    throw new Error(`Failed to load Google Photos library: ${errText}`);
  }

  const photosJson = await photosRes.json();
  const albumsJson = albumsRes.ok ? await albumsRes.json() : { files: [] };

  return {
    photos: (photosJson.files || []) as DriveMediaItem[],
    albums: (albumsJson.files || []) as DriveFolderItem[],
  };
}

/**
 * Downloads a photo from Google Drive/Photos as a base64 Data URL for local canvas enhancement.
 */
export async function downloadDrivePhotoDataUrl(fileId: string): Promise<string> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('AUTH_REQUIRED');
  }

  if (!res.ok) {
    throw new Error(`Unable to download photo binary (${res.status})`);
  }

  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode photo data URL'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error while reading Google photo'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves an enhanced photo (or batch of enhanced photos) back to the user's Google Drive / Photos gallery.
 * NOTE: Caller MUST display an explicit user confirmation modal before calling this function.
 */
export async function uploadEnhancedPhotoToGoogleGallery(params: {
  fileName: string;
  dataUrl: string;
  overwriteFileId?: string;
}): Promise<{ id: string; name: string }> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }

  const resBlob = await fetch(params.dataUrl);
  const imageBlob = await resBlob.blob();

  const metadata = {
    name: params.fileName,
    mimeType: 'image/jpeg',
    description: 'Enhanced with Lumina Studio Pro (Resolution + Lighting & Color Master)',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', imageBlob);

  const url = params.overwriteFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${params.overwriteFileId}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const method = params.overwriteFileId ? 'PATCH' : 'POST';

  const uploadRes = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  });

  if (uploadRes.status === 401 || uploadRes.status === 403) {
    cachedAccessToken = null;
    throw new Error('AUTH_REQUIRED');
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Failed to save enhanced photo to Google Gallery: ${errText}`);
  }

  return uploadRes.json();
}
