import { api } from "./api";

/** Downscale in the browser so a phone photo fits the upload cap. */
export async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const draw = (max: number, quality: number): string => {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL("image/webp", quality);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
  };
  let out = draw(1400, 0.78);
  if (out.length > 1_800_000) out = draw(1100, 0.58);
  /* the account keeps covers in D1 when R2 is off, and a D1 row holds 1 MB */
  if (out.length > 1_100_000) out = draw(900, 0.5);
  bitmap.close?.();
  return out;
}

/** Compress + upload a whole batch of photos for one event gallery. */
export async function uploadPhotos(
  files: File[],
): Promise<{ urls: string[]; error?: string }> {
  const urls: string[] = [];
  for (const file of files) {
    const res = await uploadCover(file);
    if (res.url) urls.push(res.url);
    else return { urls, error: res.error || "Upload failed" };
  }
  return { urls };
}

/** Compress + upload a cover photo, returning the stored /uploads/… path. */
export async function uploadCover(
  file: File,
): Promise<{ url?: string; error?: string }> {
  if (!file.type.startsWith("image/")) return { error: "PNG, JPG, WebP or GIF please" };
  if (file.size > 10 * 1024 * 1024) return { error: "Keep the original under 10 MB" };
  try {
    const data = await shrinkImage(file);
    const res = await api<{ url: string }>("/api/uploads", { method: "POST", body: { data } });
    if (res.status === 201 && res.data?.url) return { url: res.data.url };
    return { error: res.error || "Upload failed — try a link instead" };
  } catch {
    return { error: "Couldn't read that file" };
  }
}
