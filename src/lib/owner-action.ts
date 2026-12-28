import "server-only";
import { randomUUID } from "node:crypto";
import { getOwnerContractor } from "./owner-auth";
import { fillText, ownerTexts, type OwnerTexts } from "./owner-texts";
import { supabaseAdmin } from "./supabase-admin";

// Safe to show the owner. The message is a name from owner-texts.ts, or a finished text.
export class OwnerError extends Error {
  values: Record<string, string | number>;
  constructor(message: string, values: Record<string, string | number> = {}) {
    super(message);
    this.values = values;
  }
}

export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

// Checks the owner's login, then runs the work. Next.js hides error details from the
// browser, so send back a readable message.
export async function runForOwner<T>(work: () => Promise<T>): Promise<Result<T>> {
  const t = ownerTexts((await getOwnerContractor()).owner_language);
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof OwnerError) {
      const known = Object.hasOwn(t, error.message) ? t[error.message as keyof OwnerTexts] : error.message;
      return { ok: false, message: fillText(known, error.values) };
    }
    console.error("Owner action failed:", error);
    return { ok: false, message: t.errFailed };
  }
}

export type Bucket = "past-quotes" | "price-lists";

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

// A one-time link so the browser sends the file straight to the private bucket.
export async function createUpload(bucket: Bucket, contractorId: string, extension: string) {
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) throw new Error("Invalid file type");
  const { data, error } = await supabaseAdmin()
    .storage.from(bucket)
    .createSignedUploadUrl(`${contractorId}/${randomUUID()}.${extension}`);
  if (error) throw error;
  return { path: data.path, token: data.token, contentType };
}

// Only files in this contractor's own folder, with a name made by createUpload.
export function checkPath(path: string, contractorId: string) {
  const match = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(pdf|jpg|csv|xlsx)$/.exec(path);
  if (!match || match[1] !== contractorId) throw new Error("Invalid file path");
  return match[2];
}

export async function downloadFile(bucket: Bucket, path: string) {
  const { data, error } = await supabaseAdmin().storage.from(bucket).download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

export async function logEvents(
  contractorId: string,
  events: { type: string; details: Record<string, unknown> }[],
) {
  const { error } = await supabaseAdmin()
    .from("events")
    .insert(events.map((event) => ({ contractor_id: contractorId, actor: "owner", ...event })));
  if (error) throw error;
}
