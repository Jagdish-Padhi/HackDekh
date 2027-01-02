export type SquadSummaryItem = {
  title: string;
  platform: string;
  status: string;
  deadline?: string | null;
  prize?: string | null;
  applyLink?: string | null;
  stages?: Array<{ name: string; deadline?: string | null; result?: string }>;
};

const formatShortDate = (value?: string | null): string => {
  if (!value) return "TBD";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "TBD";
  return parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/**
 * Formats a squad's tracked hackathons into a crisp plain-text digest
 * suitable for pasting directly into WhatsApp or Discord.
 */
export function formatSquadSummary(params: {
  teamName: string;
  teamCode: string;
  shareUrl?: string;
  hackathons: SquadSummaryItem[];
}): string {
  const { teamName, teamCode, shareUrl, hackathons } = params;
  const lines: string[] = [`${teamName} (#${teamCode}) — HackDekh Schedule`, ""];

  if (hackathons.length === 0) {
    lines.push("No hackathons tracked yet.");
  } else {
    hackathons.forEach((h, idx) => {
      const statusLabel =
        h.status === "tracking" ? "In Queue" : h.status === "active" ? "Registered" : h.status;
      lines.push(`${idx + 1}. ${h.title} (${h.platform} • ${statusLabel})`);
      const meta: string[] = [`Deadline: ${formatShortDate(h.deadline)}`];
      if (h.prize) meta.push(`Prize: ${h.prize}`);
      lines.push(`   ${meta.join(" | ")}`);

      const pendingStages = (h.stages || []).filter(
        (s) => (!s.result || s.result === "pending") && s.deadline
      );
      if (pendingStages.length > 0) {
        const nextStage = pendingStages[0];
        lines.push(`   Next round: ${nextStage.name} (${formatShortDate(nextStage.deadline)})`);
      }

      if (h.applyLink) {
        lines.push(`   ${h.applyLink}`);
      }
      lines.push("");
    });
  }

  if (shareUrl) {
    lines.push(`Live schedule: ${shareUrl}`);
  }

  return lines.join("\n").trim();
}
