import { randomBytes } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { BlobNotFoundError, del, get, put } from "@vercel/blob";
import {
  assertUploadSize,
  processUploadImage,
  type ProcessedUploadImage,
} from "@/lib/image-process";
import {
  clientPhotoPath,
  isClientPhotoFilename,
  isClientPhotoUrl,
  isLocalUploadUrl,
} from "@/lib/upload-url";

export type UploadFolder = "gallery" | "masseurs" | "clients";

export type StoredUpload = {
  url: string;
  width: number;
  height: number;
  storage: "local" | "blob";
};

export {
  isLocalUploadUrl,
  shouldSkipImageOptimization,
} from "@/lib/upload-url";

function usesBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function localUploadDir(folder: UploadFolder) {
  return path.join(process.cwd(), "public", "uploads", folder);
}

function privateClientDir() {
  return path.join(process.cwd(), "storage", "uploads", "clients");
}

export function clientPhotoDiskPath(filename: string) {
  if (!isClientPhotoFilename(filename)) {
    throw new Error("invalid_client_photo");
  }
  return path.join(privateClientDir(), filename);
}

/** Not `{userId}-{Date.now()}`: the suffix is random, so the name is not guessable. */
function uploadFilename(ownerId: string, extension: string) {
  if (!/^[a-zA-Z0-9]+$/.test(ownerId)) {
    throw new Error("invalid_owner");
  }
  return `${ownerId}-${randomBytes(8).toString("hex")}.${extension}`;
}

export function isBlobUploadUrl(url: string | null | undefined) {
  return Boolean(
    url &&
      (url.includes(".public.blob.vercel-storage.com") ||
        url.includes(".blob.vercel-storage.com")),
  );
}

async function writeProcessedUpload(options: {
  folder: UploadFolder;
  filename: string;
  storage: "local" | "blob";
  processed: ProcessedUploadImage;
}): Promise<string> {
  const { folder, filename, storage, processed } = options;

  if (folder === "clients") {
    if (storage === "blob") {
      await put(`clients/${filename}`, processed.buffer, {
        access: "private",
        contentType: processed.contentType,
        addRandomSuffix: false,
      });
    } else {
      const dir = privateClientDir();
      await mkdir(dir, { recursive: true });
      await writeFile(clientPhotoDiskPath(filename), processed.buffer);
    }
    return clientPhotoPath(filename);
  }

  if (storage === "blob") {
    const blob = await put(`${folder}/${filename}`, processed.buffer, {
      access: "public",
      contentType: processed.contentType,
      addRandomSuffix: false,
    });
    return blob.url;
  }

  const dir = localUploadDir(folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), processed.buffer);
  return `/uploads/${folder}/${filename}`;
}

export async function openClientPhoto(filename: string): Promise<{
  body: Uint8Array | ReadableStream<Uint8Array>;
  contentType: string;
} | null> {
  if (!isClientPhotoFilename(filename)) return null;
  const contentType = filename.endsWith(".png") ? "image/png" : "image/jpeg";

  if (usesBlobStorage()) {
    const result = await get(`clients/${filename}`, { access: "private" });
    if (!result || result.stream === null || !result.blob.contentType) {
      return null;
    }
    return { body: result.stream, contentType: result.blob.contentType };
  }

  try {
    const bytes = await readFile(clientPhotoDiskPath(filename));
    return { body: new Uint8Array(bytes), contentType };
  } catch {
    return null;
  }
}

export async function storeUpload(options: {
  folder: UploadFolder;
  ownerId: string;
  file: File;
}): Promise<StoredUpload> {
  return writePreparedUpload(await prepareAccountUpload(options));
}

export async function prepareAccountUpload(options: {
  folder: UploadFolder;
  ownerId: string;
  file: File;
}) {
  const { folder, ownerId, file } = options;
  assertUploadSize(file.size);

  const raw = Buffer.from(await file.arrayBuffer());
  const processed = await processUploadImage(raw);
  const storage: "local" | "blob" = usesBlobStorage() ? "blob" : "local";
  return { folder, filename: uploadFilename(ownerId, processed.extension), storage, processed };
}

