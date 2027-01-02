import hackathon from "../../catalog/models/hackathon.model.ts";
import { universalFormatter } from "../normalizers/universal.normalizer.ts";
import { asyncHandler } from "../../../shared/utils/asyncHandler.ts";
import { ApiResponse } from "../../../shared/responses/apiResponse.ts";
import { ApiError } from "../../../shared/errors/apiError.ts";
import { axiosGetWithRetry } from "../utils/scraperUtils.ts";

const WEMAKEDEVS_URL = "https://www.wemakedevs.org/hackathons";

/**
 * Extracts structured hackathon JSON objects embedded in WeMakeDevs'
 * Next.js RSC stream (`self.__next_f.push([1, "..."])`).
 */
export function extractWeMakeDevsHackathonsFromHtml(html: string): any[] {
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)];
  const stream = chunks
    .map((m) => {
      try {
        return JSON.parse(`"${m[1]}"`);
      } catch {
        return m[1] || "";
      }
    })
    .join("");

  const results: any[] = [];
  const seen = new Set<string>();
  const marker = '{"id":"';
  let pos = 0;

  while ((pos = stream.indexOf(marker, pos)) !== -1) {
    // Walk forward tracking brace depth & string literals to slice a complete object
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let i = pos; i < stream.length; i++) {
      const ch = stream[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\" && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    if (end === -1) break;
    const candidateStr = stream.slice(pos, end);
    pos = end;

    if (!candidateStr.includes('"hackathonSlug"') || !candidateStr.includes('"title"')) {
      continue;
    }

    try {
      const obj = JSON.parse(candidateStr);
      const key = obj.hackathonSlug || obj.href || obj.id || obj.title;
      if (key && !seen.has(key)) {
        seen.add(key);
        results.push(obj);
      }
    } catch {
      // Skip malformed fragments
    }
  }

  return results;
}

export const scrapeWeMakeDevs = asyncHandler(async (_req: any, res: any) => {
  try {
    const data = await scrapeWeMakeDevsData();
    return res
      .status(200)
      .json(new ApiResponse(200, { ok: true, count: data.length }, "WeMakeDevs hackathons scraped successfully!"));
  } catch (error: any) {
    throw new ApiError(500, error.message || "Internal server error");
  }
});

export async function scrapeWeMakeDevsData() {
  try {
    console.log("[WeMakeDevs Scraper] Fetching hackathons page...");
    const response = await axiosGetWithRetry(WEMAKEDEVS_URL, { timeout: 20000 });
    const html = typeof response.data === "string" ? response.data : String(response.data || "");

    const allEvents = extractWeMakeDevsHackathonsFromHtml(html);
    if (allEvents.length === 0) {
      console.warn("[WeMakeDevs Scraper] No hackathons extracted from RSC payload.");
      return [];
    }

    const now = Date.now();
    const upcomingEvents = allEvents.filter((h: any) => {
      if (!h.endDate) return true;
      const end = new Date(h.endDate).getTime();
      return !isNaN(end) && end >= now;
    });

    if (upcomingEvents.length === 0) {
      console.warn(`[WeMakeDevs Scraper] 0 upcoming events (from ${allEvents.length} total).`);
      return [];
    }

    console.log(
      `[WeMakeDevs Scraper] Found ${upcomingEvents.length} upcoming events (filtered from ${allEvents.length} total). Formatting...`
    );
    const normalizedList = universalFormatter(upcomingEvents, "wemakedevs");

    console.log(`[WeMakeDevs Scraper] Saving ${normalizedList.length} items to database...`);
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
        console.error(`[WeMakeDevs DB Error] Failed to save slug ${hack.slug}:`, err.message);
      }
    }

    console.log(`[WeMakeDevs Scraper] Successfully saved ${saveCount} WeMakeDevs hackathons.`);
    return normalizedList;
  } catch (error) {
    console.error("[WeMakeDevs Scraper Error] Failed:", error);
    throw error;
  }
}
