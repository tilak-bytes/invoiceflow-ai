import express from "express";
import multer from "multer";
import {
  processInvoice,
  getDashboardStats,
  listInvoices,
  getInvoiceById,
  getReferenceData,
  createPurchaseOrderWithVendor,
} from "../controllers/invoiceController.js";

const router = express.Router();

const maxUploadMb = Number(process.env.MAX_UPLOAD_SIZE_MB || 10);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxUploadMb * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const isPdf =
      file.mimetype === "application/pdf" ||
      file.mimetype === "application/x-pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return cb(new Error("Invalid file type. Only PDF files are allowed."));
    }
    cb(null, true);
  },
});

router.get("/stats", getDashboardStats);
router.get("/reference-data", getReferenceData);
router.post("/purchase-orders", createPurchaseOrderWithVendor);
router.get("/", listInvoices);
router.get("/:id", getInvoiceById);

router.post("/process", (req, res, next) => {
  upload.single("invoice")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          error: `File is too large. Maximum allowed size is ${maxUploadMb}MB.`,
        });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, processInvoice);

export default router;
