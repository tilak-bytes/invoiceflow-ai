import mongoose from "mongoose";

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, default: "" },
    quantity: { type: Number, default: 0 },
    unitPrice: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  { _id: false }
);

const validationItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    status: {
      type: String,
      enum: ["PASSED", "FAILED", "WARNING"],
      required: true,
    },
    detail: { type: String, required: true },
  },
  { _id: false }
);

const processingStageSchema = new mongoose.Schema(
  {
    step: { type: Number, required: true },
    name: { type: String, required: true },
    status: {
      type: String,
      enum: ["COMPLETED", "WARNING", "FAILED"],
      required: true,
    },
    detail: { type: String, required: true },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    extractionMode: {
      type: String,
      enum: ["GEMINI_API", "DEV_FALLBACK", "FAILED"],
      required: true,
    },
    isReadable: { type: Boolean, default: true },
    extractedTextPreview: { type: String, default: "" },
    extractedData: {
      invoiceNumber: { type: String, default: null },
      vendorName: { type: String, default: null },
      invoiceDate: { type: String, default: null },
      poNumber: { type: String, default: null },
      subtotal: { type: Number, default: null },
      taxAmount: { type: Number, default: null },
      totalAmount: { type: Number, default: null },
      lineItems: { type: [lineItemSchema], default: [] },
      missingFields: { type: [String], default: [] },
    },
    normalizedInvoiceNumber: {
      type: String,
      default: null,
      index: true,
    },
    normalizedVendorName: {
      type: String,
      default: null,
      index: true,
    },
    vendorStatus: {
      type: String,
      enum: ["APPROVED", "UNAPPROVED", "UNKNOWN"],
      default: "UNKNOWN",
    },
    matchedPO: {
      poId: { type: mongoose.Schema.Types.ObjectId, ref: "PurchaseOrder", default: null },
      poNumber: { type: String, default: null },
      vendorName: { type: String, default: null },
      orderDate: { type: String, default: null },
      subtotal: { type: Number, default: null },
      taxAmount: { type: Number, default: null },
      expectedTotal: { type: Number, default: null },
      lineItems: { type: [lineItemSchema], default: [] },
    },
    processingStages: {
      type: [processingStageSchema],
      default: [],
    },
    validations: {
      type: [validationItemSchema],
      default: [],
    },
    decision: {
      type: String,
      enum: ["APPROVED", "REJECTED", "NEEDS REVIEW"],
      required: true,
      index: true,
    },
    decisionReason: {
      type: String,
      required: true,
    },
    processingError: {
      type: String,
      default: null,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Invoice", invoiceSchema);
