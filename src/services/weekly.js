const DAY_MS = 86400000;

// Monday (YYYY-MM-DD) of the week a YYYY-MM-DD date falls in
function mondayOf(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}

// Results from /api/results -> weeks newest first, each with right / judged ('not judged' is left out)
export function groupByWeek(results) {
  const weeks = new Map();
  for (const r of [...results].sort((a, b) => b.date.localeCompare(a.date))) {
    const weekStart = mondayOf(r.date);
    if (!weeks.has(weekStart)) weeks.set(weekStart, { weekStart, right: 0, judged: 0, days: [] });
    const w = weeks.get(weekStart);
    w.days.push(r);
    for (const item of r.items) {
      if (item.verdict === 'right') w.right++;
      if (item.verdict !== 'not judged') w.judged++;
    }
  }
  return [...weeks.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}
