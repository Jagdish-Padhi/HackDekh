const stripHtml = (input: string): string =>
  input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export default function formatReskilll(rawData: any[]) {
  return rawData
    .filter((h: any) => h && h.title && h.applyLink)
    .map((h: any) => {
      const applyLink = String(h.applyLink).trim();
      const slugMatch = applyLink.match(/\/(?:hack|event)\/([^/?#]+)/i);
      const slug =
        (slugMatch && slugMatch[1] ? slugMatch[1].toLowerCase() : "") ||
        String(h.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");

      let startDate: Date | null = null;
      let deadline: Date | null = null;
      if (h.startDate) {
        const parsedStart = new Date(String(h.startDate).trim());
        if (!isNaN(parsedStart.getTime())) startDate = parsedStart;
      }
      if (h.deadline) {
        const parsedEnd = new Date(String(h.deadline).trim());
        if (!isNaN(parsedEnd.getTime())) deadline = parsedEnd;
      }

      const rawDesc = typeof h.description === "string" ? stripHtml(h.description) : "";
      const description = rawDesc ? rawDesc.slice(0, 500) : null;

      let mode = "Online";
      const combined = `${h.title} ${rawDesc}`.toLowerCase();
      if (/\bhybrid\b/.test(combined)) {
        mode = "Hybrid";
      } else if (/\bin[- ]person\b|\boffline\b/.test(combined)) {
        mode = "Offline";
      }

      // Extract explicit prize snippet if present in description (never guessed)
      let prize: string | null = null;
      const prizeMatch = rawDesc.match(
        /((?:\$|₹|Rs\.?)\s*[\d,]+(?:\.\d+)?\s*(?:k|lakh|lac|cr|crore)?)/i
      );
      if (prizeMatch && prizeMatch[1]) {
        prize = prizeMatch[1].trim();
      }

      const tags: string[] = ["Reskilll"];
      if (/\bai\b|agentic|llm|ml/i.test(combined)) tags.push("AI/ML");
      if (/\bweb3|blockchain|ethereum/i.test(combined)) tags.push("Web3");
      if (/\bcloud|azure|aws/i.test(combined)) tags.push("Cloud");

      return {
        title: String(h.title).trim(),
        slug,
        startDate,
        deadline,
        mode,
        platform: "Reskilll",
        applyLink,
        organization: "Reskilll",
        tags,
        prize,
        location: mode === "Online" ? "Online" : null,
        teamSize: null,
        description,
        coverImage: typeof h.coverImage === "string" && h.coverImage.trim() ? h.coverImage.trim() : null,
        stages: [],
        scrapedFromURL: "https://reskilll.com/allHacks",
      };
    });
}
