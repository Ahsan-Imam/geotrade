import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByWeek } from '../src/services/weekly.js';

const day = (date, ...verdicts) => ({ date, items: verdicts.map((verdict, i) => ({ id: `${date}-${i}`, verdict })) });

test('groups Mon–Sun into the week starting Monday', () => {
  const weeks = groupByWeek([day('2026-12-14', 'right'), day('2026-12-19', 'wrong'), day('2026-12-11', 'right')]);
  assert.deepEqual(weeks.map(w => w.weekStart), ['2026-12-14', '2026-12-07']);
  assert.deepEqual(weeks[0].days.map(d => d.date), ['2026-12-19', '2026-12-14']);
});

test('counts right of judged, ignoring not judged', () => {
  const [week] = groupByWeek([day('2026-12-14', 'right', 'wrong', 'not judged')]);
  assert.equal(week.right, 1);
  assert.equal(week.judged, 2);
});
