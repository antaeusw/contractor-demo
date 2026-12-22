import { z } from "zod";
import { LANGUAGE_CODES } from "./contractor";
import type { ErrorText } from "./request-texts";

// The customer request rules, used by the page and checked again on the server.
const MB = 1024 * 1024;

export const MEDIA = {
  photo: { max: 10, bytes: 10 * MB, types: { jpg: "image/jpeg" } },
  video: {
    max: 1,
    bytes: 50 * MB,
    types: { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" },
  },
  voice: {
    max: 1,
    bytes: 15 * MB,
    types: {
      m4a: "audio/mp4",
      mp4: "audio/mp4",
      mp3: "audio/mpeg",
      webm: "audio/webm",
      ogg: "audio/ogg",
      opus: "audio/ogg",
      aac: "audio/aac",
      wav: "audio/wav",
    },
  },
} satisfies Record<string, { max: number; bytes: number; types: Record<string, string> }>;

export type MediaKind = keyof typeof MEDIA;

export function mediaType(kind: MediaKind, extension: string): string | undefined {
  const types: Record<string, string> = MEDIA[kind].types;
  return Object.hasOwn(types, extension) ? types[extension] : undefined;
}

// "+34600111222", or null. Nine digits without a country code are Spanish.
export function cleanPhone(text: string) {
  if (/[^\d\s()+./-]/.test(text)) return null;
  // People also write "+44 (0)7700...": that zero is not dialled.
  let digits = text.replace("(0)", "").replace(/\D/g, "");
  if (!text.trim().startsWith("+")) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (/^[6-9]\d{8}$/.test(digits)) digits = `34${digits}`;
    else return null;
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

const code = (error: ErrorText) => error;
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);
const answer = z
  .enum(["yes", "no", ""])
  .transform((value) => (value === "" ? null : value === "yes"));

export const enquirySchema = z
  .object({
    language: z.enum(LANGUAGE_CODES),
    name: z.string().trim().min(1, code("errName")).max(120, code("errName")),
    phone: z
      .string()
      .max(40, code("errPhone"))
      .transform((value, context) => {
        const phone = cleanPhone(value);
        if (!phone) context.addIssue({ code: "custom", message: code("errPhone") });
        return phone ?? "";
      }),
    email: optional(200).refine((value) => !value || z.email().safeParse(value).success, {
      message: code("errEmail"),
    }),
    type: z.enum(["homeowner", "property_manager"], code("errType")),
    description: optional(4000),
    hasVoice: z.boolean(),
    location: optional(300),
    pin: z
      .object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
      .nullable(),
    floor: optional(60),
    lift: answer,
    parking: answer,
    unloading: optional(300),
    gated: answer,
    gateNotes: optional(300),
    consent: z.literal(true, code("errConsent")),
  })
  .superRefine((value, context) => {
    if (!value.description && !value.hasVoice) {
      context.addIssue({ code: "custom", path: ["description"], message: code("errDescription") });
    }
    if (!value.location && !value.pin) {
      context.addIssue({ code: "custom", path: ["location"], message: code("errAddress") });
    }
  });

export type EnquiryInput = z.input<typeof enquirySchema>;
export type EnquiryField = keyof EnquiryInput;

// One error per field.
export function enquiryErrors(input: EnquiryInput) {
  const errors: Partial<Record<EnquiryField, ErrorText>> = {};
  const result = enquirySchema.safeParse(input);
  for (const issue of result.error?.issues ?? []) {
    errors[issue.path[0] as EnquiryField] ??= issue.message as ErrorText;
  }
  // zod skips the last two rules while other fields are wrong, so repeat them here.
  if (!input.description.trim() && !input.hasVoice) errors.description = "errDescription";
  if (!input.location.trim() && !input.pin) errors.location = "errAddress";
  return errors;
}
