import hackathon from "../../catalog/models/hackathon.model.ts";
import { universalFormatter } from "../normalizers/universal.normalizer.ts";
import { asyncHandler } from "../../../shared/utils/asyncHandler.ts";
import { ApiResponse } from "../../../shared/responses/apiResponse.ts";
import { ApiError } from "../../../shared/errors/apiError.ts";
import { axiosGetWithRetry } from "../utils/scraperUtils.ts";

const HACKEREARTH_EVENTS_API = "https://www.hackerearth.com/chrome-extension/events/";

export const scrapeHackerEarth = asyncHandler(async (_req: any, res: any) => {
  try {
    const data = await scrapeHackerEarthData();
    return res
      .status(200)
      .json(new ApiResponse(200, { ok: true, count: data.length }, "HackerEarth hackathons scraped successfully!"));
  } catch (error: any) {
    throw new ApiError(500, error.message || "Internal server error");
  }
});

export async function scrapeHackerEarthData() {
  try {
    console.log("[HackerEarth Scraper] Fetching public events JSON API...");
    const response = await axiosGetWithRetry(HACKEREARTH_EVENTS_API, {
      timeout: 20000,
      headers: { Accept: "application/json" },
    });

    const rawEvents = response.data?.response;
    if (!Array.isArray(rawEvents)) {
      throw new Error("Invalid response format from HackerEarth events API.");
    }

    const now = Date.now();
    const hackathonEvents = rawEvents.filter((h: any) => {
      if (!h || typeof h.url !== "string") return false;
      const isHackathon = /\/challenges\/hackathon\//i.test(h.url);
      if (!isHackathon) return false;
      const endRaw = h.end_utc_tz || h.end_tz || h.end_timestamp;
      if (!endRaw) return true;
      const end = new Date(String(endRaw)).getTime();
      return !isNaN(end) && end >= now;
    });

    if (hackathonEvents.length === 0) {
      console.warn("[HackerEarth Scraper] No upcoming hackathons found in API.");
      return [];
    }

    console.log(
      `[HackerEarth Scraper] Found ${hackathonEvents.length} upcoming hackathons (from ${rawEvents.length} total events). Formatting...`
    );
    const normalizedList = universalFormatter(hackathonEvents, "hackerearth");

    console.log(`[HackerEarth Scraper] Saving ${normalizedList.length} items to database...`);
    let saveCount = 0;
    for (const hack of normalizedList as any[]) {
      try {
        await hackathon.findOneAndUpdate(
          { slug: hack.slug, platform: hack.platform },
          { $set: hack },
          { upsert: true, returnDocument: "after" }
        );
        saveCount++;
      } catch (err: any) {
        console.error(`[HackerEarth DB Error] Failed to save slug ${hack.slug}:`, err.message);
      }
    }

    console.log(`[HackerEarth Scraper] Successfully saved ${saveCount} HackerEarth hackathons.`);
    return normalizedList;
  } catch (error) {
    console.error("[HackerEarth Scraper Error] Failed:", error);
    throw error;
  }
}
