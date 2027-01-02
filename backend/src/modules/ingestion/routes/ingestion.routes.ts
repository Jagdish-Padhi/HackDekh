import { Router } from "express";
import { scrapeDevfolio } from "../adapters/devfolio.adapter.ts";
import { scrapeUnstop } from "../adapters/unstop.adapter.ts";
import { scrapeDevpost } from "../adapters/devpost.adapter.ts";
import { scrapeMLH } from "../adapters/mlh.adapter.ts";
import { scrapeHack2Skill } from "../adapters/hack2skill.adapter.ts";
import { scrapeWeMakeDevs } from "../adapters/wemakedevs.adapter.ts";
import { scrapeHackerEarth } from "../adapters/hackerearth.adapter.ts";
import { scrapeReskilll } from "../adapters/reskilll.adapter.ts";
import { refreshHackathons, requireCronSecret, triggerAlertsCron, triggerScraperCron } from "../controllers/ingestion.controller.ts";
import { scraperRateLimiter } from "../../../shared/middlewares/rateLimiter.ts";

const router = Router();

router.route("/devfolio_scrape").get(requireCronSecret, scraperRateLimiter, scrapeDevfolio);
router.route("/unstop_scrape").get(requireCronSecret, scraperRateLimiter, scrapeUnstop);
router.route("/devpost_scrape").get(requireCronSecret, scraperRateLimiter, scrapeDevpost);
router.route("/mlh_scrape").get(requireCronSecret, scraperRateLimiter, scrapeMLH);
router.route("/hack2skill_scrape").get(requireCronSecret, scraperRateLimiter, scrapeHack2Skill);
router.route("/wemakedevs_scrape").get(requireCronSecret, scraperRateLimiter, scrapeWeMakeDevs);
router.route("/hackerearth_scrape").get(requireCronSecret, scraperRateLimiter, scrapeHackerEarth);
router.route("/reskilll_scrape").get(requireCronSecret, scraperRateLimiter, scrapeReskilll);

router.route("/refresh").post(scraperRateLimiter, refreshHackathons);
router.route("/cron/trigger").post(scraperRateLimiter, triggerScraperCron);
router.route("/alerts/trigger").post(scraperRateLimiter, triggerAlertsCron);

export default router;
