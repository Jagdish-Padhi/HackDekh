import { describe, expect, it } from "vitest";
import { buildIcsFromHackathons } from "../../utils/calendarExport";
import { findDeadlineConflicts } from "../../utils/deadlineConflicts";
import { formatSquadSummary } from "../../utils/squadSummary";
import { evaluateHackathonFit } from "../../utils/fitEngine";

describe("calendarExport", () => {
  it("builds valid .ics with registration deadline, pending stages, VALARM, and apply URL", () => {
    const ics = buildIcsFromHackathons(
      [
        {
          title: "AI Build Fest",
          platform: "Devfolio",
          slug: "ai-build-fest",
          deadline: "2027-02-10T18:00:00Z",
          applyLink: "https://devfolio.co/ai-build-fest",
          stages: [
            { name: "Round 1 PPT", deadline: "2027-02-15T18:00:00Z", result: "pending" },
            { name: "Old Round", deadline: "2027-01-10T18:00:00Z", result: "qualified" },
          ],
        },
      ],
      "Test Calendar"
    );

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:[Deadline] AI Build Fest");
    expect(ics).toContain("SUMMARY:[Round 1 PPT] AI Build Fest");
    expect(ics).not.toContain("Old Round");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("URL:https://devfolio.co/ai-build-fest");
    expect(ics).toContain("END:VCALENDAR");
  });
});

describe("deadlineConflicts", () => {
  it("flags two different hackathons within 48h and ignores same-hackathon clashes", () => {
    const base = new Date("2027-03-01T12:00:00Z").getTime();
    const conflicts = findDeadlineConflicts(
      [
        {
          id: "1",
          hackathonId: "h1",
          hackathonTitle: "Alpha Hack",
          stageName: "Registration",
          deadline: new Date(base + 12 * 3600 * 1000),
        },
        {
          id: "2",
          hackathonId: "h1",
          hackathonTitle: "Alpha Hack",
          stageName: "PPT",
          deadline: new Date(base + 20 * 3600 * 1000),
        },
        {
          id: "3",
          hackathonId: "h2",
          hackathonTitle: "Beta Hack",
          stageName: "Round 1",
          deadline: new Date(base + 30 * 3600 * 1000),
        },
        {
          id: "4",
          hackathonId: "h3",
          hackathonTitle: "Gamma Hack",
          stageName: "Finale",
          deadline: new Date(base + 10 * 24 * 3600 * 1000),
        },
      ],
      base
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].first.hackathonTitle).toBe("Alpha Hack");
    expect(conflicts[0].second.hackathonTitle).toBe("Beta Hack");
    expect(conflicts[0].hoursApart).toBe(18);
  });
});

describe("squadSummary", () => {
  it("formats a crisp plain-text summary for WhatsApp / Discord", () => {
    const text = formatSquadSummary({
      teamName: "Night Owls",
      teamCode: "ABC123",
      shareUrl: "https://hackdekh.jdecodes.tech/squad/ABC123",
      hackathons: [
        {
          title: "Cloud Sprint",
          platform: "Unstop",
          status: "active",
          deadline: "2027-04-01T00:00:00Z",
          prize: "₹1 Lakh+",
          applyLink: "https://unstop.com/cloud-sprint",
          stages: [{ name: "Idea Deck", deadline: "2027-04-05T00:00:00Z", result: "pending" }],
        },
      ],
    });

    expect(text).toContain("Night Owls (#ABC123)");
    expect(text).toContain("Cloud Sprint (Unstop • Registered)");
    expect(text).toContain("Next round: Idea Deck");
    expect(text).toContain("https://hackdekh.jdecodes.tech/squad/ABC123");
  });
});

describe("fitEngine upgrades", () => {
  it("matches skills in tags, checks teamSize, and converts USD prizes to INR", () => {
    const result = evaluateHackathonFit(
      {
        _id: "x1",
        title: "Global Builders Cup",
        platform: "Devpost",
        mode: "online",
        prize: "$2,000",
        deadline: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString(),
        tags: ["React", "AI/ML"],
        teamSize: "2-4",
        description: "Free to participate. Travel reimbursement provided for finalists.",
      },
      {
        homeCity: "Bengaluru",
        travelPreference: "online_only",
        maxTravelBudgetINR: 2000,
        minPrizeINR: 50000,
        minDaysToPrepare: 3,
        preferredModes: ["online"],
        preferredPlatforms: ["Devpost"],
        preferredTeamSize: 3,
        skills: ["React"],
      }
    );

    expect(result.verdict).toBe("strong");
    expect(result.reasons.some((r) => r.label === "Skills & Theme" && r.status === "good")).toBe(true);
    expect(result.reasons.some((r) => r.label === "Team Size" && r.status === "good")).toBe(true);
    expect(result.reasons.some((r) => r.label === "Prize & ROI" && r.status === "good")).toBe(true);
  });
});
