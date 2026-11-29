import { GoogleGenAI, Type } from "@google/genai";

const REQUIRED_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    invoiceNumber: { type: Type.STRING, nullable: true },
    vendorName: { type: Type.STRING, nullable: true },
    invoiceDate: { type: Type.STRING, nullable: true },
    poNumber: { type: Type.STRING, nullable: true },
    subtotal: { type: Type.NUMBER, nullable: true },
    taxAmount: { type: Type.NUMBER, nullable: true },
    totalAmount: { type: Type.NUMBER, nullable: true },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unitPrice: { type: Type.NUMBER },
          total: { type: Type.NUMBER },
        },
        required: ["description", "quantity", "unitPrice", "total"],
      },
    },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    "invoiceNumber",
    "vendorName",
    "invoiceDate",
    "poNumber",
    "subtotal",
    "taxAmount",
    "totalAmount",
    "lineItems",
    "missingFields",
  ],
};

function cleanString(val) {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  if (!str || ["null", "none", "n/a", "na", "unknown", "missing"].includes(str.toLowerCase())) {
    return null;
  }
  return str;
}

function cleanNumber(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[$,\s]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Validate and normalize extracted invoice payload so missing fields are explicitly null.
 */
export function normalizeExtractedPayload(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI response is not a valid JSON object.");
  }

  const invoiceNumber = cleanString(raw.invoiceNumber);
  const vendorName = cleanString(raw.vendorName);
  const invoiceDate = cleanString(raw.invoiceDate);
  const poNumber = cleanString(raw.poNumber);
  const subtotal = cleanNumber(raw.subtotal);
  const taxAmount = cleanNumber(raw.taxAmount);
  const totalAmount = cleanNumber(raw.totalAmount);

  const lineItems = Array.isArray(raw.lineItems)
    ? raw.lineItems
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          description: cleanString(item.description) || "Unspecified item",
          quantity: cleanNumber(item.quantity) ?? 0,
          unitPrice: cleanNumber(item.unitPrice) ?? 0,
          total: cleanNumber(item.total) ?? 0,
        }))
    : [];

  const computedMissing = [];
  if (!invoiceNumber) computedMissing.push("invoiceNumber");
  if (!vendorName) computedMissing.push("vendorName");
  if (!invoiceDate) computedMissing.push("invoiceDate");
  if (!poNumber) computedMissing.push("poNumber");
  if (totalAmount === null) computedMissing.push("totalAmount");

  const aiMissing = Array.isArray(raw.missingFields)
    ? raw.missingFields.map((f) => String(f).trim()).filter(Boolean)
    : [];

  const missingFields = Array.from(new Set([...aiMissing, ...computedMissing]));

  return {
    invoiceNumber,
    vendorName,
    invoiceDate,
    poNumber,
    subtotal,
    taxAmount,
    totalAmount,
    lineItems,
    missingFields,
  };
}

/**
 * Deterministic development fallback parser when GEMINI_API_KEY is not configured.
 * Explicitly labelled as DEV_FALLBACK so it never masquerades as Gemini output.
 */
