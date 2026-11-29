import dns from "dns";
import mongoose from "mongoose";

/**
 * Connect to MongoDB using MONGODB_URI from environment variables.
 * Falls back to public DNS servers if local DNS refuses SRV lookups (common on Windows).
 */
export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/invoiceflow_ai";
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    if (uri.startsWith("mongodb+srv://") && String(error.message).includes("querySrv")) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 8000,
      });
      console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn;
    }
    console.error("MongoDB connection error:", error.message);
    throw error;
  }
}
