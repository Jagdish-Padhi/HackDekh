import express from "express";
import cors from "cors";
import { globalErrorHandler } from "./shared/errors/globalErrorHandler.ts";
import { apiRateLimiter } from "./shared/middlewares/rateLimiter.ts";
import { hackathonRouter } from "./modules/catalog/index.ts";
import { getHackathonsSitemap } from "./modules/catalog/controllers/hackathon.controller.ts";
import { ingestionRouter } from "./modules/ingestion/index.ts";
import { teamRouter } from "./modules/team/index.ts";
import { userRouter } from "./modules/identity/index.ts";
import "./infrastructure/scheduler/scrapeScheduler.ts";

const app = express();

app.set("trust proxy", 1);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
const configuredOrigins = [
  ...(process.env.FRONTEND_URL || "").split(","),
  ...(process.env.CORS_ORIGINS || "").split(","),
  "https://hackdekh.jdecodes.tech",
]
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const isAllowedOrigin = (origin: string): boolean => {
  const normalized = origin.replace(/\/$/, "");
  if (configuredOrigins.includes(normalized)) return true;
  if (process.env.NODE_ENV !== "production") {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
  }
  return false;
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);

app.use("/api", apiRateLimiter);

app.use("/api/v1/scrape", ingestionRouter);
app.use("/api/v1/hackathons", hackathonRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/teams", teamRouter);

app.get("/sitemap.xml", apiRateLimiter, getHackathonsSitemap);

app.get("/api/v1/ping", (req, res) => {
  res.status(200).json({ success: true, message: "pong" });
});

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use(globalErrorHandler);

export { app };
