import hackathon from "../../catalog/models/hackathon.model.ts";

const TRACKING_PARAMS = new Set([
  "ref",
  "source",
  "src",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "igshid",
]);

const TITLE_FILLER_WORDS = new Set([
  "the",
  "a",
  "an",
  "of",
  "for",
  "and",
  "in",
  "at",
  "on",
  "by",
  "with",
  "hackathon",
  "hackathons",
  "hack",
  "challenge",
  "edition",
  "online",
  "virtual",
  "remote",
]);

// Known city tokens used to prevent false-positive merges of multi-city rounds
const CITY_TOKENS = new Set([
  "bengaluru",
  "bangalore",
  "mumbai",
  "delhi",
  "noida",
  "gurgaon",
  "gurugram",
  "hyderabad",
  "chennai",
  "pune",
  "kolkata",
  "indore",
  "jaipur",
  "ahmedabad",
  "surat",
  "bhopal",
  "nagpur",
  "lucknow",
  "kanpur",
  "patna",
  "kochi",
  "coimbatore",
  "chandigarh",
  "bhubaneswar",
  "guwahati",
  "mysuru",
  "mysore",
  "vizag",
  "visakhapatnam",
  "thiruvananthapuram",
  "trivandrum",
  "san",
  "francisco",
  "york",
  "london",
  "berlin",
  "paris",
  "tokyo",
  "singapore",
  "toronto",
  "bangkok",
  "dubai",
  "austin",
  "seattle",
]);

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const TITLE_SIMILARITY_THRESHOLD = 0.85;

export interface HackathonSourceRef {
  platform: string;
  slug: string;
  applyLink?: string | null;
}

/**
 * Normalizes a registration/apply URL for deterministic cross-platform matching:
 * lowercases host, strips `www.`, removes tracking params, hash fragment, and trailing slash.
 */
export function normalizeApplyUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();

    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (lowerKey.startsWith("utm_") || TRACKING_PARAMS.has(lowerKey)) return;
      cleanParams.append(lowerKey, value);
    });
    cleanParams.sort();

    const query = cleanParams.toString();
    return `${parsed.protocol}//${host}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

/**
 * Tokenizes and normalizes a hackathon title for comparison while preserving
 * edition numbers and city names.
 */
export function getNormalizedTitleTokens(title?: string | null): string[] {
  if (!title || typeof title !== "string") return [];
  return title
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !TITLE_FILLER_WORDS.has(t));
}

export function normalizeHackathonTitle(title?: string | null): string {
  return getNormalizedTitleTokens(title).join(" ");
}

/**
 * Computes token Jaccard similarity between two titles (0..1).
 */
export function computeTitleSimilarity(titleA: string, titleB: string): number {
  const setA = new Set(getNormalizedTitleTokens(titleA));
  const setB = new Set(getNormalizedTitleTokens(titleB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const extractSet = (text: string, predicate: (token: string) => boolean): Set<string> => {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return new Set(tokens.filter(predicate));
};

const normalizeCityAlias = (token: string): string => {
  if (token === "bangalore") return "bengaluru";
  if (token === "gurgaon") return "gurugram";
  if (token === "mysore") return "mysuru";
  if (token === "trivandrum") return "thiruvananthapuram";
  if (token === "vizag") return "visakhapatnam";
  return token;
};

/**
 * Returns true if two hackathons explicitly reference conflicting cities or
 * different numeric editions (e.g., Indore vs Mumbai, or 2.0 vs 3.0).
 */
export function hasConflictingCityOrEdition(
  a: { title?: string | null; location?: string | null },
  b: { title?: string | null; location?: string | null }
): boolean {
  const textA = `${a.title || ""} ${a.location || ""}`;
  const textB = `${b.title || ""} ${b.location || ""}`;

  const citiesA = new Set(
    [...extractSet(textA, (t) => CITY_TOKENS.has(t))].map(normalizeCityAlias)
  );
  const citiesB = new Set(
    [...extractSet(textB, (t) => CITY_TOKENS.has(t))].map(normalizeCityAlias)
  );
  if (citiesA.size > 0 && citiesB.size > 0) {
    let sharesCity = false;
    for (const c of citiesA) {
      if (citiesB.has(c)) sharesCity = true;
    }
    if (!sharesCity) return true;
  }

  // Edition/version numbers (ignore years like 2025..2035 unless both sides have distinct years)
  const isVersionNum = (t: string) => /^(?:\d+|v\d+)$/.test(t);
  const numsA = extractSet(a.title || "", isVersionNum);
  const numsB = extractSet(b.title || "", isVersionNum);
  if (numsA.size > 0 && numsB.size > 0) {
    const same = numsA.size === numsB.size && [...numsA].every((n) => numsB.has(n));
    if (!same) return true;
  }

  return false;
}

const isNonEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
};

const mergeSources = (
  existingSources: HackathonSourceRef[] | undefined,
  incoming: HackathonSourceRef,
  existingPrimary?: HackathonSourceRef
): HackathonSourceRef[] => {
  const merged: HackathonSourceRef[] = [];
  const seen = new Set<string>();

  const push = (src?: HackathonSourceRef) => {
    if (!src?.platform || !src?.slug) return;
    const key = `${src.platform.toLowerCase()}::${src.slug.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({
      platform: src.platform,
      slug: src.slug,
      ...(src.applyLink ? { applyLink: src.applyLink } : {}),
    });
  };

  push(existingPrimary);
  (existingSources || []).forEach(push);
  push(incoming);
  return merged;
};

/**
 * Builds a non-destructive update payload: never overwrites an existing
 * enriched field (prize, description, coverImage, stages, dates, teamSize, location)
 * with null / empty values from a partial scrape.
 */
