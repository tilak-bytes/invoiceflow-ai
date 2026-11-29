import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 60000,
});

export async function fetchHealth() {
  const { data } = await api.get("/health");
  return data;
}

export async function fetchDashboardStats() {
  const { data } = await api.get("/invoices/stats");
  return data;
}

export async function fetchInvoices({ q = "", status = "ALL" } = {}) {
  const { data } = await api.get("/invoices", {
    params: { q, status },
  });
  return data;
}

export async function fetchInvoiceById(id) {
  const { data } = await api.get(`/invoices/${id}`);
  return data;
}

export async function fetchReferenceData() {
  const { data } = await api.get("/invoices/reference-data");
  return data;
}

export async function createPurchaseOrder(payload) {
  const { data } = await api.post("/invoices/purchase-orders", payload);
  return data;
}

export async function processInvoicePdf(file) {
  const formData = new FormData();
  formData.append("invoice", file);
  const { data } = await api.post("/invoices/process", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}
