import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { attachAuth } from "./middleware/auth.js";
import { UPLOADS_DIR } from "./middleware/upload.js";
import authRoutes from "./routes/authRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import masterDataRoutes from "./routes/masterDataRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import { AppError } from "./utils/errors.js";

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.frontendOrigin.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError("FORBIDDEN", 403));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));
app.use(attachAuth);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/workspace", workspaceRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/users", userRoutes);
app.use("/api", masterDataRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((_req, res) => {
  res.status(404).json({ code: "DATA_MISSING" });
});

app.use((err, _req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ code: err.code });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ code: "REQUIRED" });
  }
  console.error("[CampusCare API Error]", err);
  return res.status(500).json({ code: "API_REQUEST_FAILED" });
});

export default app;
