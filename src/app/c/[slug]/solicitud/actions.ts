"use server";

import { createHmac, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { enquirySchema, MEDIA, mediaType, type EnquiryInput, type MediaKind } from "@/lib/enquiry";
import { processEnquiry } from "@/lib/process-enquiry";
import type { ErrorText } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Anyone can call these actions, so they check everything again.

const BUCKET = "enquiry-media";
const CONSENT_VERSION = "2026-12-24"; // change it whenever the privacy note changes

type Result<T> = { ok: true; data: T } | { ok: false; error: ErrorText };
class RequestError extends Error {
  constructor(readonly text: ErrorText) {
    super(text);
  }
}

async function run<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof RequestError) return { ok: false, error: error.text };
    console.error("Customer request failed:", error);
    return { ok: false, error: "errGeneral" };
  }
}

async function findContractor(slug: string) {
  const { data, error } = await supabaseAdmin()
    .from("contractors")
    .select("id")
    .eq("slug", z.string().max(100).parse(slug))
    .single();
  if (error) throw error;
  return data.id as string;
}

async function limit(key: string, max: number, minutes: number) {
  const { data, error } = await supabaseAdmin().rpc("allow_attempt", {
    p_key: key,
    p_max: max,
    p_minutes: minutes,
  });
  if (error) throw error;
  if (data !== true) throw new RequestError("errLimit");
}

// A scrambled form of the visitor's address, so the real one is never stored.
async function visitor() {
  const list = await headers();
  const ip = list.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex").slice(0, 32);
}

const filesSchema = z
  .array(z.object({ kind: z.enum(["photo", "video", "voice"]), extension: z.string().max(10) }))
  .max(12);

function checkCounts(kinds: MediaKind[]) {
  for (const kind of Object.keys(MEDIA) as MediaKind[]) {
    if (kinds.filter((item) => item === kind).length > MEDIA[kind].max) throw new Error("Too many files");
  }
}

async function createUploads(folder: string, files: z.output<typeof filesSchema>) {
  return Promise.all(
    files.map(async ({ kind, extension }) => {
      const contentType = mediaType(kind, extension);
      if (!contentType) throw new Error("Invalid file type");
      const { data, error } = await supabaseAdmin()
        .storage.from(BUCKET)
        .createSignedUploadUrl(`${folder}/${kind}-${randomUUID()}.${extension}`);
      if (error) throw error;
      return { path: data.path, token: data.token, contentType };
    }),
  );
}

// Step 1: a number for this request, and a one-time upload link for each file.
export async function startRequest(slug: string, input: z.input<typeof filesSchema>) {
  return run(async () => {
    const files = filesSchema.parse(input);
    checkCounts(files.map(({ kind }) => kind));
    const contractorId = await findContractor(slug);
    await limit(`start:${await visitor()}`, 8, 60);
    await limit(`start:${contractorId}`, 100, 24 * 60);

    const id = randomUUID();
    return { id, uploads: await createUploads(`${contractorId}/${id}`, files) };
  });
}

// The long random number in the page address is the customer's key to it.
async function findOpenEnquiry(slug: string, requestId: string) {
  const id = z.uuid().parse(requestId);
  const contractorId = await findContractor(slug);
  const { data, error } = await supabaseAdmin()
    .from("enquiries")
    .select("id, customers(language)")
    .eq("id", id)
    .eq("contractor_id", contractorId)
    .not("status", "in", "(declined,closed)")
    .single();
  if (error) throw error;
  const { language } = data.customers as unknown as { language: string };
  return { id, contractorId, language, folder: `${contractorId}/${id}` };
}

// A reply on the customer's page: upload links first, then the reply itself.
export async function startReply(slug: string, requestId: string, input: z.input<typeof filesSchema>) {
  return run(async () => {
    const files = filesSchema.parse(input);
    checkCounts(files.map(({ kind }) => kind));
    await limit(`reply-start:${await visitor()}`, 30, 60);
    const { folder } = await findOpenEnquiry(slug, requestId);
    return { uploads: await createUploads(folder, files) };
  });
}

