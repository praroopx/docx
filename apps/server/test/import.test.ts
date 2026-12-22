import { expect, test } from "bun:test";
import { applyUpdate, Doc } from "yjs";
import { importFile } from "../src/import.ts";

const read = async (name: string, content: string | Uint8Array) => {
  const { title, ydoc } = await importFile(new File([content as never], name));
  const doc = new Doc();
  applyUpdate(doc, ydoc);
  return { title, xml: doc.getXmlFragment("default").toString() };
};
const status = (name: string, content: string | Uint8Array) => importFile(new File([content as never], name)).then(() => 200, (e) => e.status);

test("Markdown keeps headings, lists and bold, and drops scripts", async () => {
  const { title, xml } = await read("Q1 plan.md", "# Goals\n\nShip **fast**\n\n- one\n- two\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))");
  expect(title).toBe("Q1 plan");
  expect(xml).toContain('<heading level="1">Goals</heading>');
  expect(xml).toMatch(/<bold[^>]*>fast<\/bold>/);
  expect(xml.toLowerCase().match(/<listitem/g)).toHaveLength(2);
  expect(xml).not.toContain("alert");
});

test("plain text keeps its lines and is never read as HTML", async () => {
  const { xml } = await read("notes.TXT", "first\r\n<b>second</b>\n");
  expect(xml).toContain("first");
  expect(xml).toContain("<b>second</b>");
  expect(xml.match(/<paragraph/g)).toHaveLength(2);
});

test("Word files keep headings, bold, underline and lists", async () => {
  const { xml } = await read("brief.docx", await Bun.file(`${import.meta.dir}/fixtures/sample.docx`).bytes());
  expect(xml).toContain('<heading level="1">Project brief</heading>');
  expect(xml).toMatch(/<bold[^>]*>bold words<\/bold>/);
  expect(xml).toMatch(/<underline[^>]*>underlined words<\/underline>/);
  expect(xml.toLowerCase()).toContain("<bulletlist");
});

test("PDFs keep headings and lists, and wrapped lines become one paragraph", async () => {
  const { xml } = await read("launch.pdf", await Bun.file(`${import.meta.dir}/fixtures/sample.pdf`).bytes());
  expect(xml).toContain('<heading level="1">Launch notes</heading>');
  expect(xml).toContain('<heading level="2">Next steps</heading>');
  expect(xml).toContain("<paragraph>This opening paragraph is long enough that it has to wrap over more than one line on the page, which lets the test prove that wrapped lines are joined back into one paragraph instead of being split.</paragraph><paragraph>Short second paragraph.</paragraph>");
  expect(xml.toLowerCase().match(/<listitem/g)).toHaveLength(4);
});

test("bad files fail with the right error", async () => {
  expect(await status("photo.png", "x")).toBe(415);
  expect(await status("empty.txt", "")).toBe(422);
  expect(await status("big.txt", "a".repeat(2 * 1024 * 1024 + 1))).toBe(413);
  expect(await status("fake.docx", "not a zip")).toBe(422);
  expect(await status("broken.docx", "PK but nothing else")).toBe(422);
  expect(await status("fake.pdf", "not a pdf")).toBe(422);
  expect(await status("scan.pdf", await Bun.file(`${import.meta.dir}/fixtures/no-text.pdf`).bytes())).toBe(422);
  expect(await status("binary.txt", new Uint8Array([0xff, 0xfe, 0x00]))).toBe(422);
});
