const stripHtml = (input: string): string =>
  input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export default function formatHackerEarth(rawData: any[]) {
  return rawData
    .filter((h: any) => h && h.title && h.url)
    .map((h: any) => {
      const url = String(h.url).trim();
      const slugMatch = url.match(/\/challenges\/hackathon\/([^/?#]+)/i);
      const slug =
        (slugMatch && slugMatch[1] ? slugMatch[1].toLowerCase() : "") ||
        String(h.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");

      let startDate: Date | null = null;
      let deadline: Date | null = null;
      const startRaw = h.start_utc_tz || h.start_tz || h.start_timestamp;
      const endRaw = h.end_utc_tz || h.end_tz || h.end_timestamp;

      if (startRaw) {
        const parsedStart = new Date(String(startRaw));
        if (!isNaN(parsedStart.getTime())) startDate = parsedStart;
      }
      if (endRaw) {
        const parsedEnd = new Date(String(endRaw));
        if (!isNaN(parsedEnd.getTime())) deadline = parsedEnd;
      }

      const description =
        typeof h.description === "string" && h.description.trim()
          ? stripHtml(h.description).slice(0, 500)
          : null;

      const tags: string[] = ["HackerEarth"];
      if (h.challenge_type && typeof h.challenge_type === "string") {
        tags.push(h.challenge_type.trim());
      }
      if (h.college === true) tags.push("Students Only");
      if (h.status && typeof h.status === "string") tags.push(h.status.trim());

      return {
        title: String(h.title).trim(),
        slug,
        startDate,
        deadline,
        mode: "Online",
        platform: "HackerEarth",
        applyLink: url,
        organization: "HackerEarth",
        tags,
        prize: null,
        location: "Online",
        teamSize: null,
        description,
        coverImage: h.cover_image || h.thumbnail || null,
        stages: [],
        scrapedFromURL: "https://www.hackerearth.com/challenges/hackathon/",
      };
    });
}
