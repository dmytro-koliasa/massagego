/** Client-safe helpers for uploaded image URLs (no Node/Blob SDK imports). */

/** Same-origin path for a private client photo. The file is not under /public. */
export const CLIENT_PHOTO_PATH_PREFIX = "/api/uploads/clients/";

const CLIENT_PHOTO_FILENAME = /^[a-zA-Z0-9]+-[a-f0-9]{16}\.(jpg|png)$/;

export function isClientPhotoFilename(filename: string) {
  return CLIENT_PHOTO_FILENAME.test(filename);
}

export function clientPhotoPath(filename: string) {
  return `${CLIENT_PHOTO_PATH_PREFIX}${filename}`;
}

export function isLocalUploadUrl(url: string | null | undefined) {
  return Boolean(url?.startsWith("/uploads/"));
}

export function isClientPhotoUrl(url: string | null | undefined) {
  return Boolean(url?.startsWith(CLIENT_PHOTO_PATH_PREFIX));
}

/**
 * Skip the Next image optimizer for files the browser must request itself.
 * Private client photos need the session cookie, which the optimizer does not send.
 */
export function shouldSkipImageOptimization(url: string | null | undefined) {
  return isLocalUploadUrl(url) || isClientPhotoUrl(url);
}
