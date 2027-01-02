import { beforeEach, describe, expect, it } from "vitest";
import hackathon from "../../src/modules/catalog/models/hackathon.model.ts";
import { getHackathonBySlugService, getHackathonsService } from "../../src/modules/catalog/services/hackathon.service.ts";
import {
  buildSafeMergeUpdate,
  computeTitleSimilarity,
  hasConflictingCityOrEdition,
  normalizeApplyUrl,
  normalizeHackathonTitle,
  upsertNormalizedHackathon,
} from "../../src/modules/ingestion/utils/dedupUtils.ts";

describe("Deduplication helpers", () => {
  it("normalizes apply URLs by removing tracking params, www, trailing slash, and hash", () => {
    const a = normalizeApplyUrl("https://www.mastryhub.com/event/mit-indore/?utm_source=reskilll&ref=abc#register");
    const b = normalizeApplyUrl("https://mastryhub.com/event/mit-indore");
    expect(a).toBe("https://mastryhub.com/event/mit-indore");
    expect(a).toBe(b);
  });

  it("computes high similarity for same hackathon titles and low similarity for unrelated ones", () => {
    expect(normalizeHackathonTitle("The AI Builders Hackathon 2027")).toBe("ai builders 2027");
    expect(computeTitleSimilarity("AI Builders Hackathon 2027", "AI Builders Challenge 2027")).toBe(1);
    expect(computeTitleSimilarity("AI Builders 2027", "Blockchain Finance Sprint")).toBeLessThan(0.5);
  });

  it("prevents false merges across conflicting cities or edition numbers", () => {
    expect(
      hasConflictingCityOrEdition(
        { title: "MIT India Hackathon 2027 · Indore Round", location: "Indore" },
        { title: "MIT India Hackathon 2027 · Mumbai Round", location: "Mumbai" }
      )
    ).toBe(true);

    expect(
      hasConflictingCityOrEdition(
        { title: "CodeSprint 2.0", location: "Online" },
        { title: "CodeSprint 3.0", location: "Online" }
      )
    ).toBe(true);

    expect(
      hasConflictingCityOrEdition(
        { title: "CodeSprint Bangalore", location: "Bangalore" },
        { title: "CodeSprint Bengaluru", location: "Bengaluru" }
      )
    ).toBe(false);
  });

  it("never overwrites enriched fields with null or empty arrays during merge", () => {
    const existing = {
      title: "Cloud Sprint",
      platform: "Devfolio",
      slug: "cloud-sprint",
      applyLink: "https://cloud-sprint.devfolio.co",
      prize: "₹1,00,000",
      description: "Full description",
      stages: [{ name: "Round 1", deadline: new Date("2027-03-10") }],
      tags: ["AI"],
      sources: [],
    };
    const incoming = {
      title: "Cloud Sprint Hackathon",
      platform: "Unstop",
      slug: "cloud-sprint-123",
      applyLink: "https://unstop.com/cloud-sprint-123",
      prize: null,
      description: "",
      stages: [],
      tags: ["AI", "Cloud"],
    };

    const merged = buildSafeMergeUpdate(existing, incoming);
    expect(merged.prize).toBe("₹1,00,000");
    expect(merged.description).toBe("Full description");
    expect(merged.stages).toBeUndefined(); // leaves existing non-empty stages untouched
    expect(merged.tags).toEqual(["AI", "Cloud"]);
    expect(merged.sources).toHaveLength(2);
  });
});

