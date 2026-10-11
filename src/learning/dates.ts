export function localDate(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (part: string) => parts.find(entry => entry.type === part)!.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

// Date-only arithmetic counts calendar days, including across daylight-saving changes.
export function ageDays(introduced: string, today: string): number {
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(introduced)) / 86400000));
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10);
}