export function parseInvoiceDevFallback(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const matchField = (regex) => {
    for (const line of lines) {
      const m = line.match(regex);
      if (m && m[1]) return m[1].trim();
    }
    return null;
  };

  const invoiceNumber = matchField(/^(?:Invoice\s*(?:Number|No\.?|#))\s*[:\-]\s*(.+)$/i);
  const vendorName = matchField(/^(?:Vendor(?:\s*Name)?|From|Supplier)\s*[:\-]\s*(.+)$/i);
  const invoiceDate = matchField(/^(?:Invoice\s*Date|Date)\s*[:\-]\s*(.+)$/i);
  const poNumber = matchField(/^(?:PO\s*(?:Number|No\.?|#)|Purchase\s*Order(?:\s*#)?)\s*[:\-]\s*(.+)$/i);
  const subtotalRaw = matchField(/^Subtotal\s*[:\-]\s*\$?([\d,]+\.?\d*)$/i);
  const taxRaw = matchField(/^(?:Tax(?:\s*Amount)?)\s*[:\-]\s*\$?([\d,]+\.?\d*)$/i);
  const totalRaw = matchField(/^(?:Total(?:\s*Amount)?|Amount\s*Due|Grand\s*Total)\s*[:\-]\s*\$?([\d,]+\.?\d*)$/i);

  // Extract line items formatted like: "Description | Qty | UnitPrice | Total" or "Description   2   $50.00   $100.00"
  const lineItems = [];
  for (const line of lines) {
    const pipeMatch = line.match(/^(.+?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*\$?([\d,]+\.\d{2})\s*\|\s*\$?([\d,]+\.\d{2})$/);
    if (pipeMatch) {
      lineItems.push({
        description: pipeMatch[1].trim(),
        quantity: Number(pipeMatch[2]),
        unitPrice: cleanNumber(pipeMatch[3]) ?? 0,
        total: cleanNumber(pipeMatch[4]) ?? 0,
      });
      continue;
    }

    const spacedMatch = line.match(/^([A-Za-z0-9][A-Za-z0-9\s\-/&(),]+?)\s{2,}(\d+(?:\.\d+)?)\s+\$?([\d,]+\.\d{2})\s+\$?([\d,]+\.\d{2})$/);
    if (spacedMatch) {
      lineItems.push({
        description: spacedMatch[1].trim(),
        quantity: Number(spacedMatch[2]),
        unitPrice: cleanNumber(spacedMatch[3]) ?? 0,
        total: cleanNumber(spacedMatch[4]) ?? 0,
      });
    }
  }

  return normalizeExtractedPayload({
    invoiceNumber,
    vendorName,
    invoiceDate,
    poNumber,
    subtotal: cleanNumber(subtotalRaw),
    taxAmount: cleanNumber(taxRaw),
    totalAmount: cleanNumber(totalRaw),
    lineItems,
    missingFields: [],
  });
}

function isGeminiConfigured() {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  return Boolean(key && key !== "your_gemini_api_key_here");
}

function isTransientError(err) {
  const msg = String(err?.message || "");
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("504") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Extract structured invoice fields from raw PDF text using the official @google/genai SDK.
 * Falls back to a clearly labelled development parser only when GEMINI_API_KEY is unset.
 */
export async function extractInvoiceWithGemini(invoiceText) {
  if (!isGeminiConfigured()) {
    const extractedData = parseInvoiceDevFallback(invoiceText);
    return {
      extractionMode: "DEV_FALLBACK",
      extractedData,
      note: "GEMINI_API_KEY is not configured. Used clearly labelled development fallback parser instead of Gemini AI.",
    };
  }

  const apiKey = process.env.GEMINI_API_KEY.trim();
  const primaryModel = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  const candidateModels = Array.from(
    new Set([primaryModel, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"])
  );
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are an invoice data extraction system. Extract structured fields from the invoice text below.
Rules:
- Return ONLY valid JSON matching the requested schema.
- If a field is missing or not explicitly present in the text, return null (do NOT guess or invent values).
- Put the names of any missing key fields into missingFields.
- Monetary values should be plain numbers without currency symbols.

Invoice Text:
"""
${invoiceText.slice(0, 25000)}
"""`;

  let lastError = null;
  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: REQUIRED_SCHEMA,
            httpOptions: { timeout: 20000 },
          },
        });

        if (!response?.text) {
          throw new Error("Gemini API returned an empty response.");
        }

        let parsedJson;
        try {
          parsedJson = JSON.parse(response.text);
        } catch (parseErr) {
          throw new Error(`Gemini API returned invalid JSON: ${parseErr.message}`);
        }

        const extractedData = normalizeExtractedPayload(parsedJson);
        return {
          extractionMode: "GEMINI_API",
          extractedData,
          note: `Extracted structured fields using ${model}.`,
        };
      } catch (error) {
        lastError = error;
        if (!isTransientError(error)) {
          throw new Error(`Gemini AI extraction failed: ${error.message}`);
        }
        await sleep(800 * (attempt + 1));
      }
    }
  }

  throw new Error(`Gemini AI extraction failed: ${lastError?.message || "Service unavailable"}`);
}