export async function sendReply(slug: string, requestId: string, input: string, mediaPaths: string[]) {
  return run(async () => {
    const text = z.string().trim().max(4000).parse(input) || null;
    const paths = [...new Set(z.array(z.string().max(200)).max(12).parse(mediaPaths))];
    await limit(`reply:${await visitor()}`, 30, 60);
    const { id, language, folder } = await findOpenEnquiry(slug, requestId);
    const kinds = await checkFiles(folder, paths);
    if (!text && !kinds.length) throw new RequestError("errAnswer");

    const { error } = await supabaseAdmin().rpc("add_reply", {
      p_enquiry: id,
      p_text: text,
      p_language: language,
      p_media: paths,
      p_photos: kinds.filter((kind) => kind === "photo").length,
    });
    if (error) throw error;
    after(() => processEnquiry(id));
    return null;
  });
}

// Step 2: once the files are up, save the customer and the enquiry.
export async function sendRequest(slug: string, requestId: string, input: EnquiryInput, mediaPaths: string[]) {
  return run(async () => {
    const id = z.uuid().parse(requestId);
    const paths = [...new Set(z.array(z.string().max(200)).max(12).parse(mediaPaths))];
    const contractorId = await findContractor(slug);
    await limit(`send:${await visitor()}`, 8, 60);

    const kinds = await checkFiles(`${contractorId}/${id}`, paths);
    const parsed = enquirySchema.safeParse({ ...input, hasVoice: kinds.includes("voice") });
    if (!parsed.success) throw new RequestError("errCheck");
    const { data } = parsed;

    const { error } = await supabaseAdmin().rpc("create_enquiry", {
      p: {
        id,
        contractor_id: contractorId,
        name: data.name,
        phone: data.phone,
        email: data.email,
        language: data.language,
        type: data.type,
        description: data.description,
        location: data.location,
        latitude: data.pin?.latitude ?? null,
        longitude: data.pin?.longitude ?? null,
        floor: data.floor,
        has_lift: data.lift,
        parking_nearby: data.parking,
        unloading_notes: data.unloading,
        gated_community: data.gated,
        access_notes: data.gated ? data.gateNotes : null,
        media_paths: paths,
        consent_version: CONSENT_VERSION,
      },
    });
    // 23505: this request is already saved, for example after a lost connection.
    if (error && error.code !== "23505") throw error;
    // The customer does not wait: transcribing and translating happens afterwards.
    after(() => processEnquiry(id));
    return null;
  });
}

// The customer wants to book. The owner then offers times.
export async function askForVisit(slug: string, requestId: string, wish: string) {
  return run(async () => {
    await limit(`reply:${await visitor()}`, 30, 60);
    const { id, contractorId } = await findOpenEnquiry(slug, requestId);
    const db = supabaseAdmin();
    const { data, error } = await db
      .from("enquiries")
      .update({ visit_wish: z.enum(["visit", "video"]).parse(wish), visit_wished_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "estimate_sent")
      .select("id");
    if (error) throw error;
    if (!data.length) throw new Error("No estimate to book for");
    const logged = await db
      .from("events")
      .insert({ contractor_id: contractorId, enquiry_id: id, actor: "customer", type: "visit_wished", details: { wish } });
    if (logged.error) throw logged.error;
    return null;
  });
}

// The customer picks one of the times the owner offered.
export async function pickVisit(slug: string, requestId: string, visitId: string, slot: string) {
  return run(async () => {
    await limit(`reply:${await visitor()}`, 30, 60);
    const { id, contractorId } = await findOpenEnquiry(slug, requestId);
    const { data, error } = await supabaseAdmin().rpc("book_visit", {
      p_enquiry: id,
      p_contractor: contractorId,
      p_visit: z.uuid().parse(visitId),
      p_slot: z.iso.datetime({ offset: true }).parse(slot),
    });
    if (error) throw error;
    if (data !== true) throw new RequestError("errSlot");
    return null;
  });
}

// Only files from this request that really arrived, within the size limits.
async function checkFiles(folder: string, paths: string[]) {
  if (paths.length === 0) return [];
  const { data: stored, error } = await supabaseAdmin().storage.from(BUCKET).list(folder, { limit: 100 });
  if (error) throw error;

  const kinds = paths.map((path) => {
    const name = path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : "";
    const match = /^(photo|video|voice)-[0-9a-f-]{36}\.([a-z0-9]+)$/.exec(name);
    const file = match && stored.find((item) => item.name === name);
    if (!match || !file) throw new RequestError("errUpload");
    const kind = match[1] as MediaKind;
    const { size = 0, mimetype } = file.metadata ?? {};
    if (!(size > 0 && size <= MEDIA[kind].bytes) || mimetype !== mediaType(kind, match[2])) {
      throw new RequestError("errUpload");
    }
    return kind;
  });
  checkCounts(kinds);
  return kinds;
}
