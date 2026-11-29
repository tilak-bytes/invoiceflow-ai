import Invoice from "../models/Invoice.js";
import PurchaseOrder from "../models/PurchaseOrder.js";
import Vendor from "../models/Vendor.js";
import { extractTextFromPdf } from "../services/pdfService.js";
import { extractInvoiceWithGemini } from "../services/geminiService.js";
import { validateAndDecide } from "../services/validationService.js";

/**
 * POST /api/invoices/process
 * Accepts a PDF upload, extracts text, runs Gemini AI extraction,
 * matches PO, runs validation rules, saves to MongoDB, and returns full report.
 */
export async function processInvoice(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: "No PDF file uploaded. Please select or drag-and-drop an invoice PDF.",
      });
    }

    const { originalname, size, buffer, mimetype } = req.file;
    const isPdfMime =
      mimetype === "application/pdf" ||
      mimetype === "application/x-pdf" ||
      originalname.toLowerCase().endsWith(".pdf");

    if (!isPdfMime) {
      return res.status(400).json({
        error: "Invalid file type. Only PDF files (.pdf) are supported.",
      });
    }

    // Step 1: PDF Extraction
    let pdfResult;
    try {
      pdfResult = await extractTextFromPdf(buffer);
    } catch (pdfErr) {
      return res.status(400).json({
        error: pdfErr.message || "Invalid or corrupted PDF file.",
      });
    }

    // Step 2: Gemini AI Extraction (only if PDF is readable)
    let extractionResult = null;
    let extractionError = null;
    if (pdfResult.isReadable) {
      try {
        extractionResult = await extractInvoiceWithGemini(pdfResult.text);
      } catch (aiErr) {
        extractionError = aiErr;
      }
    }

    // Steps 3, 4, 5: PO Matching, Validation Engine, and Deterministic Final Decision
    const reportPayload = await validateAndDecide({
      fileName: originalname,
      fileSize: size,
      pdfResult,
      extractionResult,
      extractionError,
    });

    // Step 6: Save Results to MongoDB
    const savedInvoice = await Invoice.create(reportPayload);

    return res.status(201).json({
      invoice: savedInvoice,
    });
  } catch (error) {
    console.error("Error processing invoice:", error);
    return res.status(500).json({
      error: "Failed to process invoice due to an internal server error.",
      details: error.message,
    });
  }
}

/**
 * GET /api/invoices/stats
 * Returns live MongoDB statistics and recent invoices for Dashboard.
 */
export async function getDashboardStats(req, res) {
  try {
    const [total, approved, rejected, needsReview, recentInvoices] = await Promise.all([
      Invoice.countDocuments(),
      Invoice.countDocuments({ decision: "APPROVED" }),
      Invoice.countDocuments({ decision: "REJECTED" }),
      Invoice.countDocuments({ decision: "NEEDS REVIEW" }),
      Invoice.find()
        .sort({ processedAt: -1, createdAt: -1 })
        .limit(8)
        .select("fileName extractedData decision decisionReason extractionMode processedAt createdAt"),
    ]);

    return res.json({
      stats: {
        total,
        approved,
        rejected,
        needsReview,
      },
      recentInvoices,
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return res.status(500).json({
      error: "Failed to load dashboard statistics from MongoDB.",
      details: error.message,
    });
  }
}

/**
 * GET /api/invoices
 * Lists all processed invoices with optional search (`q`) and `status` filter.
 */
export async function listInvoices(req, res) {
  try {
    const { q = "", status = "ALL" } = req.query;
    const filter = {};

    if (status && status !== "ALL") {
      filter.decision = status;
    }

    const trimmedQuery = String(q).trim();
    if (trimmedQuery) {
      const regex = new RegExp(trimmedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { "extractedData.invoiceNumber": regex },
        { "extractedData.vendorName": regex },
        { "extractedData.poNumber": regex },
        { fileName: regex },
      ];
    }

    const invoices = await Invoice.find(filter)
      .sort({ processedAt: -1, createdAt: -1 })
      .select("fileName extractedData decision decisionReason extractionMode processedAt createdAt");

    return res.json({ invoices });
  } catch (error) {
    console.error("Error listing invoices:", error);
    return res.status(500).json({
      error: "Failed to fetch invoice history.",
      details: error.message,
    });
  }
}

/**
 * GET /api/invoices/:id
 * Returns the complete processing report for a single invoice.
 */
export async function getInvoiceById(req, res) {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ error: "Invoice processing record not found." });
    }
    return res.json({ invoice });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({ error: "Invalid invoice ID format." });
    }
    console.error("Error fetching invoice details:", error);
    return res.status(500).json({
      error: "Failed to fetch invoice details.",
      details: error.message,
    });
  }
}

