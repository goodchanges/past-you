// GitHub's own log of when each push arrived. Commit dates can be typed in by anyone; these cannot.
// If the log cannot be read, there is no evidence either way: silence is never held against you.
const PUSHES = new Set(['push', 'force_push', 'branch_creation', 'pr_merge', 'merge_queue_merge']);
const MOST_DAYS = 14;

export function createPushLog({ gateway, repo, fetch = globalThis.fetch }) {
  async function pushes() {
    const base = await gateway();
    if (!base || !repo) return null;
    const res = await fetch(`${base}/repos/${repo}/activity?per_page=100&time_period=month`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = await res.json();
    if (!Array.isArray(items)) throw new Error('that is not a push log');
    const owner = repo.split('/')[0].toLowerCase();
    return items.filter((i) => PUSHES.has(i.activity_type) && i.actor?.login?.toLowerCase() === owner).map((i) => new Date(i.timestamp)).sort((a, b) => a - b);
  }

  return {
    async days({ from, now, timezone = 'UTC' }) {
      let all;
      try { all = await pushes(); } catch (error) { console.error(`GitHub's record is unavailable: ${error.message}`); return null; }
      if (!all) return null;

      const dayOf = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
      const timeOf = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(t);
      const nameOf = (day) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00Z`)).replace(',', '');
      const endOf = (day) => {
        const utc = Date.parse(`${day}T23:59:59Z`);
        const local = Date.parse(`${new Date(utc).toLocaleString('sv-SE', { timeZone: timezone }).replace(' ', 'T')}Z`);
        return new Date(2 * utc - local).toISOString();
      };

      const today = dayOf(now);
      const dates = new Set();
      for (let t = Date.parse(from); t <= Date.parse(now); t += 6 * 3600_000) dates.add(dayOf(t));
      dates.add(today);
      return [...dates].slice(-MOST_DAYS).map((date) => {
        const done = all.filter((t) => dayOf(t) === date);
        const last = done.at(-1);
        const missed = !last && date !== today;
        const what = last ? `${done.length === 1 ? '1 push to GitHub, at' : `${done.length} pushes to GitHub, the last at`} ${timeOf(last)}`
          : missed ? 'no pushes to GitHub' : 'no pushes to GitHub so far, and the day is not over yet';
        return { date, pushes: done.length, missed, at: last?.toISOString() ?? (missed ? endOf(date) : new Date(now).toISOString()), text: `${nameOf(date)}: ${what}.` };
      });
    },
  };
}
