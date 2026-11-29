import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, FileText } from "lucide-react";
import { fetchInvoices } from "../api/invoiceApi";
import { DecisionBadge } from "../components/StatusBadge";

const STATUS_OPTIONS = ["ALL", "APPROVED", "REJECTED", "NEEDS REVIEW"];

function formatCurrency(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(val));
}

export default function InvoiceHistory() {
  const [invoices, setInvoices] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchInvoices({ q: search, status: statusFilter });
        setInvoices(data.invoices || []);
      } catch (err) {
        setError(err.response?.data?.error || "Failed to load invoice history.");
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Invoice History</h1>
        <p className="mt-1 text-sm text-slate-500">
          Search and filter all invoices processed and saved in MongoDB.
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, vendor, or PO #..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_OPTIONS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === status
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading invoice history...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-900">No matching invoices found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try adjusting your search query or status filter, or upload a new invoice.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Invoice Number</th>
                  <th className="px-6 py-3">Vendor</th>
                  <th className="px-6 py-3">Amount</th>
                  <th className="px-6 py-3">Processing Date</th>
                  <th className="px-6 py-3">Final Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {inv.extractedData?.invoiceNumber || (
                        <span className="italic text-slate-400">Missing ({inv.fileName})</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      {inv.extractedData?.vendorName || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {formatCurrency(inv.extractedData?.totalAmount)}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(inv.processedAt || inv.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <DecisionBadge decision={inv.decision} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/results/${inv._id}`}
                        className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        View Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
