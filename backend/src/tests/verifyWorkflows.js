import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Invoice from "../models/Invoice.js";
import { extractTextFromPdf } from "../services/pdfService.js";
import { extractInvoiceWithGemini } from "../services/geminiService.js";
import { validateAndDecide } from "../services/validationService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_PDF_DIR = path.resolve(__dirname, "../../sample-invoices");

async function runCase(filename, expectedDecision) {
  const filePath = path.join(SAMPLE_PDF_DIR, filename);
  const buffer = fs.readFileSync(filePath);
  const pdfResult = await extractTextFromPdf(buffer);

  let extractionResult = null;
  let extractionError = null;
  if (pdfResult.isReadable) {
    try {
      extractionResult = await extractInvoiceWithGemini(pdfResult.text);
    } catch (err) {
      extractionError = err;
    }
  }

  const report = await validateAndDecide({
    fileName: filename,
    fileSize: buffer.length,
    pdfResult,
    extractionResult,
    extractionError,
  });

  const saved = await Invoice.create(report);
  const pass = saved.decision === expectedDecision;
  console.log(
    `[${pass ? "PASS" : "FAIL"}] ${filename} => ${saved.decision} (expected ${expectedDecision}) | Mode: ${saved.extractionMode} | Reason: ${saved.decisionReason}`
  );
  if (!pass) {
    console.error("Validations:", saved.validations);
    process.exitCode = 1;
  }
  return saved;
}

async function main() {
  await connectDB();
  await Invoice.deleteMany({});

  await runCase("01-normal-approved-apex.pdf", "APPROVED");
  await runCase("02-edge-amount-mismatch-novatech.pdf", "NEEDS REVIEW");
  await runCase("03-edge-missing-info-summit.pdf", "NEEDS REVIEW");
  await runCase("04-unapproved-vendor-shadowprint.pdf", "REJECTED");
  await runCase("05-edge-duplicate-apex.pdf", "REJECTED");
  await runCase("06-unreadable-scanned-empty.pdf", "NEEDS REVIEW");

  // Clean up test invoices after verification so seed state stays clean (or keep? let's clean test invoices so user can upload them fresh, or keep? Wait: keeping them or resetting is fine; let's reset invoices so demo starts clean, or leave 1-2? Leaving clean or leaving test runs: let's clear and re-verify).
  await Invoice.deleteMany({});
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
