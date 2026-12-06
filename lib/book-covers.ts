/**
 * Book cover image validation, client-side resize/compression,
 * safe URL sanitization, and zero-migration notes-tag fallback.
 */

export const MAX_COVER_FILE_BYTES = 8 * 1024 * 1024; // 8 MB raw file cap
export const MAX_COVER_DATA_URL_LENGTH = 260_000; // ~195 KB encoded cap

export const ALLOWED_COVER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const COVER_TAG_REGEX = /\s*\[Cover:([^\]]+)\]\s*/i;

/**
 * Validates that a cover image source is strictly an http(s) URL or a safe raster
 * base64 data URI (blocks javascript:, data:text/html, data:image/svg+xml, etc.).
 */
export function getSafeCoverImageSrc(
  src: string | null | undefined
): string | null {
  if (!src || typeof src !== "string") return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed.length <= MAX_COVER_DATA_URL_LENGTH ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }

  return null;
}

export function extractCoverFromNotes(
  notes: string | null | undefined
): string | null {
  if (!notes) return null;
  const match = notes.match(COVER_TAG_REGEX);
  if (!match?.[1]) return null;
  return getSafeCoverImageSrc(match[1]);
}

export function stripCoverTag(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const cleaned = notes.replace(COVER_TAG_REGEX, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function encodeCoverInNotes(
  coverUrl: string | null | undefined,
  notes: string | null | undefined
): string | null {
  const safeCover = getSafeCoverImageSrc(coverUrl);
  const cleanNotes = stripCoverTag(notes);
  if (!safeCover) return cleanNotes;
  return cleanNotes ? `${cleanNotes}\n[Cover:${safeCover}]` : `[Cover:${safeCover}]`;
}

export function isMissingCoverColumnError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? "");
  const msg = String(
    (error as { message?: unknown })?.message ??
      (error instanceof Error ? error.message : error ?? "")
  );
  return (
    code === "PGRST204" ||
    code === "42703" ||
    /cover_image_url/i.test(msg)
  );
}

/**
 * Validates an uploaded image file and re-encodes it via Canvas into a compact,
 * crisp front-cover raster data URI (max 420x600) so covers load fast and strip
 * any unsafe metadata or embedded payloads.
 */
export async function processCoverImageFile(file: File): Promise<string> {
  if (!ALLOWED_COVER_MIME_TYPES.has(file.type)) {
    throw new Error("Please upload a JPG, PNG, WebP, or GIF image.");
  }
  if (file.size > MAX_COVER_FILE_BYTES) {
    throw new Error("Image is too large. Please choose a file under 8 MB.");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file."));
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("The selected file is not a valid image."));
    el.src = rawDataUrl;
  });

  const maxW = 420;
  const maxH = 600;
  const ratio = Math.min(1, maxW / Math.max(1, img.naturalWidth), maxH / Math.max(1, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * ratio));
  const height = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Image processing is unavailable in this browser.");
  }

  // Fill with clean white background before drawing in case of transparent PNG
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // Try WebP first for smallest size, fall back to JPEG if unsupported
  let encoded = canvas.toDataURL("image/webp", 0.82);
  if (!encoded.startsWith("data:image/webp")) {
    encoded = canvas.toDataURL("image/jpeg", 0.82);
  }
  if (encoded.length > MAX_COVER_DATA_URL_LENGTH) {
    encoded = canvas.toDataURL("image/jpeg", 0.65);
  }

  const safe = getSafeCoverImageSrc(encoded);
  if (!safe) {
    throw new Error("Unable to optimize the cover image. Try a smaller photo.");
  }
  return safe;
}
