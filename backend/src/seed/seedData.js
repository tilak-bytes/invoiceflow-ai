import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import { connectDB } from "../config/db.js";
import Vendor from "../models/Vendor.js";
import PurchaseOrder from "../models/PurchaseOrder.js";
import Invoice from "../models/Invoice.js";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_PDF_DIR = path.resolve(__dirname, "../../sample-invoices");

function createInvoicePdf(filePath, data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    if (data.blank) {
      // Simulate a scanned/unreadable PDF with no extractable text
      doc.rect(50, 50, 495, 700).stroke("#e5e7eb");
      doc.end();
      stream.on("finish", resolve);
      stream.on("error", reject);
      return;
    }

    doc.fontSize(20).font("Helvetica-Bold").text("INVOICE", 50, 50);
    doc.fontSize(10).font("Helvetica").fillColor("#4b5563").text("Generated Test Invoice for InvoiceFlow AI", 50, 76);

    doc.fillColor("#111827").fontSize(11);
    let y = 115;

    const addField = (label, value) => {
      if (value === undefined || value === null) return;
      doc.font("Helvetica-Bold").text(`${label}: `, 50, y, { continued: true });
      doc.font("Helvetica").text(String(value));
      y += 20;
    };

    addField("Vendor Name", data.vendorName);
    addField("Invoice Number", data.invoiceNumber);
    addField("Invoice Date", data.invoiceDate);
    addField("PO Number", data.poNumber);

    y += 15;
    doc.font("Helvetica-Bold").fontSize(11).text("Line Items", 50, y);
    y += 18;

    doc.font("Helvetica-Bold").fontSize(10);
    doc.text("Description", 50, y);
    doc.text("Qty", 300, y);
    doc.text("Unit Price", 370, y);
    doc.text("Total", 460, y);
    y += 14;
    doc.moveTo(50, y).lineTo(540, y).stroke("#d1d5db");
    y += 10;

    doc.font("Helvetica").fontSize(10);
    for (const item of data.lineItems || []) {
      doc.text(
        `${item.description} | ${item.quantity} | $${item.unitPrice.toFixed(2)} | $${item.total.toFixed(2)}`,
        50,
        y
      );
      y += 18;
    }

    y += 16;
    doc.moveTo(50, y).lineTo(540, y).stroke("#d1d5db");
    y += 14;

    if (data.subtotal !== null && data.subtotal !== undefined) {
      doc.font("Helvetica").text(`Subtotal: $${data.subtotal.toFixed(2)}`, 50, y);
      y += 18;
    }
    if (data.taxAmount !== null && data.taxAmount !== undefined) {
      doc.font("Helvetica").text(`Tax Amount: $${data.taxAmount.toFixed(2)}`, 50, y);
      y += 18;
    }
    if (data.totalAmount !== null && data.totalAmount !== undefined) {
      doc.font("Helvetica-Bold").fontSize(12).text(`Total Amount: $${data.totalAmount.toFixed(2)}`, 50, y);
    }

    doc.end();
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

async function seed() {
  await connectDB();

  const isSafeMode = process.argv.includes("--safe");

  if (!isSafeMode) {
    // Clear existing vendors and POs before re-seeding
    await Vendor.deleteMany({});
    await PurchaseOrder.deleteMany({});
  } else {
    console.log("Running in --safe mode (preserving existing vendors, POs, and invoices).");
  }

  if (process.argv.includes("--reset-invoices") && !isSafeMode) {
    await Invoice.deleteMany({});
    console.log("Cleared existing invoices (--reset-invoices).");
  }

  // 1. Seed 3 approved vendors and 1 unapproved vendor
  const vendorDocs = [
    {
      name: "Apex Office Supplies",
      normalizedName: "apex office supplies",
      vendorCode: "VND-1001",
      email: "billing@apexoffice.example.com",
      status: "APPROVED",
      category: "Office Equipment & Supplies",
      notes: "Preferred enterprise stationery and furniture vendor.",
    },
    {
      name: "NovaTech Hardware",
      normalizedName: "novatech hardware",
      vendorCode: "VND-1002",
      email: "ar@novatech.example.com",
      status: "APPROVED",
      category: "IT Hardware",
      notes: "Authorized workstation and networking equipment supplier.",
    },
    {
      name: "Summit Cloud Services",
      normalizedName: "summit cloud services",
      vendorCode: "VND-1003",
      email: "invoices@summitcloud.example.com",
      status: "APPROVED",
      category: "Cloud Infrastructure",
      notes: "Approved annual cloud hosting and SaaS vendor.",
    },
    {
      name: "ShadowPrint Logistics",
      normalizedName: "shadowprint logistics",
      vendorCode: "VND-9001",
      email: "accounts@shadowprint.example.com",
      status: "UNAPPROVED",
      category: "Logistics & Print",
      notes: "Suspended pending compliance and vendor audit review.",
    },
  ];

  const vendors = isSafeMode
    ? await Promise.all(
        vendorDocs.map((v) =>
          Vendor.findOneAndUpdate(
            { normalizedName: v.normalizedName },
            { $setOnInsert: v },
            { upsert: true, new: true }
          )
        )
      )
    : await Vendor.insertMany(vendorDocs);

  const vendorMap = Object.fromEntries(vendors.map((v) => [v.name, v]));

  // 2. Seed 5 Purchase Orders
  const poDocs = [
    {
      poNumber: "PO-2026-101",
      vendor: vendorMap["Apex Office Supplies"]._id,
      vendorName: "Apex Office Supplies",
      orderDate: "2026-11-01",
      subtotal: 1400.0,
      taxAmount: 140.0,
      expectedTotal: 1540.0,
      lineItems: [
        { description: "Ergonomic Desk Chair", quantity: 4, unitPrice: 250.0, total: 1000.0 },
        { description: "Standing Desk Converter", quantity: 2, unitPrice: 200.0, total: 400.0 },
      ],
    },
    {
      poNumber: "PO-2026-102",
      vendor: vendorMap["NovaTech Hardware"]._id,
      vendorName: "NovaTech Hardware",
      orderDate: "2026-11-05",
      subtotal: 3200.0,
      taxAmount: 256.0,
      expectedTotal: 3456.0,
      lineItems: [
        { description: "27-inch 4K Business Monitor", quantity: 4, unitPrice: 550.0, total: 2200.0 },
        { description: "USB-C Docking Station", quantity: 5, unitPrice: 200.0, total: 1000.0 },
      ],
    },
    {
      poNumber: "PO-2026-103",
      vendor: vendorMap["Summit Cloud Services"]._id,
      vendorName: "Summit Cloud Services",
      orderDate: "2026-11-10",
      subtotal: 2400.0,
      taxAmount: 0.0,
      expectedTotal: 2400.0,
      lineItems: [
        { description: "Managed Kubernetes Cluster - Monthly", quantity: 1, unitPrice: 1800.0, total: 1800.0 },
        { description: "Enterprise Backup Storage 10TB", quantity: 1, unitPrice: 600.0, total: 600.0 },
      ],
    },
    {
      poNumber: "PO-2026-104",
      vendor: vendorMap["Apex Office Supplies"]._id,
      vendorName: "Apex Office Supplies",
      orderDate: "2026-11-12",
      subtotal: 650.0,
      taxAmount: 65.0,
      expectedTotal: 715.0,
      lineItems: [
        { description: "Laser Printer Toner Pack", quantity: 5, unitPrice: 90.0, total: 450.0 },
        { description: "A4 Premium Paper Box", quantity: 4, unitPrice: 50.0, total: 200.0 },
      ],
    },
    {
      poNumber: "PO-2026-105",
      vendor: vendorMap["ShadowPrint Logistics"]._id,
      vendorName: "ShadowPrint Logistics",
      orderDate: "2026-11-14",
      subtotal: 900.0,
      taxAmount: 90.0,
      expectedTotal: 990.0,
      lineItems: [
        { description: "Quarterly Print Distribution", quantity: 1, unitPrice: 900.0, total: 900.0 },
      ],
    },
  ];

  if (isSafeMode) {
    await Promise.all(
      poDocs.map((po) =>
        PurchaseOrder.updateOne(
          { poNumber: po.poNumber },
          { $setOnInsert: po },
          { upsert: true }
        )
      )
    );
  } else {
    await PurchaseOrder.insertMany(poDocs);
  }

  // 3. Generate realistic sample invoice PDFs
  fs.mkdirSync(SAMPLE_PDF_DIR, { recursive: true });

  const sampleDefs = [
    {
      filename: "01-normal-approved-apex.pdf",
      vendorName: "Apex Office Supplies",
      invoiceNumber: "INV-2026-8801",
      invoiceDate: "2026-11-18",
      poNumber: "PO-2026-101",
      subtotal: 1400.0,
      taxAmount: 140.0,
      totalAmount: 1540.0,
      lineItems: [
        { description: "Ergonomic Desk Chair", quantity: 4, unitPrice: 250.0, total: 1000.0 },
        { description: "Standing Desk Converter", quantity: 2, unitPrice: 200.0, total: 400.0 },
      ],
    },
    {
      filename: "02-edge-amount-mismatch-novatech.pdf",
      vendorName: "NovaTech Hardware",
      invoiceNumber: "INV-2026-8802",
      invoiceDate: "2026-11-19",
      poNumber: "PO-2026-102",
      subtotal: 3600.0,
      taxAmount: 288.0,
      totalAmount: 3888.0,
      lineItems: [
        { description: "27-inch 4K Business Monitor", quantity: 4, unitPrice: 650.0, total: 2600.0 },
        { description: "USB-C Docking Station", quantity: 5, unitPrice: 200.0, total: 1000.0 },
      ],
    },
    {
      filename: "03-edge-missing-info-summit.pdf",
      vendorName: "Summit Cloud Services",
      invoiceNumber: "INV-2026-8803",
      invoiceDate: "2026-11-20",
      poNumber: null, // Intentionally missing PO Number
      subtotal: 2400.0,
      taxAmount: 0.0,
      totalAmount: null, // Intentionally missing Total Amount
      lineItems: [
        { description: "Managed Kubernetes Cluster - Monthly", quantity: 1, unitPrice: 1800.0, total: 1800.0 },
      ],
    },
    {
      filename: "04-unapproved-vendor-shadowprint.pdf",
      vendorName: "ShadowPrint Logistics",
      invoiceNumber: "INV-2026-8804",
      invoiceDate: "2026-11-21",
      poNumber: "PO-2026-105",
      subtotal: 900.0,
      taxAmount: 90.0,
      totalAmount: 990.0,
      lineItems: [
        { description: "Quarterly Print Distribution", quantity: 1, unitPrice: 900.0, total: 900.0 },
      ],
    },
    {
      filename: "05-edge-duplicate-apex.pdf",
      vendorName: "Apex Office Supplies",
      invoiceNumber: "INV-2026-8801", // Same vendor + invoice # as 01-normal-approved-apex.pdf
      invoiceDate: "2026-11-18",
      poNumber: "PO-2026-101",
      subtotal: 1400.0,
      taxAmount: 140.0,
      totalAmount: 1540.0,
      lineItems: [
        { description: "Ergonomic Desk Chair", quantity: 4, unitPrice: 250.0, total: 1000.0 },
        { description: "Standing Desk Converter", quantity: 2, unitPrice: 200.0, total: 400.0 },
      ],
    },
    {
      filename: "06-unreadable-scanned-empty.pdf",
      blank: true,
    },
  ];

  for (const sample of sampleDefs) {
    await createInvoicePdf(path.join(SAMPLE_PDF_DIR, sample.filename), sample);
  }

  console.log("Seeded 4 vendors (3 approved, 1 unapproved) and 5 purchase orders.");
  console.log(`Generated ${sampleDefs.length} sample invoice PDFs in: ${SAMPLE_PDF_DIR}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
