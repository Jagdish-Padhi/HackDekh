import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  CalendarClock,
  Bookmark,
  Trophy,
  CheckCircle2,
  Check,
  Users,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";
import { useCache } from "../context";
import { USER_CACHE_TTL_MS } from "../context/CacheContext";
import { usePageChrome } from "../context/pageChrome";
import { teamApi } from "../services";
import type { Stage, Team, TeamHackathon } from "../types";
import { useSeo } from "../utils/useSeo";
import { isRegistrationStage } from "../utils/stageHelpers";
import { findDeadlineConflicts } from "../utils/deadlineConflicts";

export { isRegistrationStage };

type Participation = TeamHackathon & { teamInfo: Team };

const formatDate = (value?: string | null) => {
  if (!value) return "TBD";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "TBD";
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const getTeamName = (team: string | Team | undefined, fallback = "Team") => {
  if (!team) return fallback;
  if (typeof team === "string") return fallback;
  return team.name;
};

export default function DashboardPage() {
  useSeo({
    title: "Dashboard | HackDekh",
    description: "Your upcoming hackathon stage deadlines and active tracking overview.",
    path: "/dashboard",
    noIndex: true,
  });
  const { setPageActions } = usePageChrome();
  const { dashboardData, dashboardFetchedAt, setDashboardData } = useCache();
  const isInitialMountRef = useRef(true);

  const [participations, setParticipations] = useState<Participation[]>(dashboardData?.participations || []);
  const [userTeams, setUserTeams] = useState<Team[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(!dashboardData);

  // Clear pageActions so upper bar stays clean
  useEffect(() => {
    setPageActions(null);
    return () => setPageActions(null);
  }, [setPageActions]);

  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoadingData(true);
    }
    try {
      const { teams: teamsRes, participations: fetchedParticipations } = await teamApi.getAllParticipations();
      setUserTeams(Array.isArray(teamsRes) ? teamsRes : []);
      const safeParticipations = Array.isArray(fetchedParticipations) ? fetchedParticipations : [];
      setParticipations(safeParticipations);

      setDashboardData({
        participations: safeParticipations,
      });
    } catch (error) {
      console.error("Failed to load dashboard data", error);
    } finally {
      setLoadingData(false);
    }
  }, [setDashboardData]);

  useEffect(() => {
    const isInitialMount = isInitialMountRef.current;
    isInitialMountRef.current = false;

    const isFresh = !!dashboardData && Date.now() - dashboardFetchedAt < USER_CACHE_TTL_MS;
    if (!isFresh) {
      loadDashboardData(isInitialMount && !!dashboardData);
    }

    const onFocus = () => {
      if (Date.now() - dashboardFetchedAt >= USER_CACHE_TTL_MS) {
        loadDashboardData(true);
      }
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, [loadDashboardData, dashboardData, dashboardFetchedAt]);

  // Compute upcoming deadlines
  const upcomingDeadlines = useMemo(() => {
    const list: Array<{
      stage: Stage;
      participation: Participation;
      daysRemaining: number;
    }> = [];

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    participations.forEach((participation) => {
      // 1. Virtual registration deadline for tracking items
      if (participation.status === 'tracking' && participation.hackathon.deadline) {
        const dlDate = new Date(participation.hackathon.deadline);
        dlDate.setHours(0, 0, 0, 0);
        const diff = dlDate.getTime() - now.getTime();
        const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
        list.push({
          stage: {
            _id: `reg-${participation._id}`,
            name: "Registration Deadline",
            deadline: participation.hackathon.deadline,
            result: "pending",
            notes: "Register on the official platform to unlock competitive tracking.",
            teamHackathon: participation._id
          } as any,
          participation,
          daysRemaining: days
        });
      }

      // 2. Regular competitive stages
      participation.stages.forEach((stage) => {
        if (isRegistrationStage(stage.name)) return;
        if (stage.deadline && stage.result === "pending") {
          const dlDate = new Date(stage.deadline);
          dlDate.setHours(0, 0, 0, 0);
          const diff = dlDate.getTime() - now.getTime();
          const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
          list.push({ stage, participation, daysRemaining: days });
        }
      });
    });

    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [participations]);

  const deadlineConflicts = useMemo(() => {
    return findDeadlineConflicts(
      upcomingDeadlines
        .filter((d) => d.stage.deadline)
        .map((d) => ({
          id: d.stage._id,
          hackathonId: d.participation.hackathon._id,
          hackathonTitle: d.participation.hackathon.title,
          stageName: d.stage.name,
          deadline: d.stage.deadline as string,
        }))
    );
  }, [upcomingDeadlines]);

  const trackingCount = participations.filter(p => p.status === 'tracking').length;
  const registeredCount = participations.filter(p => p.status === 'active').length;
  const finishedCount = participations.filter(p => ["won", "finalist", "eliminated"].includes(p.status)).length;
  const dueThisWeekCount = upcomingDeadlines.filter(d => d.daysRemaining >= 0 && d.daysRemaining <= 7).length;

  const summaryCounters = [
    { label: "Due This Week", value: dueThisWeekCount, icon: CalendarClock },
    { label: "Tracking Queue", value: trackingCount, icon: Bookmark },
    { label: "Registered", value: registeredCount, icon: Trophy },
    { label: "Completed", value: finishedCount, icon: CheckCircle2 },
  ];

  const teamQuickList = useMemo(() => {
    const map = new Map<string, { team: Team; activeCount: number; totalCount: number }>();
    userTeams.forEach((t) => {
      map.set(t._id, { team: t, activeCount: 0, totalCount: 0 });
    });
    participations.forEach((p) => {
      const t = p.teamInfo;
      if (!t?._id) return;
      const existing = map.get(t._id) || { team: t, activeCount: 0, totalCount: 0 };
      existing.totalCount += 1;
      if (p.status === "active") existing.activeCount += 1;
      map.set(t._id, existing);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.activeCount - a.activeCount || b.totalCount - a.totalCount
    );
  }, [userTeams, participations]);

  return (
    <div className="mx-auto w-full max-w-7xl px-0 sm:px-2 lg:px-6 py-1 sm:py-2 h-[calc(100dvh-10.25rem)] lg:h-[calc(100vh-5.5rem)] overflow-hidden flex flex-col relative">
      {loadingData ? (
        <div className="flex-1 min-h-0 flex flex-col lg:grid gap-3.5 sm:gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)] select-none pointer-events-none animate-pulse">
          <div className="flex-1 min-h-0 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950/40">
            <div className="h-full w-full rounded-lg bg-[linear-gradient(110deg,rgba(228,228,231,0.6),rgba(250,250,250,0.95),rgba(228,228,231,0.6))] bg-size-[200%_100%] animate-[shimmer_1.3s_linear_infinite] dark:bg-[linear-gradient(110deg,rgba(39,39,42,0.9),rgba(63,63,70,0.95),rgba(39,39,42,0.9))]" />
          </div>

          <div className="order-first lg:order-last shrink-0 grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60" />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col lg:grid gap-3.5 sm:gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)]">
          {/* Left Column (75%): Upcoming Stages & Deadlines */}
          <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950/40">
            <div className="flex items-center justify-between gap-2 mb-4 sm:mb-5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider truncate">Upcoming Stages & Deadlines</h2>
              </div>
              <span className="rounded-full bg-zinc-100 dark:bg-zinc-900 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-medium text-zinc-600 dark:text-zinc-400 shrink-0">
                {upcomingDeadlines.length} pending
              </span>
            </div>

            {deadlineConflicts.length > 0 && (
              <div className="mb-3.5 shrink-0 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span className="leading-snug">
                  <strong>{deadlineConflicts.length} deadline {deadlineConflicts.length === 1 ? "clash" : "clashes"} within 48h:</strong>{" "}
                  {deadlineConflicts[0].first.hackathonTitle} &amp; {deadlineConflicts[0].second.hackathonTitle}
                  {deadlineConflicts[0].hoursApart <= 1 ? " (<1h apart)" : ` (${deadlineConflicts[0].hoursApart}h apart)`}
                </span>
              </div>
            )}

            {upcomingDeadlines.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                <Check className="mx-auto h-10 w-10 text-emerald-500 bg-emerald-500/10 p-2 rounded-full" />
                <h4 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">All caught up!</h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">No upcoming deadlines found in your tracker.</p>
                <Link
                  to="/hackathons"
                  className="mt-4 inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-500"
                >
                  Browse Hackathons
                </Link>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto pr-1 sm:pr-2">
                <div className="relative border-l border-zinc-200 dark:border-zinc-800 pl-4 sm:pl-5 ml-2 sm:ml-2.5 space-y-4 sm:space-y-5 py-1">
                  {upcomingDeadlines.map(({ stage, participation, daysRemaining }) => {
                    const statusColor = daysRemaining < 0
                      ? "bg-rose-500"
                      : daysRemaining <= 3
                      ? "bg-amber-500"
                      : "bg-blue-600";

                    return (
                      <Link
                        key={stage._id}
                        to="/tracker"
                        className="relative group block cursor-pointer hover:bg-zinc-50/50 dark:hover:bg-zinc-900/20 p-2 -m-2 rounded-lg transition-all duration-200"
                      >
                        <span className={`absolute -left-[15px] sm:-left-[19px] top-3 h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full border-2 border-white dark:border-zinc-950 ${statusColor}`} />

                        <div className="space-y-1 pl-1.5 sm:pl-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                              {stage.name}
                            </h3>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap ${
                              daysRemaining < 0
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : daysRemaining <= 3
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
                            }`}>
                              {daysRemaining < 0
                                ? "Overdue"
                                : daysRemaining === 0
                                ? "Due Today"
                                : daysRemaining === 1
                                ? "Tomorrow"
                                : `${daysRemaining} days left`}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                            {participation.hackathon.title} • {getTeamName(participation.teamInfo)}
                          </p>
                          {stage.deadline && (
                            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                              Deadline: {formatDate(stage.deadline)}
                            </p>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column (25%): Summary Counters (2x2 pinned at top on mobile, stacked on desktop) */}
          <div className="order-first lg:order-last shrink-0 lg:min-h-0 flex flex-col gap-3 lg:overflow-y-auto">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
              {summaryCounters.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    <span className="flex items-center gap-2 text-[11px] sm:text-xs font-medium text-zinc-500 dark:text-zinc-400 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="text-base font-bold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50 shrink-0">
                      {item.value}
                    </span>
                  </div>
                );
              })}
            </div>

            {teamQuickList.length > 0 && (
              <div className="hidden lg:flex flex-col rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    <Users className="h-3.5 w-3.5" />
                    Your Teams
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                    {teamQuickList.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {teamQuickList.map(({ team, activeCount, totalCount }) => (
                    <Link
                      key={team._id}
                      to={`/teams?teamId=${team._id}`}
                      className="group flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                    >
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                        {team.name}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                          {activeCount > 0 ? `${activeCount} active` : `${totalCount} tracked`}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-400 group-hover:text-blue-500 transition-colors" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
