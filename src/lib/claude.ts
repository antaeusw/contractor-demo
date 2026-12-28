import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import readExcelFile from "read-excel-file/node";
import type { z } from "zod";
import { OwnerError } from "./owner-action";
import type { OwnerTexts } from "./owner-texts";

const MODEL = "claude-sonnet-5-5";

// PDFs and photos go to Claude as they are.
export function fileContent(bytes: Buffer, extension: string): Anthropic.Beta.BetaContentBlockParam {
  const data = bytes.toString("base64");
  return extension === "pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
    : { type: "image", source: { type: "base64", media_type: "image/jpeg", data } };
}

// Excel and CSV go as text.
export async function sheetToText(bytes: Buffer, extension: string) {
  let text: string;
  try {
    text = extension === "xlsx" ? await excelToText(bytes) : csvToText(bytes);
  } catch (error) {
    console.error("Could not open the file:", error);
    throw new OwnerError("errFileOpen");
  }
  if (!text.trim()) throw new OwnerError("errFileEmpty");
  return text;
}

async function excelToText(bytes: Buffer) {
  const sheets = await readExcelFile(bytes);
  return sheets
    .map(({ sheet, data }) => {
      const rows = data
        .map((row) =>
          row
            .map((cell) =>
              cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? ""),
            )
            .join("\t")
            .trimEnd(),
        )
        .filter(Boolean);
      return rows.length ? `Hoja: ${sheet}\n${rows.join("\n")}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

// Spanish Excel often saves CSV in the older Windows encoding.
function csvToText(bytes: Buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// Asks Claude for an answer that follows the schema.
export async function askClaude<T extends z.ZodType>(request: {
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  schema: T;
  maxTokens: number;
  tooLongMessage: keyof OwnerTexts;
}): Promise<z.infer<T>> {
  try {
    const response = await new Anthropic({ timeout: 240_000, maxRetries: 1 }).beta.messages.parse({
      model: MODEL,
      max_tokens: request.maxTokens,
      // If a safety filter wrongly declines a file, another Claude model answers.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(request.schema) },
      system: request.system,
      messages: [{ role: "user", content: request.content }],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      console.error("Claude stopped early:", response.stop_reason);
      throw new OwnerError(request.tooLongMessage);
    }
    return response.parsed_output;
  } catch (error) {
    if (error instanceof OwnerError) throw error;
    console.error("Claude could not read the file:", error);
    if (error instanceof Anthropic.AuthenticationError) {
      throw new OwnerError("errClaudeKey");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new OwnerError("errBusy");
    }
    if (error instanceof Anthropic.BadRequestError) {
      throw new OwnerError("errClaudeRefused");
    }
    if (error instanceof Anthropic.APIError) {
      throw new OwnerError("errClaudeFailed");
    }
    // The answer did not fit the format, usually because it was cut short.
    throw new OwnerError(request.tooLongMessage);
  }
}