describe("Cross-platform deduplication integration", () => {
  beforeEach(async () => {
    await hackathon.deleteMany({});
  });

  it("merges cross-platform duplicates matching canonicalApplyUrl and keeps richer fields", async () => {
    const first = await upsertNormalizedHackathon({
      title: "MIT India Hackathon 2027 · Indore Round",
      slug: "mit-indore-reskilll",
      platform: "Reskilll",
      mode: "Online",
      applyLink: "https://www.mastryhub.com/event/mit-indore/?utm_source=reskilll",
      prize: "₹5,00,000",
      deadline: new Date("2027-02-20T18:30:00Z"),
      tags: ["Reskilll"],
      stages: [{ name: "Idea Submission", deadline: new Date("2027-02-10T18:30:00Z") }],
    });

    const second = await upsertNormalizedHackathon({
      title: "MIT India Hackathon Indore",
      slug: "mit-indore-unstop",
      platform: "Unstop",
      mode: "Online",
      applyLink: "https://mastryhub.com/event/mit-indore",
      prize: null,
      deadline: new Date("2027-02-20T20:00:00Z"),
      tags: ["Unstop", "AI"],
      stages: [],
    });

    expect(first.action).toBe("inserted");
    expect(second.action).toBe("merged");
    expect(second.id).toBe(first.id);

    const allDocs = await hackathon.find({}).lean();
    expect(allDocs).toHaveLength(1);
    expect(allDocs[0].prize).toBe("₹5,00,000");
    expect(allDocs[0].stages).toHaveLength(1);
    expect(allDocs[0].tags).toEqual(expect.arrayContaining(["Reskilll", "Unstop", "AI"]));
    expect(allDocs[0].sources).toHaveLength(2);
  });

  it("merges near-identical titles within ±2 days (IST/UTC drift) but keeps multi-city rounds separate", async () => {
    await upsertNormalizedHackathon({
      title: "Future AI Builders Hackathon 2027",
      slug: "future-ai-builders",
      platform: "Devfolio",
      mode: "Online",
      applyLink: "https://future-ai.devfolio.co",
      deadline: new Date("2027-03-10T18:30:00Z"),
      tags: ["AI"],
    });

    const drifted = await upsertNormalizedHackathon({
      title: "Future AI Builders Challenge 2027",
      slug: "future-ai-builders-unstop",
      platform: "Unstop",
      mode: "Online",
      applyLink: "https://unstop.com/future-ai-builders",
      deadline: new Date("2027-03-11T12:00:00Z"),
      tags: ["Unstop"],
    });

    expect(drifted.action).toBe("merged");

    // Multi-city rounds must NOT merge
    await upsertNormalizedHackathon({
      title: "City Sprint 2027 Indore",
      slug: "city-sprint-indore",
      platform: "Reskilll",
      mode: "Offline",
      location: "Indore",
      applyLink: "https://example.com/indore",
      deadline: new Date("2027-04-10T18:30:00Z"),
    });
    const mumbai = await upsertNormalizedHackathon({
      title: "City Sprint 2027 Mumbai",
      slug: "city-sprint-mumbai",
      platform: "Reskilll",
      mode: "Offline",
      location: "Mumbai",
      applyLink: "https://example.com/mumbai",
      deadline: new Date("2027-04-10T18:30:00Z"),
    });

    expect(mumbai.action).toBe("inserted");
    expect(await hackathon.countDocuments({})).toBe(3);
  });

  it("hides isDuplicate:true in catalog queries and resolves canonical doc by slug", async () => {
    const primary = await hackathon.create({
      title: "Canonical Hack",
      slug: "shared-slug",
      platform: "Devfolio",
      mode: "Online",
      prize: "₹50,000",
      deadline: new Date("2027-05-10T18:30:00Z"),
      isDuplicate: false,
    });

    await hackathon.create({
      title: "Canonical Hack",
      slug: "old-dup-slug",
      platform: "Unstop",
      mode: "Online",
      prize: null,
      deadline: new Date("2027-05-10T18:30:00Z"),
      isDuplicate: true,
      canonicalHackathonId: primary._id,
    });

    const listResult = await getHackathonsService({});
    expect(listResult.data).toHaveLength(1);
    expect(listResult.data[0].slug).toBe("shared-slug");

    const resolved = await getHackathonBySlugService("old-dup-slug");
    expect(resolved?.slug).toBe("shared-slug");
    expect(resolved?.platform).toBe("Devfolio");
  });
});
