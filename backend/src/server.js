import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import invoiceRoutes from "./routes/invoiceRoutes.js";

const app = express();
const PORT = Number(process.env.PORT || 5000);

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / curl / health checks with no Origin header,
      // or all origins when FRONTEND_URL is not configured yet.
      if (!origin || allowedOrigins.length === 0) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/+$/, "");
      if (
        allowedOrigins.includes(normalized) ||
        normalized === "http://localhost:5173" ||
        normalized === "http://127.0.0.1:5173"
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
  })
);
app.use(express.json());

// Ensure MongoDB is connected before handling API requests (important for serverless)
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    res.status(500).json({ error: "Database connection failed.", details: err.message });
  }
});

app.get("/api/health", (req, res) => {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  const geminiConfigured = Boolean(key && key !== "your_gemini_api_key_here");
  res.json({
    status: "ok",
    geminiConfigured,
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  });
});

app.use("/api/invoices", invoiceRoutes);

app.use((err, req, res, next) => {
  console.error("Unhandled Express error:", err);
  res.status(500).json({
    error: err.message || "Unexpected server error.",
  });
});

if (!process.env.VERCEL) {
  connectDB()
    .then(() => {
      app.listen(PORT, "0.0.0.0", () => {
        console.log(`InvoiceFlow AI backend listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error("Failed to start server:", err.message);
      process.exit(1);
    });
}

export default app;
