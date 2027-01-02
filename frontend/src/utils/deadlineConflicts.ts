export type DeadlineEntry = {
  id: string;
  hackathonId: string;
  hackathonTitle: string;
  stageName: string;
  deadline: string | Date;
};

export type DeadlineConflict = {
  first: DeadlineEntry;
  second: DeadlineEntry;
  hoursApart: number;
};

const CONFLICT_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

/**
 * Finds pairs of upcoming deadlines from different tracked hackathons
 * that fall within 48 hours of each other.
 */
export function findDeadlineConflicts(
  entries: DeadlineEntry[],
  nowMs: number = Date.now()
): DeadlineConflict[] {
  const valid = entries
    .map((entry) => {
      const date = new Date(entry.deadline);
      return Number.isNaN(date.getTime()) ? null : { entry, timeMs: date.getTime() };
    })
    .filter((item): item is { entry: DeadlineEntry; timeMs: number } => item !== null && item.timeMs >= nowMs)
    .sort((a, b) => a.timeMs - b.timeMs);

  const conflicts: DeadlineConflict[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const diffMs = valid[j].timeMs - valid[i].timeMs;
      if (diffMs > CONFLICT_WINDOW_MS) break;

      const a = valid[i].entry;
      const b = valid[j].entry;
      if (a.hackathonId === b.hackathonId) continue;

      const pairKey = [a.hackathonId, b.hackathonId].sort().join("::");
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      conflicts.push({
        first: a,
        second: b,
        hoursApart: Math.round(diffMs / (60 * 60 * 1000)),
      });
    }
  }

  return conflicts;
}
