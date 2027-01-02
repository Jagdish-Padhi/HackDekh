export type CalendarStageInput = {
  name: string;
  deadline?: string | null;
  result?: string;
};

export type CalendarHackathonInput = {
  title: string;
  platform: string;
  deadline?: string | null;
  applyLink?: string | null;
  slug?: string | null;
  mode?: string | null;
  location?: string | null;
  prize?: string | null;
  stages?: CalendarStageInput[];
  teamName?: string | null;
};

const escapeIcsText = (value: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

const toIcsDate = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
};

const parseValidDate = (raw?: string | null): Date | null => {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    parsed.setHours(23, 59, 0, 0);
  }
  return parsed;
};

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "hackdekh-schedule";

const buildEventBlock = (params: {
  uid: string;
  summary: string;
  description: string;
  date: Date;
  url?: string | null;
  location?: string | null;
}): string => {
  const start = new Date(params.date.getTime());
  const end = new Date(params.date.getTime() + 60 * 60 * 1000);
  const dtStamp = toIcsDate(new Date());

  const lines = [
    "BEGIN:VEVENT",
    `UID:${params.uid}@hackdekh`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${toIcsDate(start)}`,
    `DTEND:${toIcsDate(end)}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
  ];

  if (params.location) {
    lines.push(`LOCATION:${escapeIcsText(params.location)}`);
  }
  if (params.url) {
    lines.push(`URL:${params.url.trim()}`);
  }

  lines.push(
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Reminder: ${params.summary}`)}`,
    "END:VALARM",
    "END:VEVENT"
  );

  return lines.join("\r\n");
};

export function buildIcsFromHackathons(
  items: CalendarHackathonInput[],
  calendarName = "HackDekh Deadlines"
): string {
  const events: string[] = [];

  items.forEach((item, idx) => {
    const baseDescParts = [
      `Platform: ${item.platform}`,
      item.teamName ? `Team: ${item.teamName}` : null,
      item.prize ? `Prize: ${item.prize}` : null,
      item.mode ? `Mode: ${item.mode}` : null,
      item.applyLink ? `Official link: ${item.applyLink}` : null,
    ].filter(Boolean);

    const regDate = parseValidDate(item.deadline);
    if (regDate) {
      events.push(
        buildEventBlock({
          uid: `${slugify(item.slug || item.title)}-${idx}-reg`,
          summary: `[Deadline] ${item.title}`,
          description: baseDescParts.join("\n"),
          date: regDate,
          url: item.applyLink,
          location: item.location || item.mode,
        })
      );
    }

    (item.stages || []).forEach((stage, sIdx) => {
      if (stage.result && stage.result !== "pending") return;
      const stageDate = parseValidDate(stage.deadline);
      if (!stageDate) return;

      events.push(
        buildEventBlock({
          uid: `${slugify(item.slug || item.title)}-${idx}-stage-${sIdx}`,
          summary: `[${stage.name}] ${item.title}`,
          description: [`Stage: ${stage.name}`, ...baseDescParts].join("\n"),
          date: stageDate,
          url: item.applyLink,
          location: item.location || item.mode,
        })
      );
    });
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HackDekh//Deadline Tracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadIcsFile(icsContent: string, filename: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
