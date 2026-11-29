import Vendor from "../models/Vendor.js";
import PurchaseOrder from "../models/PurchaseOrder.js";
import Invoice from "../models/Invoice.js";

export function normalizeText(value) {
  if (!value) return null;
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeCode(value) {
  if (!value) return null;
  return String(value).trim().replace(/\s+/g, "").toUpperCase();
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function compareLineItems(invoiceItems = [], poItems = []) {
  if (poItems.length === 0) {
    return { status: "PASSED", detail: "PO has no itemized lines to cross-check." };
  }
  if (invoiceItems.length === 0) {
    return {
      status: "WARNING",
      detail: `Invoice extracted 0 line items while PO lists ${poItems.length} item(s).`,
    };
  }

  const unmatched = [];
  const priceOrQtyMismatches = [];

  for (const poItem of poItems) {
    const poDesc = normalizeText(poItem.description);
    const match = invoiceItems.find((invItem) => {
      const invDesc = normalizeText(invItem.description);
      return invDesc && poDesc && (invDesc === poDesc || invDesc.includes(poDesc) || poDesc.includes(invDesc));
    });

    if (!match) {
      unmatched.push(poItem.description);
      continue;
    }

    const qtyDiff = Math.abs(Number(match.quantity) - Number(poItem.quantity));
    const unitDiff = Math.abs(Number(match.unitPrice) - Number(poItem.unitPrice));
    if (qtyDiff > 0.001 || unitDiff > 0.01) {
      priceOrQtyMismatches.push(
        `${poItem.description} (Inv: ${match.quantity} x $${match.unitPrice}, PO: ${poItem.quantity} x $${poItem.unitPrice})`
      );
    }
  }

  if (unmatched.length > 0 || priceOrQtyMismatches.length > 0) {
    const parts = [];
    if (unmatched.length > 0) parts.push(`Missing/unmatched items: ${unmatched.join(", ")}`);
    if (priceOrQtyMismatches.length > 0) parts.push(`Qty/Price differences: ${priceOrQtyMismatches.join("; ")}`);
    return {
      status: "FAILED",
      detail: parts.join(" | "),
    };
  }

  if (invoiceItems.length !== poItems.length) {
    return {
      status: "WARNING",
      detail: `All ${poItems.length} PO items matched, though invoice contains ${invoiceItems.length} total lines.`,
    };
  }

  return {
    status: "PASSED",
    detail: `All ${poItems.length} line item(s) match PO descriptions, quantities, and unit prices.`,
  };
}

/**
 * Run deterministic PO matching, validation rules, and final decision generation.
 * Gemini never approves financial transactions independently.
 */
export async function validateAndDecide({
  fileName,
  fileSize,
  pdfResult,
  extractionResult,
  extractionError,
}) {
  const tolerancePercent = Number(process.env.AMOUNT_TOLERANCE_PERCENT ?? 2);
  const toleranceAbs = Number(process.env.AMOUNT_TOLERANCE_ABS ?? 5);

  const stages = [
    {
      step: 1,
      name: "PDF Uploaded & Text Extracted",
      status: pdfResult.isReadable ? "COMPLETED" : "WARNING",
      detail: pdfResult.isReadable
        ? `Extracted ${pdfResult.alphanumericCount} alphanumeric characters across ${pdfResult.pageCount} page(s).`
        : pdfResult.unreadableReason,
    },
  ];

  // Short-circuit for unreadable/scanned PDFs
  if (!pdfResult.isReadable) {
    stages.push(
      {
        step: 2,
        name: "AI Extraction",
        status: "FAILED",
        detail: "Skipped extraction because the PDF appears scanned or contains no readable text.",
      },
      {
        step: 3,
        name: "Purchase Order Matching",
        status: "FAILED",
        detail: "Skipped PO matching due to unreadable document.",
      },
      {
        step: 4,
        name: "Validation Checks",
        status: "WARNING",
        detail: "Flagged unreadable document for manual review.",
      },
      {
        step: 5,
        name: "Final Decision",
        status: "WARNING",
        detail: "NEEDS REVIEW — Unreadable or scanned PDF requires manual inspection.",
      }
    );

    return {
      fileName,
      fileSize,
      extractionMode: "FAILED",
      isReadable: false,
      extractedTextPreview: pdfResult.text.slice(0, 500),
      extractedData: {
        invoiceNumber: null,
        vendorName: null,
        invoiceDate: null,
        poNumber: null,
        subtotal: null,
        taxAmount: null,
        totalAmount: null,
        lineItems: [],
        missingFields: ["invoiceNumber", "vendorName", "invoiceDate", "poNumber", "totalAmount"],
      },
      normalizedInvoiceNumber: null,
      normalizedVendorName: null,
      vendorStatus: "UNKNOWN",
      matchedPO: null,
      processingStages: stages,
      validations: [
        {
          key: "document_readability",
          label: "Document Readability",
          status: "FAILED",
          detail: pdfResult.unreadableReason,
        },
      ],
      decision: "NEEDS REVIEW",
      decisionReason:
        "Document text could not be reliably extracted (likely a scanned image or blank PDF). Flagged for manual review without inventing fields.",
      processingError: null,
    };
  }

  // Handle Gemini / extraction failure
  if (extractionError || !extractionResult) {
    const errMsg = extractionError?.message || "Unknown extraction error.";
    stages.push(
      {
        step: 2,
        name: "AI Extraction",
        status: "FAILED",
        detail: errMsg,
      },
      {
        step: 3,
        name: "Purchase Order Matching",
        status: "FAILED",
        detail: "Skipped PO matching because structured extraction failed.",
      },
      {
        step: 4,
        name: "Validation Checks",
        status: "FAILED",
        detail: "Cannot validate incomplete extraction.",
      },
      {
        step: 5,
        name: "Final Decision",
        status: "WARNING",
        detail: "NEEDS REVIEW — Extraction error prevented automated verification.",
      }
    );

    return {
      fileName,
      fileSize,
      extractionMode: "FAILED",
      isReadable: true,
      extractedTextPreview: pdfResult.text.slice(0, 500),
      extractedData: {
        invoiceNumber: null,
        vendorName: null,
        invoiceDate: null,
        poNumber: null,
        subtotal: null,
        taxAmount: null,
        totalAmount: null,
        lineItems: [],
        missingFields: ["invoiceNumber", "vendorName", "invoiceDate", "poNumber", "totalAmount"],
      },
      normalizedInvoiceNumber: null,
      normalizedVendorName: null,
      vendorStatus: "UNKNOWN",
      matchedPO: null,
      processingStages: stages,
      validations: [
        {
          key: "ai_extraction",
          label: "AI Structured Extraction",
          status: "FAILED",
          detail: errMsg,
        },
      ],
      decision: "NEEDS REVIEW",
      decisionReason: `AI extraction failed (${errMsg}). Invoice cannot be approved automatically and requires manual review.`,
      processingError: errMsg,
    };
  }

  const { extractionMode, extractedData, note } = extractionResult;
  stages.push({
    step: 2,
    name:
      extractionMode === "GEMINI_API"
        ? "Invoice Information Extracted (Gemini AI)"
        : "Invoice Information Extracted (Dev Fallback)",
    status: extractionMode === "GEMINI_API" ? "COMPLETED" : "WARNING",
    detail: note,
  });

  const normInvNum = normalizeCode(extractedData.invoiceNumber);
  const normVendor = normalizeText(extractedData.vendorName);
  const normPoNum = normalizeCode(extractedData.poNumber);

  const validations = [];

  // 1. Required fields check (invoiceNumber, vendorName, poNumber, totalAmount)
  const criticalMissing = [];
  if (!extractedData.invoiceNumber) criticalMissing.push("Invoice Number");
  if (!extractedData.vendorName) criticalMissing.push("Vendor Name");
  if (!extractedData.poNumber) criticalMissing.push("PO Number");
  if (extractedData.totalAmount === null) criticalMissing.push("Total Amount");

  if (criticalMissing.length > 0) {
    validations.push({
      key: "required_fields",
      label: "Required Fields",
      status: "FAILED",
      detail: `Missing required field(s): ${criticalMissing.join(", ")}.`,
    });
  } else if (!extractedData.invoiceDate) {
    validations.push({
      key: "required_fields",
      label: "Required Fields",
      status: "WARNING",
      detail: "All core matching fields present, though Invoice Date is missing.",
    });
  } else {
    validations.push({
      key: "required_fields",
      label: "Required Fields",
      status: "PASSED",
      detail: "All required invoice fields (Invoice #, Vendor, PO #, Date, Total) are present.",
    });
  }

  // 2. Duplicate invoice detection (same vendor + same invoice number)
  let duplicateMatch = null;
  if (normInvNum && normVendor) {
    duplicateMatch = await Invoice.findOne({
      normalizedInvoiceNumber: normInvNum,
      normalizedVendorName: normVendor,
    }).sort({ createdAt: -1 });
  }

  if (duplicateMatch) {
    validations.push({
      key: "duplicate_check",
      label: "Duplicate Invoice Detection",
      status: "FAILED",
      detail: `Duplicate detected: Invoice ${extractedData.invoiceNumber} from ${extractedData.vendorName} was already processed on ${new Date(
        duplicateMatch.processedAt
      ).toLocaleDateString()} (Status: ${duplicateMatch.decision}).`,
    });
  } else if (!normInvNum || !normVendor) {
    validations.push({
      key: "duplicate_check",
      label: "Duplicate Invoice Detection",
      status: "WARNING",
      detail: "Cannot reliably run duplicate check without both Vendor Name and Invoice Number.",
    });
  } else {
    validations.push({
      key: "duplicate_check",
      label: "Duplicate Invoice Detection",
      status: "PASSED",
      detail: "No prior invoice with this vendor and invoice number exists.",
    });
  }

  // 3. Vendor verification
  let vendorDoc = null;
  let vendorStatus = "UNKNOWN";
  if (normVendor) {
    vendorDoc = await Vendor.findOne({ normalizedName: normVendor });
    if (vendorDoc) {
      vendorStatus = vendorDoc.status;
    }
  }

  if (vendorStatus === "APPROVED") {
    validations.push({
      key: "vendor_verification",
      label: "Vendor Verification",
      status: "PASSED",
      detail: `${vendorDoc.name} (${vendorDoc.vendorCode}) is an approved vendor.`,
    });
  } else if (vendorStatus === "UNAPPROVED") {
    validations.push({
      key: "vendor_verification",
      label: "Vendor Verification",
      status: "FAILED",
      detail: `${vendorDoc.name} (${vendorDoc.vendorCode}) is explicitly marked UNAPPROVED in the vendor registry.`,
    });
  } else {
    validations.push({
      key: "vendor_verification",
      label: "Vendor Verification",
      status: "WARNING",
      detail: extractedData.vendorName
        ? `Vendor "${extractedData.vendorName}" was not found in the approved vendor directory.`
        : "Vendor name missing; cannot verify vendor status.",
    });
  }

  // 4. Purchase Order matching
  let poDoc = null;
  if (normPoNum) {
    poDoc = await PurchaseOrder.findOne({ poNumber: normPoNum });
  }

  let matchedPO = null;
  let poVendorMismatch = false;
  let amountMismatch = false;
  let lineItemMismatch = false;

  if (!normPoNum) {
    validations.push({
      key: "po_matching",
      label: "Purchase Order Match",
      status: "FAILED",
      detail: "No PO number was found on the invoice.",
    });
    stages.push({
      step: 3,
      name: "Purchase Order Matching",
      status: "FAILED",
      detail: "Missing PO number on invoice; cannot match against Purchase Orders.",
    });
  } else if (!poDoc) {
    validations.push({
      key: "po_matching",
      label: "Purchase Order Match",
      status: "FAILED",
      detail: `Purchase Order "${normPoNum}" does not exist in the system.`,
    });
    stages.push({
      step: 3,
      name: "Purchase Order Matching",
      status: "FAILED",
      detail: `No Purchase Order record found matching ${normPoNum}.`,
    });
  } else {
    matchedPO = {
      poId: poDoc._id,
      poNumber: poDoc.poNumber,
      vendorName: poDoc.vendorName,
      orderDate: poDoc.orderDate,
      subtotal: poDoc.subtotal,
      taxAmount: poDoc.taxAmount,
      expectedTotal: poDoc.expectedTotal,
      lineItems: poDoc.lineItems,
    };

    const poNormVendor = normalizeText(poDoc.vendorName);
    if (!normVendor || poNormVendor !== normVendor) {
      poVendorMismatch = true;
      validations.push({
        key: "po_matching",
        label: "Purchase Order Match",
        status: "FAILED",
        detail: `PO ${poDoc.poNumber} belongs to "${poDoc.vendorName}", which does not match invoice vendor "${
          extractedData.vendorName || "N/A"
        }".`,
      });
    } else {
      validations.push({
        key: "po_matching",
        label: "Purchase Order Match",
        status: "PASSED",
        detail: `Matched ${poDoc.poNumber} for ${poDoc.vendorName} (Expected Total: $${poDoc.expectedTotal.toFixed(2)}).`,
      });
    }

    stages.push({
      step: 3,
      name: "Purchase Order Matching",
      status: poVendorMismatch ? "WARNING" : "COMPLETED",
      detail: poVendorMismatch
        ? `Found ${poDoc.poNumber}, but vendor name differs (${poDoc.vendorName} vs ${extractedData.vendorName || "N/A"}).`
        : `Identified matching Purchase Order ${poDoc.poNumber}.`,
    });

    // 5. Line items comparison
    const lineCheck = compareLineItems(extractedData.lineItems, poDoc.lineItems);
    if (lineCheck.status === "FAILED") {
      lineItemMismatch = true;
    }
    validations.push({
      key: "line_items",
      label: "Line Item Comparison",
      status: lineCheck.status,
      detail: lineCheck.detail,
    });

    // 6. Financial amount validation against configurable tolerance
    if (extractedData.totalAmount === null) {
      amountMismatch = true;
      validations.push({
        key: "amount_comparison",
        label: "Financial Amount Validation",
        status: "FAILED",
        detail: "Invoice total amount is missing; cannot compare against PO total.",
      });
    } else {
      const diff = round2(Math.abs(extractedData.totalAmount - poDoc.expectedTotal));
      const allowedPctDelta = round2((poDoc.expectedTotal * tolerancePercent) / 100);
      const allowedDelta = poDoc.expectedTotal > 0 ? Math.max(toleranceAbs, allowedPctDelta) : toleranceAbs;
      // If toleranceAbs is $5 and PO is $1000, allowedPctDelta is $20 -> allowedDelta = $20.
      // Let's keep tolerance clear and explicit in the message.
      if (diff > allowedDelta) {
        amountMismatch = true;
        validations.push({
          key: "amount_comparison",
          label: "Financial Amount Validation",
          status: "FAILED",
          detail: `Invoice total ($${extractedData.totalAmount.toFixed(
            2
          )}) differs from PO total ($${poDoc.expectedTotal.toFixed(2)}) by $${diff.toFixed(
            2
          )}, exceeding allowed tolerance ($${allowedDelta.toFixed(2)} / ${tolerancePercent}% or $${toleranceAbs}).`,
        });
      } else {
        validations.push({
          key: "amount_comparison",
          label: "Financial Amount Validation",
          status: "PASSED",
          detail: `Invoice total ($${extractedData.totalAmount.toFixed(2)}) matches PO total ($${poDoc.expectedTotal.toFixed(
            2
          )}) within tolerance (variance: $${diff.toFixed(2)}, limit: $${allowedDelta.toFixed(2)}).`,
        });
      }
    }
  }

  // Deterministic Final Decision Engine
  let decision;
  let decisionReason;

  if (duplicateMatch) {
    decision = "REJECTED";
    decisionReason = `Rejected as a duplicate submission: Invoice ${extractedData.invoiceNumber} from ${extractedData.vendorName} was already processed previously.`;
  } else if (vendorStatus === "UNAPPROVED") {
    decision = "REJECTED";
    decisionReason = `Rejected because vendor "${vendorDoc.name}" is explicitly marked as UNAPPROVED in the vendor registry.`;
  } else if (criticalMissing.length > 0) {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review because required field(s) are missing: ${criticalMissing.join(", ")}.`;
  } else if (!poDoc) {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review because no matching Purchase Order was found for PO number "${extractedData.poNumber}".`;
  } else if (vendorStatus !== "APPROVED") {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review because vendor "${extractedData.vendorName}" is not in the approved vendor list.`;
  } else if (poVendorMismatch) {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review because the vendor on the invoice ("${extractedData.vendorName}") does not match the vendor on PO ${poDoc.poNumber} ("${poDoc.vendorName}").`;
  } else if (amountMismatch) {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review due to a financial amount mismatch between the invoice ($${extractedData.totalAmount?.toFixed(
      2
    )}) and PO ${poDoc.poNumber} ($${poDoc.expectedTotal.toFixed(2)}).`;
  } else if (lineItemMismatch) {
    decision = "NEEDS REVIEW";
    decisionReason = `Flagged for review because one or more invoice line items do not match PO ${poDoc.poNumber}.`;
  } else {
    decision = "APPROVED";
    decisionReason = `Approved: All required fields are present, ${vendorDoc.name} is an approved vendor, PO ${poDoc.poNumber} matched cleanly, financial amounts are within tolerance, and no duplicate was found.`;
  }

  const hasFailures = validations.some((v) => v.status === "FAILED");
  const hasWarnings = validations.some((v) => v.status === "WARNING");

  stages.push(
    {
      step: 4,
      name: "Validation Rules Executed",
      status: hasFailures ? "FAILED" : hasWarnings ? "WARNING" : "COMPLETED",
      detail: `${validations.filter((v) => v.status === "PASSED").length}/${validations.length} checks passed.`,
    },
    {
      step: 5,
      name: "Final Decision Generated",
      status: decision === "APPROVED" ? "COMPLETED" : decision === "REJECTED" ? "FAILED" : "WARNING",
      detail: `${decision} — ${decisionReason}`,
    }
  );

  return {
    fileName,
    fileSize,
    extractionMode,
    isReadable: true,
    extractedTextPreview: pdfResult.text.slice(0, 500),
    extractedData,
    normalizedInvoiceNumber: normInvNum,
    normalizedVendorName: normVendor,
    vendorStatus,
    matchedPO,
    processingStages: stages,
    validations,
    decision,
    decisionReason,
    processingError: null,
  };
}