export function buildSafeMergeUpdate(existing: any, incoming: any): Record<string, any> {
  const update: Record<string, any> = {};

  const preserveIfMissing = [
    "startDate",
    "deadline",
    "prize",
    "location",
    "teamSize",
    "coverImage",
    "description",
    "organization",
    "mode",
  ] as const;

  for (const field of preserveIfMissing) {
    if (isNonEmpty(incoming[field])) {
      update[field] = incoming[field];
    } else if (isNonEmpty(existing[field])) {
      update[field] = existing[field];
    }
  }

  // Never wipe non-empty stages with an empty array
  if (Array.isArray(incoming.stages) && incoming.stages.length > 0) {
    update.stages = incoming.stages;
  }

  // Deduplicated union of tags
  const tagSet = new Set<string>();
  const addTag = (t: unknown) => {
    if (typeof t === "string" && t.trim()) tagSet.add(t.trim());
  };
  (Array.isArray(existing.tags) ? existing.tags : []).forEach(addTag);
  (Array.isArray(incoming.tags) ? incoming.tags : []).forEach(addTag);
  update.tags = [...tagSet];

  // Refresh canonical keys
  const canonicalUrl =
    normalizeApplyUrl(existing.applyLink) || normalizeApplyUrl(incoming.applyLink);
  if (canonicalUrl) update.canonicalApplyUrl = canonicalUrl;

  const normTitle = normalizeHackathonTitle(existing.title || incoming.title);
  if (normTitle) update.normalizedTitle = normTitle;

  // Record alternate platform source
  update.sources = mergeSources(
    existing.sources,
    {
      platform: incoming.platform,
      slug: incoming.slug,
      applyLink: incoming.applyLink,
    },
    existing.platform && existing.slug
      ? {
          platform: existing.platform,
          slug: existing.slug,
          applyLink: existing.applyLink,
        }
      : undefined
  );

  return update;
}

/**
 * Deduplicating, non-destructive upsert used by all platform scrapers:
 * 1. Exact `{ slug, platform }` match -> safe merge update.
 * 2. Cross-platform `canonicalApplyUrl` match -> safe merge into canonical doc.
 * 3. Fuzzy title match (Jaccard >= 0.85, deadline within ±2 days, no city/edition clash)
 *    -> safe merge into canonical doc.
 * 4. Otherwise inserts a new canonical hackathon document.
 */
export async function upsertNormalizedHackathon(
  incoming: any
): Promise<{ action: "inserted" | "updated" | "merged"; id: string }> {
  const canonicalApplyUrl = normalizeApplyUrl(incoming.applyLink);
  const normalizedTitle = normalizeHackathonTitle(incoming.title);

  // 1. Exact intra-platform match
  const exactMatch: any = await hackathon.findOne({
    slug: incoming.slug,
    platform: incoming.platform,
  });
  if (exactMatch) {
    const update = buildSafeMergeUpdate(exactMatch, incoming);
    await hackathon.updateOne({ _id: exactMatch._id }, { $set: update });
    return { action: "updated", id: String(exactMatch._id) };
  }

  // 2. Cross-platform canonical URL match
  if (canonicalApplyUrl) {
    const urlMatch: any = await hackathon.findOne({
      canonicalApplyUrl,
      isDuplicate: { $ne: true },
    });
    if (urlMatch && !hasConflictingCityOrEdition(urlMatch, incoming)) {
      const update = buildSafeMergeUpdate(urlMatch, incoming);
      await hackathon.updateOne({ _id: urlMatch._id }, { $set: update });
      return { action: "merged", id: String(urlMatch._id) };
    }
  }

  // 3. Fuzzy normalized title + ±2 day deadline window match
  if (normalizedTitle) {
    const query: any = { isDuplicate: { $ne: true } };
    if (incoming.deadline) {
      const dl = new Date(incoming.deadline);
      if (!Number.isNaN(dl.getTime())) {
        query.deadline = {
          $gte: new Date(dl.getTime() - TWO_DAYS_MS),
          $lte: new Date(dl.getTime() + TWO_DAYS_MS),
        };
      }
    } else {
      query.normalizedTitle = normalizedTitle;
    }

    const candidates: any[] = await hackathon.find(query).limit(100);
    for (const candidate of candidates) {
      if (hasConflictingCityOrEdition(candidate, incoming)) continue;

      const isExactNormTitle =
        Boolean(candidate.normalizedTitle) && candidate.normalizedTitle === normalizedTitle;
      const similarity = isExactNormTitle
        ? 1
        : computeTitleSimilarity(candidate.title || "", incoming.title || "");

      if (similarity >= TITLE_SIMILARITY_THRESHOLD) {
        const update = buildSafeMergeUpdate(candidate, incoming);
        await hackathon.updateOne({ _id: candidate._id }, { $set: update });
        return { action: "merged", id: String(candidate._id) };
      }
    }
  }

  // 4. Insert new canonical record
  const created: any = await hackathon.findOneAndUpdate(
    { slug: incoming.slug, platform: incoming.platform },
    {
      $setOnInsert: {
        ...incoming,
        canonicalApplyUrl: canonicalApplyUrl || undefined,
        normalizedTitle: normalizedTitle || undefined,
        isDuplicate: false,
        canonicalHackathonId: null,
        sources: [
          {
            platform: incoming.platform,
            slug: incoming.slug,
            ...(incoming.applyLink ? { applyLink: incoming.applyLink } : {}),
          },
        ],
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return { action: "inserted", id: String(created?._id || "") };
}