/**
 * GET /api/invoices/reference-data
 * Exposes seeded Purchase Orders and Vendors (read-only helper for testing/demo).
 */
export async function getReferenceData(req, res) {
  try {
    const [purchaseOrders, vendors] = await Promise.all([
      PurchaseOrder.find().sort({ poNumber: 1 }),
      Vendor.find().sort({ name: 1 }),
    ]);
    return res.json({ purchaseOrders, vendors });
  } catch (error) {
    return res.status(500).json({ error: "Failed to load reference POs and vendors." });
  }
}

/**
 * POST /api/invoices/purchase-orders
 * Registers a vendor (if new) and creates a Purchase Order in MongoDB
 * so new custom invoices can be matched and verified.
 */
export async function createPurchaseOrderWithVendor(req, res) {
  try {
    const {
      poNumber,
      vendorName,
      vendorStatus = "APPROVED",
      orderDate,
      subtotal,
      taxAmount = 0,
      expectedTotal,
      lineItems = [],
    } = req.body;

    const cleanPo = String(poNumber || "").trim().replace(/\s+/g, "").toUpperCase();
    const cleanVendor = String(vendorName || "").trim().replace(/\s+/g, " ");
    const normVendor = cleanVendor.toLowerCase();

    if (!cleanPo || !cleanVendor) {
      return res.status(400).json({ error: "PO Number and Vendor Name are required." });
    }

    const existingPo = await PurchaseOrder.findOne({ poNumber: cleanPo });
    if (existingPo) {
      return res.status(400).json({ error: `Purchase Order ${cleanPo} already exists.` });
    }

    const parsedTotal = Number(expectedTotal);
    if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
      return res.status(400).json({ error: "Expected Total must be a valid non-negative number." });
    }

    const parsedTax = Number.isFinite(Number(taxAmount)) ? Number(taxAmount) : 0;
    const parsedSubtotal = Number.isFinite(Number(subtotal))
      ? Number(subtotal)
      : Math.max(0, parsedTotal - parsedTax);

    let vendorDoc = await Vendor.findOne({ normalizedName: normVendor });
    if (!vendorDoc) {
      vendorDoc = await Vendor.create({
        name: cleanVendor,
        normalizedName: normVendor,
        vendorCode: `VND-${Math.floor(1000 + Math.random() * 9000)}`,
        status: vendorStatus === "UNAPPROVED" ? "UNAPPROVED" : "APPROVED",
        category: "Custom",
      });
    }

    const cleanItems = Array.isArray(lineItems)
      ? lineItems
          .filter((i) => i && String(i.description || "").trim())
          .map((i) => {
            const qty = Number(i.quantity) || 1;
            const unit = Number(i.unitPrice) || 0;
            const total = Number.isFinite(Number(i.total)) ? Number(i.total) : qty * unit;
            return {
              description: String(i.description).trim(),
              quantity: qty,
              unitPrice: unit,
              total,
            };
          })
      : [];

    const po = await PurchaseOrder.create({
      poNumber: cleanPo,
      vendor: vendorDoc._id,
      vendorName: vendorDoc.name,
      orderDate: orderDate || new Date().toISOString().slice(0, 10),
      subtotal: parsedSubtotal,
      taxAmount: parsedTax,
      expectedTotal: parsedTotal,
      lineItems: cleanItems,
    });

    return res.status(201).json({ purchaseOrder: po, vendor: vendorDoc });
  } catch (error) {
    console.error("Error creating Purchase Order:", error);
    return res.status(500).json({
      error: "Failed to create Purchase Order.",
      details: error.message,
    });
  }
}
