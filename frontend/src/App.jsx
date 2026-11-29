import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import UploadInvoice from "./pages/UploadInvoice";
import ProcessingResults from "./pages/ProcessingResults";
import InvoiceHistory from "./pages/InvoiceHistory";

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/upload" element={<UploadInvoice />} />
          <Route path="/results" element={<ProcessingResults />} />
          <Route path="/results/:id" element={<ProcessingResults />} />
          <Route path="/history" element={<InvoiceHistory />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