export async function writePreparedUpload(prepared: Awaited<ReturnType<typeof prepareAccountUpload>>): Promise<StoredUpload> {
  const { processed, storage } = prepared;
  const url = await writeProcessedUpload(prepared);

  return {
    url,
    width: processed.width,
    height: processed.height,
    storage,
  };
}

export async function deleteUpload(url: string | null | undefined) {
  if (!url) return;

  if (isClientPhotoUrl(url)) {
    const filename = url.slice(clientPhotoPath("").length);
    if (!isClientPhotoFilename(filename)) return;
    if (usesBlobStorage()) {
      try {
        await del(`clients/${filename}`);
      } catch {
        // Object may already be gone.
      }
      return;
    }
    try {
      await unlink(clientPhotoDiskPath(filename));
    } catch {
      // File may already be gone.
    }
    return;
  }

  if (isBlobUploadUrl(url)) {
    if (!usesBlobStorage()) return;
    try {
      await del(url);
    } catch {
      // Object may already be gone.
    }
    return;
  }

  if (!isLocalUploadUrl(url)) return;

  const relative = url.replace(/^\//, "");
  if (!relative.startsWith("uploads/")) return;

  try {
    await unlink(path.join(process.cwd(), "public", relative));
  } catch {
    // File may already be gone.
  }
}

/** Resolve only provenance that is encoded in the URL or explicitly stored. */
export function accountUploadStorage(
  url: string,
  recorded: "local" | "blob" | null,
): "local" | "blob" | null {
  if (isClientPhotoUrl(url)) return recorded;
  if (url.startsWith("/uploads/")) return "local";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password &&
        (parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
         parsed.hostname.endsWith(".blob.vercel-storage.com"))) return "blob";
  } catch {
    // An unrecognised path requires manual review, not a guessed provider.
  }
  return null;
}

/** Delete an account file without hiding storage errors or accepting arbitrary paths. */
export async function deleteAccountUpload(url: string, storage: "local" | "blob" | null, ownerId: string): Promise<void> {
  if (!storage) throw new Error("unknown_upload_storage");
  if (!/^[a-zA-Z0-9]+$/.test(ownerId)) throw new Error("invalid_upload_owner");
  const privatePhoto = isClientPhotoUrl(url);
  const filename = privatePhoto ? url.slice(clientPhotoPath("").length) : null;
  if (privatePhoto && (!filename || !isClientPhotoFilename(filename) || !filename.startsWith(`${ownerId}-`))) throw new Error("invalid_upload_path");

  if (storage === "blob") {
    if (!usesBlobStorage()) throw new Error("blob_not_configured");
    let blobPath: string;
    if (filename) {
      blobPath = `clients/${filename}`;
    } else if (url.startsWith("blobkey:")) {
      const key = url.slice("blobkey:".length);
      if (!/^(gallery|masseurs)\/[a-zA-Z0-9]+-[a-f0-9]{16}\.(jpg|png)$/.test(key) ||
          !key.split("/").at(-1)?.startsWith(`${ownerId}-`)) throw new Error("invalid_upload_path");
      blobPath = key;
    } else {
      const parsed = new URL(url);
      if (accountUploadStorage(url, null) !== "blob" ||
          !/^\/(gallery|masseurs)\/[a-zA-Z0-9]+-[a-f0-9]{16}\.(jpg|png)$/.test(parsed.pathname) ||
          !parsed.pathname.split("/").at(-1)?.startsWith(`${ownerId}-`) ||
          parsed.search || parsed.hash) throw new Error("invalid_upload_path");
      blobPath = url;
    }
    try {
      await del(blobPath);
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
    return;
  }

  const filePath = filename
    ? clientPhotoDiskPath(filename)
    : /^\/uploads\/(gallery|masseurs)\/[a-zA-Z0-9]+-[a-f0-9]{16}\.(jpg|png)$/.test(url) && url.split("/").at(-1)?.startsWith(`${ownerId}-`)
      ? path.join(process.cwd(), "public", url.slice(1))
      : null;
  if (!filePath) throw new Error("invalid_upload_path");
  try {
    await unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
