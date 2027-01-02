import * as cheerio from "cheerio";
import hackathon from "../../catalog/models/hackathon.model.ts";
import { universalFormatter } from "../normalizers/universal.normalizer.ts";
import { asyncHandler } from "../../../shared/utils/asyncHandler.ts";
import { ApiResponse } from "../../../shared/responses/apiResponse.ts";
import { ApiError } from "../../../shared/errors/apiError.ts";
import { axiosGetWithRetry } from "../utils/scraperUtils.ts";

const RESKILLL_URL = "https://reskilll.com/allHacks";

/**
 * Extracts raw hackathon card entries from Reskilll's SSR `/allHacks` HTML.
 */
export function extractReskilllHackathonsFromHtml(html: string): any[] {
  const $ = cheerio.load(html);
  const items: any[] = [];
  const seen = new Set<string>();

  $(".allhackcard").each((_idx, el) => {
    const card = $(el);
    const linkEl = card.find("a.allhackname").first();
    const title = linkEl.text().trim();
    const applyLink = linkEl.attr("href")?.trim() || "";
    if (!title || !applyLink || seen.has(applyLink)) return;

    const dateEls = card.find(".hackresgiterdate");
    const startDate = dateEls.eq(0).text().trim() || null;
    const deadline = dateEls.eq(1).text().trim() || null;
    const description = card.find(".eventDescription").text().trim() || null;
    const coverImage = card.find("img.allhacksbanner").attr("src")?.trim() || null;
    const ctaText = card.find(".registerevent").text().trim();
    const isClosed = /closed/i.test(ctaText);

    seen.add(applyLink);
    items.push({
      title,
      applyLink,
      startDate,
      deadline,
      description,
      coverImage,
      isClosed,
    });
  });

  return items;
}

export const scrapeReskilll = asyncHandler(async (_req: any, res: any) => {
  try {
    const data = await scrapeReskilllData();
    return res
      .status(200)
      .json(new ApiResponse(200, { ok: true, count: data.length }, "Reskilll hackathons scraped successfully!"));
  } catch (error: any) {
    throw new ApiError(500, error.message || "Internal server error");
  }
});

export async function scrapeReskilllData() {
  try {
    console.log("[Reskilll Scraper] Fetching /allHacks listing page...");
    const response = await axiosGetWithRetry(RESKILLL_URL, { timeout: 25000 });
    const html = typeof response.data === "string" ? response.data : String(response.data || "");

    const allEvents = extractReskilllHackathonsFromHtml(html);
    if (allEvents.length === 0) {
      console.warn("[Reskilll Scraper] No hackathon cards found in HTML.");
      return [];
    }

    const now = Date.now();
    const upcomingEvents = allEvents.filter((h: any) => {
      if (h.isClosed) return false;
      if (!h.deadline) return true;
      const end = new Date(h.deadline);
      if (isNaN(end.getTime())) return true;
      // Treat YYYY-MM-DD deadlines as end of day
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(h.deadline).trim())) {
        end.setHours(23, 59, 59, 999);
      }
      return end.getTime() >= now;
    });

    if (upcomingEvents.length === 0) {
      console.warn(`[Reskilll Scraper] 0 upcoming events (from ${allEvents.length} total).`);
      return [];
    }

    console.log(
      `[Reskilll Scraper] Found ${upcomingEvents.length} upcoming events (filtered from ${allEvents.length} total). Formatting...`
    );
    const normalizedList = universalFormatter(upcomingEvents, "reskilll");

    console.log(`[Reskilll Scraper] Saving ${normalizedList.length} items to database...`);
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
        console.error(`[Reskilll DB Error] Failed to save slug ${hack.slug}:`, err.message);
      }
    }

    console.log(`[Reskilll Scraper] Successfully saved ${saveCount} Reskilll hackathons.`);
    return normalizedList;
  } catch (error) {
    console.error("[Reskilll Scraper Error] Failed:", error);
    throw error;
  }
}
