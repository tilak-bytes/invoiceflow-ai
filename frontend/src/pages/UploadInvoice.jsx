import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UploadCloud,
  FileText,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Plus,
} from "lucide-react";
import {
  processInvoicePdf,
  fetchReferenceData,
  createPurchaseOrder,
} from "../api/invoiceApi";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function UploadInvoice() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  // Reference POs & Register PO Modal
  const [showPoModal, setShowPoModal] = useState(false);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [poLoading, setPoLoading] = useState(false);
  const [poForm, setPoForm] = useState({
    poNumber: "",
    vendorName: "",
    vendorStatus: "APPROVED",
    expectedTotal: "",
    taxAmount: "0",
    itemDescription: "",
    itemQty: "1",
    itemUnitPrice: "",
  });
  const [poError, setPoError] = useState("");
  const [poSuccess, setPoSuccess] = useState("");
  const [poSubmitting, setPoSubmitting] = useState(false);

  async function loadReferencePOs() {
    setPoLoading(true);
    try {
      const data = await fetchReferenceData();
      setPurchaseOrders(data.purchaseOrders || []);
    } catch {
      // Ignore silent load errors when modal is closed
    } finally {
      setPoLoading(false);
    }
  }

  useEffect(() => {
    if (showPoModal) {
      loadReferencePOs();
    }
  }, [showPoModal]);

  function validateAndSelectFile(file) {
    setError("");
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.type === "application/x-pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setSelectedFile(null);
      setError("Invalid file type. Please upload a PDF (.pdf) invoice.");
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setError("The selected file is empty.");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setError("File exceeds the 10MB size limit.");
      return;
    }

    setSelectedFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    validateAndSelectFile(file);
  }

  async function handleProcess() {
    if (!selectedFile) {
      setError("Please select a PDF invoice to process.");
      return;
    }

    setProcessing(true);
    setError("");
    try {
      const data = await processInvoicePdf(selectedFile);
      if (data?.invoice?._id) {
        navigate(`/results/${data.invoice._id}`);
      } else {
        setError("Unexpected response from server.");
      }
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.message ||
          "Failed to process invoice. Please ensure the backend server is running."
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleCreatePo(e) {
    e.preventDefault();
    setPoError("");
    setPoSuccess("");
    setPoSubmitting(true);

    try {
      const lineItems = poForm.itemDescription.trim()
        ? [
            {
              description: poForm.itemDescription.trim(),
              quantity: Number(poForm.itemQty) || 1,
              unitPrice: Number(poForm.itemUnitPrice) || Number(poForm.expectedTotal) || 0,
              total:
                (Number(poForm.itemQty) || 1) *
                (Number(poForm.itemUnitPrice) || Number(poForm.expectedTotal) || 0),
            },
          ]
        : [];

      const res = await createPurchaseOrder({
        poNumber: poForm.poNumber,
        vendorName: poForm.vendorName,
        vendorStatus: poForm.vendorStatus,
        expectedTotal: Number(poForm.expectedTotal),
        taxAmount: Number(poForm.taxAmount) || 0,
        lineItems,
      });

      setPoSuccess(`Registered ${res.purchaseOrder.poNumber} for ${res.vendor.name}.`);
      setPoForm({
        poNumber: "",
        vendorName: "",
        vendorStatus: "APPROVED",
        expectedTotal: "",
        taxAmount: "0",
        itemDescription: "",
        itemQty: "1",
        itemUnitPrice: "",
      });
      loadReferencePOs();
    } catch (err) {
      setPoError(err.response?.data?.error || "Failed to register Purchase Order.");
    } finally {
      setPoSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Upload Invoice</h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload a vendor invoice PDF to extract structured data with Gemini AI, match against
            Purchase Orders, and generate an automated verification decision.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPoModal(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <ClipboardList className="h-4 w-4 text-indigo-600" />
          Reference POs / Add PO
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragActive(false);
          }}
          onDrop={handleDrop}
          onClick={() => !processing && fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
            dragActive
              ? "border-indigo-500 bg-indigo-50/60"
              : "border-slate-300 bg-slate-50/50 hover:border-indigo-400 hover:bg-slate-50"
          } ${processing ? "pointer-events-none opacity-60" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
          />

          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-900">
            Drag and drop your invoice PDF here, or{" "}
            <span className="text-indigo-600 underline decoration-indigo-300 underline-offset-2">
              browse files
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">PDF files only, up to 10MB</p>
        </div>

        {selectedFile && (
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)} • Ready to process</p>
              </div>
            </div>
            {!processing && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
                title="Remove file"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {processing && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-4 space-y-2">
            <div className="flex items-center gap-2.5 text-sm font-medium text-indigo-800">
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing invoice through AI &amp; validation pipeline...
            </div>
            <p className="text-xs text-indigo-700/80 pl-6">
              Extracting PDF text → Running Gemini structured extraction → Matching PO → Validating rules
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={!selectedFile || processing}
            onClick={handleProcess}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing Invoice...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Process Invoice
              </>
            )}
          </button>
        </div>
      </div>

      {/* Reference POs & Quick Register Modal */}
      {showPoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Reference Purchase Orders
                </h2>
                <p className="text-xs text-slate-500">
                  Existing POs in MongoDB or register a new Vendor &amp; PO for custom invoice testing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPoModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active POs in MongoDB
              </h3>
              {poLoading ? (
                <p className="text-xs text-slate-500">Loading POs...</p>
              ) : (
                <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
                  {purchaseOrders.map((po) => (
                    <div key={po._id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-semibold text-indigo-700">{po.poNumber}</span>
                        <span className="text-slate-600"> — {po.vendorName}</span>
                      </div>
                      <span className="font-medium text-slate-900">
                        ${Number(po.expectedTotal).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleCreatePo} className="space-y-4 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Register New Vendor &amp; Purchase Order
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    PO Number *
                  </label>
                  <input
                    required
                    value={poForm.poNumber}
                    onChange={(e) => setPoForm({ ...poForm, poNumber: e.target.value })}
                    placeholder="e.g. 12345 or PO-2026-106"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vendor Name *
                  </label>
                  <input
                    required
                    value={poForm.vendorName}
                    onChange={(e) => setPoForm({ ...poForm, vendorName: e.target.value })}
                    placeholder="e.g. DEMO - Sliced Invoices"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expected Total ($) *
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    value={poForm.expectedTotal}
                    onChange={(e) => setPoForm({ ...poForm, expectedTotal: e.target.value })}
                    placeholder="93.50"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vendor Status
                  </label>
                  <select
                    value={poForm.vendorStatus}
                    onChange={(e) => setPoForm({ ...poForm, vendorStatus: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="APPROVED">APPROVED</option>
                    <option value="UNAPPROVED">UNAPPROVED</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Line Item (optional)
                  </label>
                  <input
                    value={poForm.itemDescription}
                    onChange={(e) => setPoForm({ ...poForm, itemDescription: e.target.value })}
                    placeholder="e.g. Web Design"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={poForm.itemQty}
                    onChange={(e) => setPoForm({ ...poForm, itemQty: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={poForm.itemUnitPrice}
                    onChange={(e) => setPoForm({ ...poForm, itemUnitPrice: e.target.value })}
                    placeholder="85.00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {poError && (
                <p className="text-xs text-rose-600">{poError}</p>
              )}
              {poSuccess && (
                <p className="text-xs text-emerald-700 font-medium">{poSuccess}</p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPoModal(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={poSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {poSubmitting ? "Saving..." : "Save PO & Vendor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
