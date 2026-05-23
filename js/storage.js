// localStorage wrapper for training sessions.
// Schema: { sessions: Session[] }
// Session: { id, mode, ts, trials, stats }

const STORAGE_KEY = 'rt-trainer-v1';

const Storage = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { sessions: [] };
      const data = JSON.parse(raw);
      if (!Array.isArray(data.sessions)) return { sessions: [] };
      return data;
    } catch (e) {
      console.warn('Storage load failed:', e);
      return { sessions: [] };
    }
  },

  save(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  },

  addSession(session) {
    const data = this.load();
    data.sessions.push(session);
    this.save(data);
  },

  getAllSessions() {
    return this.load().sessions.slice().sort((a, b) => a.ts - b.ts);
  },

  getRecentSessions(n = 10) {
    return this.load().sessions
      .slice()
      .sort((a, b) => b.ts - a.ts)
      .slice(0, n);
  },

  clearAll() {
    localStorage.removeItem(STORAGE_KEY);
  },
};

// Compute summary statistics from a list of trial objects.
// trial: { rt: number, valid: boolean, type?: 'go'|'nogo', correct?: boolean }
function computeStats(trials) {
  const validRts = trials.filter(t => t.valid && typeof t.rt === 'number').map(t => t.rt);
  if (validRts.length === 0) {
    return { mean: null, median: null, best: null, worst: null, std: null, valid: 0, invalid: trials.length };
  }
  const sorted = [...validRts].sort((a, b) => a - b);
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const median = sorted[Math.floor(sorted.length / 2)];
  const variance = sorted.reduce((sum, x) => sum + (x - mean) ** 2, 0) / sorted.length;
  const std = Math.sqrt(variance);
  return {
    mean: Math.round(mean),
    median: Math.round(median),
    best: sorted[0],
    worst: sorted[sorted.length - 1],
    std: Math.round(std),
    valid: validRts.length,
    invalid: trials.length - validRts.length,
  };
}

// Aggregate daily mean reaction time across sessions.
// Returns [{date: 'YYYY-MM-DD', mean: number, sessions: number}, ...]
function aggregateDaily(sessions) {
  const buckets = new Map();
  for (const s of sessions) {
    if (s.stats.mean == null) continue;
    const d = new Date(s.ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!buckets.has(key)) buckets.set(key, { rts: [], sessions: 0 });
    buckets.get(key).rts.push(s.stats.mean);
    buckets.get(key).sessions += 1;
  }
  return [...buckets.entries()]
    .map(([date, { rts, sessions }]) => ({
      date,
      mean: Math.round(rts.reduce((a, b) => a + b, 0) / rts.length),
      sessions,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Classify reaction time relative to user goal (170-190ms).
function rtClass(rt) {
  if (rt == null) return '';
  if (rt < 190) return 'rt-fast';
  if (rt < 220) return 'rt-mid';
  if (rt < 260) return 'rt-slow';
  return 'rt-bad';
}

window.Storage = Storage;
window.computeStats = computeStats;
window.aggregateDaily = aggregateDaily;
window.rtClass = rtClass;
