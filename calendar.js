// Wall-clock recurrences. Resolve the local day and time with the runtime's
// IANA database, skipping missing times and using the first occurrence in a fold.
const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function calendar(when, timezone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const match =
    /^every (day|weekday|sunday|monday|tuesday|wednesday|thursday|friday|saturday) at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(
      when.trim(),
    );
  if (!match) throw Error('Use every Monday at 9 AM, every weekday at 08:30 or every day at 17:00.');
  let [, day, h, m = '00', period] = match.map((x) => x?.toLowerCase());
  h = Number(h);
  if (+m > 59 || (period ? h < 1 || h > 12 : h > 23)) throw Error('Invalid time.');
  if (period) h = (h % 12) + (period === 'pm' ? 12 : 0);
  const zone = new Intl.DateTimeFormat('en', { timeZone: timezone }).resolvedOptions().timeZone;
  return { when: 'every ' + day + ' at ' + String(h).padStart(2, '0') + ':' + m, timezone: zone };
}

export function nextRun(rule, now = Date.now()) {
  if (rule.minutes) return now + rule.minutes * 60000;
  const [, day, , clock] = rule.when.split(' ');
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: rule.timezone,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = (t) => Object.fromEntries(fmt.formatToParts(t).map((p) => [p.type, p.value]));
  const today = parts(now);
  const base = Date.UTC(+today.year, +today.month - 1, +today.day);
  for (let i = 0; i <= 15; i++) {
    const date = base + i * 86400000;
    const weekday = new Date(date).getUTCDay();
    if (day !== 'day' && !(day === 'weekday' && weekday >= 1 && weekday <= 5) && days[weekday] !== day)
      continue;
    const [h, m] = clock.split(':').map(Number);
    const target = date + h * 3600000 + m * 60000;
    const options = new Set();
    for (const sample of [target - 86400000, target, target + 86400000]) {
      const p = parts(sample);
      const offset = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - sample;
      const instant = target - offset;
      const local = parts(instant);
      if (Date.UTC(+local.year, +local.month - 1, +local.day, +local.hour, +local.minute) === target)
        options.add(instant);
    }
    const first = Math.min(...options);
    if (Number.isFinite(first) && first > now) return first;
  }
  throw Error('No valid upcoming calendar time.');
}
