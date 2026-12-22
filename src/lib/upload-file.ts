import { supabase } from "./supabase";

export const MAX_BYTES = 10 * 1024 * 1024;

// Sends a file from the browser to a private bucket with a one-time link.
export async function sendFile(
  bucket: "past-quotes" | "price-lists" | "logos" | "enquiry-media",
  upload: { path: string; token: string; contentType: string },
  body: Blob,
) {
  const { path, token, contentType } = upload;
  const { error } = await supabase.storage
    .from(bucket)
    .uploadToSignedUrl(path, token, new Blob([body], { type: contentType }), { contentType });
  if (!error) return true;
  // Each path is new, so "already exists" means a first try did arrive.
  if ("statusCode" in error && String(error.statusCode) === "409") return true;
  console.error("Upload failed:", error);
  return false;
}
