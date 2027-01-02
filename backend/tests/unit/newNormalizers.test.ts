import { describe, expect, it } from "vitest";
import { universalFormatter } from "../../src/modules/ingestion/normalizers/universal.normalizer.ts";
import { extractWeMakeDevsHackathonsFromHtml } from "../../src/modules/ingestion/adapters/wemakedevs.adapter.ts";
import { extractReskilllHackathonsFromHtml } from "../../src/modules/ingestion/adapters/reskilll.adapter.ts";

describe("New platform normalizers & extractors", () => {
  it("formats WeMakeDevs items via universalFormatter", () => {
    const formatted = universalFormatter(
      [
        {
          id: "1",
          title: "Checkmate Hackathon",
          location: "Remote",
          formats: ["online"],
          prize: "Win $10,000 and Job Interviews!",
          image: "https://cdn.wmdhq.co/hackathon-cards/sample.webp",
          href: "/hackathons/checkmate",
          startDate: "2027-01-27T18:31:00Z",
          endDate: "2027-01-31T18:29:00Z",
          hackathonSlug: "checkmate",
          seriesSlug: null,
        },
      ],
      "wemakedevs"
    );

    expect(formatted).toHaveLength(1);
    expect(formatted[0].platform).toBe("WeMakeDevs");
    expect(formatted[0].slug).toBe("checkmate");
    expect(formatted[0].mode).toBe("Online");
    expect(formatted[0].applyLink).toBe("https://www.wemakedevs.org/hackathons/checkmate");
    expect(formatted[0].tags).toContain("Hiring");
  });

  it("extracts WeMakeDevs hackathon objects from Next.js RSC stream", () => {
    const sampleObj = JSON.stringify({
      id: "abc-123",
      title: "Health Hacks",
      location: "Remote",
      formats: ["online"],
      prize: "₹10 Lakh in prizes",
      image: "https://cdn.wmdhq.co/card.webp",
      href: "/aws/health",
      startDate: "2027-01-07T02:30:00Z",
      endDate: "2027-01-10T18:30:00Z",
      hackathonSlug: "health-hacks",
    });
    const escaped = JSON.stringify(sampleObj).slice(1, -1);
    const html = `<script>self.__next_f.push([1,"prefix ${escaped} suffix"])</script>`;

    const extracted = extractWeMakeDevsHackathonsFromHtml(html);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].hackathonSlug).toBe("health-hacks");
    expect(extracted[0].title).toBe("Health Hacks");
  });

  it("formats HackerEarth events via universalFormatter", () => {
    const formatted = universalFormatter(
      [
        {
          title: "ContextCon: Remember Everything",
          url: "https://www.hackerearth.com/challenges/hackathon/contextcon-remember-everything/",
          description: "<p>Build agentic apps.&nbsp;Win prizes.</p>",
          start_utc_tz: "2026-11-07 13:30:00+00:00",
          end_utc_tz: "2027-01-17 17:30:00+00:00",
          cover_image: "https://media.hackerearth.com/cover.png",
          status: "ONGOING",
          college: false,
          challenge_type: "Monthly Challenges",
        },
      ],
      "hackerearth"
    );

    expect(formatted).toHaveLength(1);
    expect(formatted[0].platform).toBe("HackerEarth");
    expect(formatted[0].slug).toBe("contextcon-remember-everything");
    expect(formatted[0].description).toBe("Build agentic apps. Win prizes.");
    expect(formatted[0].deadline).toBeInstanceOf(Date);
  });

  it("extracts and formats Reskilll SSR cards cleanly", () => {
    const html = `
      <div class="allhackcard">
        <img class="allhacksbanner" src="https://content.reskilll.com/poster.webp" />
        <a class="allhackname" href="https://reskilll.com/hack/nexconn/">Nexconn Build Challenge 2027</a>
        <div class="eventDescription">Build an AI chat app. Win up to $2,000.</div>
        <div class="hackresgiterdate">2027-01-10</div>
        <div class="hackresgiterdate">2027-02-20</div>
        <a class="registerevent">Register Now</a>
      </div>
    `;

    const extracted = extractReskilllHackathonsFromHtml(html);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].isClosed).toBe(false);

    const formatted = universalFormatter(extracted, "reskilll");
    expect(formatted[0].platform).toBe("Reskilll");
    expect(formatted[0].slug).toBe("nexconn");
    expect(formatted[0].prize).toBe("$2,000");
    expect(formatted[0].tags).toContain("AI/ML");
  });
});
