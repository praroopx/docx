import { TiptapTransformer } from "@hocuspocus/transformer";
import { extensions, IMPORT_MAX_BYTES, IMPORT_TYPES, type JSONContent, TITLE_MAX } from "@docx/editor";
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import { marked } from "marked";
import { encodeStateAsUpdate } from "yjs";
import { HttpError } from "./errors.ts";
import type { PdfResult } from "./pdf.ts";

const MAX_UNZIPPED = 50 * 1024 * 1024;

export async function importFile(file: File): Promise<{ title: string; ydoc: Uint8Array }> {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!(IMPORT_TYPES as readonly string[]).includes(extension)) {
    throw new HttpError(415, `We can import ${IMPORT_TYPES.join(", ")} files. "${file.name}" is a different type.`);
  }
  if (file.size > IMPORT_MAX_BYTES) throw new HttpError(413, "That file is over 2 MB. Try a smaller one.");
  if (file.size === 0) throw new HttpError(422, "That file is empty.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const content = extension === ".docx" ? await fromDocx(bytes) : extension === ".pdf" ? await fromPdf(bytes) : fromText(bytes, extension);
  const title = file.name.slice(0, -extension.length).trim().slice(0, TITLE_MAX) || "Imported document";
  return { title, ydoc: encodeStateAsUpdate(TiptapTransformer.toYdoc(content, "default", extensions)) };
}

function fromText(bytes: Buffer, extension: string): JSONContent {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new HttpError(422, "We could not read that as text. Save it as UTF-8 and try again.");
  }
  if (text.includes("\0")) throw new HttpError(422, "That does not look like a text file.");
  if (extension === ".md") return generateJSON(marked.parse(text, { async: false }), extensions);
  return {
    type: "doc",
    content: text.replace(/\r\n?/g, "\n").trimEnd().split("\n").map((line) => ({
      type: "paragraph",
      ...(line && { content: [{ type: "text", text: line }] }),
    })),
  };
}

async function fromDocx(bytes: Buffer): Promise<JSONContent> {
  const broken = new HttpError(422, "We could not open that .docx file. It may be damaged or password protected.");
  if (bytes.toString("latin1", 0, 2) !== "PK") throw broken;
  if (unzippedSize(bytes) > MAX_UNZIPPED) throw new HttpError(413, "That file is too large once opened.");
  try {
    const { value } = await mammoth.convertToHtml({ buffer: bytes }, { styleMap: ["u => u"] });
    return generateJSON(value, extensions);
  } catch {
    throw broken;
  }
}

const PDF_ERRORS = {
  locked: "That PDF is password protected. Remove the password and try again.",
  long: "That PDF has more than 100 pages. Try a shorter one.",
  "no-text": "That PDF has no text we can read. It may be a scan.",
};
let pdfQueue: Promise<unknown> = Promise.resolve();

/** Reads PDFs one at a time in a separate process, so a huge or hostile one cannot freeze live editing. */
function fromPdf(bytes: Buffer): Promise<JSONContent> {
  const result = pdfQueue.then(async () => {
    const reader = Bun.spawn([process.execPath, `${import.meta.dir}/pdf.ts`], { stdin: bytes, stderr: "ignore", env: {}, timeout: 30_000, maxBuffer: 10 * 1024 * 1024 });
    const output = await new Response(reader.stdout).text();
    if ((await reader.exited) !== 0) throw new HttpError(422, "We could not open that PDF. It may be damaged or too complex.");
    const pdf = JSON.parse(output) as PdfResult;
    if ("error" in pdf) throw new HttpError(422, PDF_ERRORS[pdf.error]);
    return pdf.content;
  });
  pdfQueue = result.catch(() => {});
  return result;
}

/** Adds up the sizes in the zip's file index, so a small file cannot unpack into gigabytes. */
function unzippedSize(zip: Buffer) {
  let total = 0;
  for (let at = zip.indexOf("PK\x01\x02"); at !== -1 && at + 28 <= zip.length; at = zip.indexOf("PK\x01\x02", at + 4)) {
    total += zip.readUInt32LE(at + 24);
  }
  return total;
}
