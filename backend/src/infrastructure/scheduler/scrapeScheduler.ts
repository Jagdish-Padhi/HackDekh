import cron from "node-cron";
import { runAllScrapers } from "../../modules/ingestion/index.ts";
import TeamHackathon from "../../modules/team/models/teamHackathon.model.ts";
import { dispatchDeadlineAlert } from "../notifications/alert.service.ts";

import { isRegistrationStageName } from "../../shared/utils/stageHelpers.ts";

/**
 * Checks for tracked hackathons with 24h alerts enabled whose registration deadline
 * or pending competitive stage deadline is within the next 24 hours, and dispatches
 * reminders across each member's configured channels.
 */
export async function processDeadlineAlerts(): Promise<number> {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const candidates = await TeamHackathon.find({
    alertEnabled: true,
    status: { $in: ["tracking", "active"] },
  })
    .populate("hackathon", "title slug platform deadline prize applyLink")
    .populate("stages")
    .populate({
      path: "team",
      select: "name members",
      populate: {
        path: "members",
        select: "email fullName preferences",
      },
    });

  let sentCount = 0;

  for (const participation of candidates) {
    const hack = participation.hackathon as any;
    const team = participation.team as any;
    if (!hack || !team) continue;

    const members = Array.isArray(team.members) ? team.members : [];
    const teamName = team.name || "Your Team";

    // 1. Registration deadline reminder (only while still in 'tracking' queue)
    if (participation.status === "tracking" && !participation.alertSentAt && hack.deadline) {
      const deadlineDate = new Date(hack.deadline);
      if (!Number.isNaN(deadlineDate.getTime()) && deadlineDate > now && deadlineDate <= in24Hours) {
        const delivered = await dispatchDeadlineAlert(
          members,
          {
            title: hack.title,
            slug: hack.slug,
            platform: hack.platform,
            deadline: deadlineDate,
            prize: hack.prize,
            applyLink: hack.applyLink,
          },
          teamName
        );

        if (delivered) {
          participation.alertSentAt = new Date();
          await participation.save();
          sentCount++;
        }
      }
    }

    // 2. Pending competitive stage deadline reminders
    const stages = Array.isArray(participation.stages) ? (participation.stages as any[]) : [];
    for (const stage of stages) {
      if (!stage || typeof stage.save !== "function") continue;
      if (stage.result !== "pending" || stage.alertSentAt || !stage.deadline) continue;
      if (isRegistrationStageName(stage.name)) continue;

      const stageDeadline = new Date(stage.deadline);
      if (Number.isNaN(stageDeadline.getTime()) || stageDeadline <= now || stageDeadline > in24Hours) {
        continue;
      }

      const delivered = await dispatchDeadlineAlert(
        members,
        {
          title: hack.title,
          slug: hack.slug,
          platform: hack.platform,
          deadline: stageDeadline,
          prize: hack.prize,
          applyLink: hack.applyLink,
        },
        teamName,
        stage.name
      );

      if (delivered) {
        stage.alertSentAt = new Date();
        await stage.save();
        sentCount++;
      }
    }
  }

  return sentCount;
}

if (process.env.DISABLE_IN_PROCESS_CRON !== "true") {
  cron.schedule("0 3 * * *", async () => {
    console.log("[CRON] Starting nightly refresh at 3:00 AM");
    await runAllScrapers();
    console.log("[CRON] Hackathon refresh complete");
  });

  cron.schedule("*/30 * * * *", async () => {
    try {
      const sent = await processDeadlineAlerts();
      if (sent > 0) {
        console.log(`[CRON] Dispatched ${sent} 24h deadline alert(s).`);
      }
    } catch (err: any) {
      console.error("[CRON] Deadline alert check failed:", err?.message || err);
    }
  });
}
