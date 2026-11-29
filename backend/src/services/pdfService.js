import "pdfjs-dist/legacy/build/pdf.worker.mjs";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * Validate PDF buffer signature and extract text using Mozilla pdfjs-dist.
 * Preserves line structure by grouping text items by Y coordinate.
 * Flags empty or scanned PDFs (insufficient extractable text) without inventing data.
 */
export async function extractTextFromPdf(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }

  // Verify PDF magic header (%PDF-)
  const header = buffer.subarray(0, 5).toString("ascii");
  if (header !== "%PDF-") {
    throw new Error("Invalid PDF file: missing %PDF- signature.");
  }

  let pdfDoc;
  try {
    const uint8 = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({
      data: uint8,
      verbosity: 0,
      useSystemFonts: true,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    throw new Error(`Failed to parse PDF document: ${err.message}`);
  }

  const pageTexts = [];
  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();

    // Group items into lines by rounded Y coordinate so key-value pairs stay on one line
    const linesMap = new Map();
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const str = item.str;
      if (!str.trim()) continue;
      const y = Math.round(item.transform[5] / 2) * 2;
      if (!linesMap.has(y)) linesMap.set(y, []);
      linesMap.get(y).push({ x: item.transform[4], str });
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const items = linesMap.get(y).sort((a, b) => a.x - b.x);
      return items.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();
    });

    pageTexts.push(lines.join("\n"));
  }

  const rawText = pageTexts.join("\n\n").trim();
  const alphanumericCount = (rawText.match(/[a-zA-Z0-9]/g) || []).length;
  const isReadable = rawText.length >= 30 && alphanumericCount >= 20;

  return {
    text: rawText,
    pageCount: pdfDoc.numPages || 0,
    isReadable,
    alphanumericCount,
    unreadableReason: isReadable
      ? null
      : "The PDF contains little or no extractable text (it may be a scanned image or blank document). Manual review is required.",
  };
}
