"use server";

import { createHmac, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { enquirySchema, MEDIA, mediaType, type EnquiryInput, type MediaKind } from "@/lib/enquiry";
import { processEnquiry } from "@/lib/process-enquiry";
import type { ErrorText } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Anyone can call these two actions, so they check everything again.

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

// Step 1: a number for this request, and a one-time upload link for each file.
export async function startRequest(slug: string, input: z.input<typeof filesSchema>) {
  return run(async () => {
    const files = filesSchema.parse(input);
    checkCounts(files.map(({ kind }) => kind));
    const contractorId = await findContractor(slug);
    await limit(`start:${await visitor()}`, 8, 60);
    await limit(`start:${contractorId}`, 100, 24 * 60);

    const id = randomUUID();
    const uploads = await Promise.all(
      files.map(async ({ kind, extension }) => {
        const contentType = mediaType(kind, extension);
        if (!contentType) throw new Error("Invalid file type");
        const { data, error } = await supabaseAdmin()
          .storage.from(BUCKET)
          .createSignedUploadUrl(`${contractorId}/${id}/${kind}-${randomUUID()}.${extension}`);
        if (error) throw error;
        return { path: data.path, token: data.token, contentType };
      }),
    );
    return { id, uploads };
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
