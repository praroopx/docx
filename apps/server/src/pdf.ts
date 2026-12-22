import type { JSONContent } from "@docx/editor";
import { getDocumentProxy } from "unpdf";

const MAX_PAGES = 100;
export type PdfResult = { content: JSONContent } | { error: "locked" | "long" | "no-text" };
type Line = { text: string; size: number; left: number; right: number; y: number; page: number };

/**
 * A PDF stores positioned words, not paragraphs, so structure is worked out from the layout:
 * larger text is a heading, and a line continues a paragraph if the one before it ran to the edge.
 */
export async function readPdf(bytes: Uint8Array): Promise<PdfResult> {
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes);
  } catch (error) {
    if ((error as Error).name === "PasswordException") return { error: "locked" };
    throw error;
  }
  if (pdf.numPages > MAX_PAGES) return { error: "long" };
  const lines: Line[] = [];
  for (let page = 1; page <= pdf.numPages; page++) lines.push(...(await readLines(await pdf.getPage(page), page)));
  return lines.length ? { content: toDocument(lines) } : { error: "no-text" };
}

async function readLines(page: Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>, number: number) {
  const lines: Line[] = [];
  for (const item of (await page.getTextContent()).items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [left, y, size] = [item.transform[4], item.transform[5], item.height || Math.abs(item.transform[3])] as [number, number, number];
    const last = lines.at(-1);
    if (last && Math.abs(last.y - y) < Math.max(size, last.size) / 2 && left >= last.left) {
      last.text += (left - last.right > size * 0.15 ? " " : "") + item.str;
      last.right = left + item.width;
      last.size = Math.max(last.size, size);
    } else lines.push({ text: item.str, size, left, right: left + item.width, y, page: number });
  }
  return lines.map((line) => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }));
}

function toDocument(lines: Line[]): JSONContent {
  const body = mostCommon(lines.map((line) => [Math.round(line.size), line.text.length]));
  const edge = Math.max(...lines.map((line) => line.right));
  const content: JSONContent[] = [];
  let previous: Line | undefined;
  let open: { text: string } | undefined; // The text node that the next line may continue.

  for (const line of lines) {
    const bullet = /^[•●▪◦‣○■*–-]\s+/.exec(line.text)?.[0];
    const number = /^\d{1,3}[.)]\s+/.exec(line.text)?.[0];
    const ratio = line.size / body;
    const level = ratio >= 1.7 ? 1 : ratio >= 1.3 ? 2 : ratio >= 1.12 ? 3 : 0;
    const continues = previous && open && !bullet && !number
      && Math.abs(previous.size - line.size) < 1
      && previous.right > edge * 0.82
      && (previous.page !== line.page || previous.y - line.y < line.size * 2.2);
    if (continues) {
      open!.text += (open!.text.endsWith("-") ? "" : " ") + line.text;
    } else {
      const node = { type: "text", text: line.text.slice((bullet ?? number ?? "").length) };
      open = node;
      if (bullet || number) {
        const type = bullet ? "bulletList" : "orderedList";
        const item = { type: "listItem", content: [{ type: "paragraph", content: [node] }] };
        const list = content.at(-1);
        if (list?.type === type) list.content!.push(item);
        else content.push({ type, ...(number && { attrs: { start: Number.parseInt(number) } }), content: [item] });
      } else content.push({ type: level ? "heading" : "paragraph", ...(level && { attrs: { level } }), content: [node] });
    }
    previous = line;
  }
  return { type: "doc", content };
}

function mostCommon(weighted: [value: number, weight: number][]) {
  const totals = new Map<number, number>();
  for (const [value, weight] of weighted) totals.set(value, (totals.get(value) ?? 0) + weight);
  return [...totals].sort((a, b) => b[1] - a[1])[0]![0];
}

// Run as its own process by import.ts.
if (import.meta.main) console.log(JSON.stringify(await readPdf(new Uint8Array(await Bun.stdin.arrayBuffer()))));
