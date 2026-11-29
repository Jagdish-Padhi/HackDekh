import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { runAllScrapers } from "../services/ingestion.service.ts";
import { getCronSecret } from "../../../shared/constants/constants.ts";

let isCronJobRunning = false;

function isValidCronSecret(headerValue: string | string[] | undefined): boolean {
  if (typeof headerValue !== "string" || !headerValue) return false;
  const expected = getCronSecret();
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const requireCronSecret = (req: Request, res: Response, next: NextFunction) => {
  if (!isValidCronSecret(req.headers["x-cron-secret"])) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
};

export const refreshHackathons = async (req: Request, res: Response) => {
  if (!isValidCronSecret(req.headers["x-cron-secret"])) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (isCronJobRunning) {
    return res.status(200).json({ message: "Scraper job already running" });
  }
  isCronJobRunning = true;
  try {
    await runAllScrapers();
    return res.status(200).json({ message: "Hackathons refreshed successfully" });
  } finally {
    isCronJobRunning = false;
  }
};

export const triggerScraperCron = async (req: Request, res: Response) => {
  if (!isValidCronSecret(req.headers["x-cron-secret"])) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (isCronJobRunning) {
    return res.status(200).json({
      message: "Cron job already running",
      timestamp: new Date(),
    });
  }

  isCronJobRunning = true;
  void runAllScrapers()
    .catch((error) => {
      console.error("[CRON] Trigger route background run failed:", error);
    })
    .finally(() => {
      isCronJobRunning = false;
    });

  return res.status(200).json({
    message: "Cron job accepted and started",
    timestamp: new Date(),
  });
};
