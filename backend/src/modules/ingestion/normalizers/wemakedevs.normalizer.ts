export default function formatWeMakeDevs(rawData: any[]) {
  return rawData
    .filter((h: any) => h && h.title)
    .map((h: any) => {
      const rawHref = typeof h.href === "string" ? h.href.trim() : "";
      const slug =
        (typeof h.hackathonSlug === "string" && h.hackathonSlug.trim()) ||
        (rawHref ? rawHref.replace(/^\/+|\/+$/g, "").replace(/\//g, "-") : "") ||
        String(h.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");

      let startDate: Date | null = null;
      let deadline: Date | null = null;
      if (h.startDate) {
        const parsedStart = new Date(h.startDate);
        if (!isNaN(parsedStart.getTime())) startDate = parsedStart;
      }
      if (h.endDate) {
        const parsedEnd = new Date(h.endDate);
        if (!isNaN(parsedEnd.getTime())) deadline = parsedEnd;
      }

      const formats = Array.isArray(h.formats)
        ? h.formats.map((f: any) => String(f).toLowerCase())
        : [];
      const locRaw = typeof h.location === "string" ? h.location.trim() : "";

      let mode = "Online";
      if (formats.includes("hybrid") || /hybrid/i.test(locRaw)) {
        mode = "Hybrid";
      } else if (
        formats.includes("in-person") ||
        formats.includes("in person") ||
        formats.includes("offline")
      ) {
        mode = "Offline";
      } else if (formats.includes("online") || /remote|online|virtual/i.test(locRaw)) {
        mode = "Online";
      } else if (locRaw) {
        mode = "Offline";
      }

      const location = mode === "Online" ? "Online" : locRaw || null;
      const prize = typeof h.prize === "string" && h.prize.trim() ? h.prize.trim() : null;

      const tags: string[] = ["WeMakeDevs"];
      if (h.seriesSlug) tags.push(String(h.seriesSlug));
      if (prize && /job\s*interview|amazon|hiring/i.test(prize)) tags.push("Hiring");
      if (formats.length > 0) {
        for (const f of formats) {
          const clean = String(f).trim();
          if (clean && !tags.includes(clean)) tags.push(clean);
        }
      }

      const applyLink = rawHref
        ? /^https?:\/\//i.test(rawHref)
          ? rawHref
          : `https://www.wemakedevs.org${rawHref.startsWith("/") ? "" : "/"}${rawHref}`
        : `https://www.wemakedevs.org/hackathons/${slug}`;

      return {
        title: String(h.title).trim(),
        slug,
        startDate,
        deadline,
        mode,
        platform: "WeMakeDevs",
        applyLink,
        organization: "WeMakeDevs",
        tags,
        prize,
        location,
        teamSize: null,
        description: prize,
        coverImage: typeof h.image === "string" && h.image.trim() ? h.image.trim() : null,
        stages: [],
        scrapedFromURL: "https://www.wemakedevs.org/hackathons",
      };
    });
}
