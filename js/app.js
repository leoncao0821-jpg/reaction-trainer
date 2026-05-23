// Main router + home view.
// Modes are registered on window by their respective files.

const MODES = {
  simple: window.SimpleMode,
  choice: window.ChoiceMode,
  gonogo: window.GoNoGoMode,
};

const App = {
  view: null,
  cleanup: null,

  init() {
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        const target = nav.dataset.nav;
        if (target === 'home') this.go('home');
        else if (target === 'stats') this.go('stats');
        else if (MODES[target]) this.go(target);
      }
    });
    this.go('home');
  },

  go(view) {
    if (this.cleanup) {
      this.cleanup();
      this.cleanup = null;
    }
    this.view = view;
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.nav === view);
    });
    const container = document.getElementById('view');
    if (view === 'home') {
      this.renderHome(container);
    } else if (view === 'stats') {
      StatsView.render(container);
    } else if (MODES[view]) {
      this.cleanup = MODES[view].render(container, (session) => {
        this.renderSessionResult(container, session, view);
      });
    }
  },

  renderHome(container) {
    const sessions = Storage.getAllSessions();
    const recent = sessions.slice(-20);
    const all = sessions.length;

    // Compute simple mode baseline (for the "current baseline" stat)
    const simpleRecent = recent.filter(s => s.mode === 'simple' && s.stats.mean != null).slice(-5);
    const baseline = simpleRecent.length
      ? Math.round(simpleRecent.reduce((a, s) => a + s.stats.mean, 0) / simpleRecent.length)
      : null;

    const personalBest = sessions
      .filter(s => s.stats.best != null)
      .reduce((min, s) => (min == null || s.stats.best < min ? s.stats.best : min), null);

    const today = new Date().toDateString();
    const todaySessions = sessions.filter(s => new Date(s.ts).toDateString() === today).length;

    // Trend: compare last 5 vs previous 5 of same-mode sessions where possible
    const trend = this.computeTrend(sessions);

    container.innerHTML = `
      <div class="home-hero">
        <div class="stat-card">
          <div class="stat-label">当前基线 (简单反应)</div>
          <div class="stat-value ${baseline ? rtClass(baseline) : ''}">${baseline ? baseline + 'ms' : '—'}</div>
          <div class="stat-sub">最近 5 次均值</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">最佳成绩</div>
          <div class="stat-value ${personalBest ? rtClass(personalBest) : ''}">${personalBest ? personalBest + 'ms' : '—'}</div>
          <div class="stat-sub">单次最快</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">趋势</div>
          <div class="stat-value ${trend.cls}">${trend.text}</div>
          <div class="stat-sub">${trend.sub}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">今日训练</div>
          <div class="stat-value">${todaySessions}</div>
          <div class="stat-sub">总计 ${all} 次会话</div>
        </div>
      </div>

      <div class="section-title">今日推荐</div>
      <div class="training-instructions" style="margin-bottom:24px">
        ${this.recommendation(sessions, todaySessions)}
      </div>

      <div class="section-title">选择训练模式</div>
      <div class="mode-grid">
        <button class="mode-card" data-nav="simple">
          <h3>⚡ 简单视觉反应</h3>
          <p>屏幕变绿即点击。这是测量纯反应速度的基线，对应 Human Benchmark。</p>
          <div class="mode-meta">15 次 · 约 2 分钟</div>
        </button>
        <button class="mode-card" data-nav="choice">
          <h3>🎯 选择反应</h3>
          <p>看到颜色按对应键。训练判断 + 反应，更接近游戏中的实际决策。</p>
          <div class="mode-meta">20 次 · 约 3 分钟</div>
        </button>
        <button class="mode-card" data-nav="gonogo">
          <h3>🛑 Go / No-Go 抑制</h3>
          <p>该出手时出手，该忍住时忍住。训练抑制控制，减少冲动操作。</p>
          <div class="mode-meta">30 次 · 约 2 分钟</div>
        </button>
      </div>

      ${all > 0 ? `
        <div class="section-title" style="margin-top:32px">最近训练</div>
        <div class="history-list">
          ${sessions.slice().sort((a,b) => b.ts - a.ts).slice(0, 5).map(s => StatsView.renderRow(s)).join('')}
        </div>
      ` : `
        <div class="training-instructions" style="margin-top:24px">
          <strong>第一次使用？</strong> 建议从 <b>简单视觉反应</b> 开始，先做 1–2 组建立你的基线，
          再尝试选择反应。Go/No-Go 适合在你有基线之后做（它直接训练'不冲动'的能力）。
        </div>
      `}
    `;
  },

  computeTrend(sessions) {
    const simpleAll = sessions.filter(s => s.mode === 'simple' && s.stats.mean != null);
    if (simpleAll.length < 6) {
      return { text: '—', sub: '需更多数据', cls: '' };
    }
    const recent = simpleAll.slice(-5).map(s => s.stats.mean);
    const prior = simpleAll.slice(-10, -5).map(s => s.stats.mean);
    const recentAvg = recent.reduce((a,b)=>a+b,0) / recent.length;
    const priorAvg = prior.reduce((a,b)=>a+b,0) / prior.length;
    const delta = Math.round(recentAvg - priorAvg);
    if (delta < -5) return { text: `↓ ${Math.abs(delta)}ms`, sub: '正在进步', cls: 'target' };
    if (delta > 5) return { text: `↑ ${delta}ms`, sub: '可能疲劳', cls: 'warn' };
    return { text: '≈', sub: '稳定状态', cls: '' };
  },

  recommendation(sessions, todayCount) {
    if (sessions.length === 0) {
      return `<strong>欢迎！</strong> 从 <b>简单视觉反应</b> 模式开始，做 1–2 组建立你的基线水平。
              科学训练的第一步是知道自己的起点。`;
    }
    if (todayCount === 0) {
      return `<strong>今日训练计划：</strong> 1 组简单反应 + 1 组选择反应 + 1 组 Go/No-Go。
              <br>总用时约 8 分钟，不要超过 3 组否则容易疲劳反伤进步。`;
    }
    if (todayCount < 3) {
      return `今日已完成 <b>${todayCount}</b> 组。建议再做 <b>${3 - todayCount}</b> 组，覆盖不同模式。
              如果感觉反应变慢，立即停止——疲劳训练会破坏神经适应。`;
    }
    return `今日已完成 <b>${todayCount}</b> 组，已达推荐量。<strong>建议休息</strong>。
            过度训练会导致反应时变长，明天再来效果更好。`;
  },

  renderSessionResult(container, session, mode) {
    const stats = session.stats;
    const trials = session.trials;
    const modeObj = MODES[mode];

    const extraRows = mode === 'gonogo'
      ? `
        <div class="stat-card"><div class="stat-label">漏击</div><div class="stat-value">${stats.misses ?? 0}</div></div>
        <div class="stat-card"><div class="stat-label">冲动错误</div><div class="stat-value">${stats.falseAlarms ?? 0}</div></div>
      `
      : mode === 'choice'
      ? `<div class="stat-card"><div class="stat-label">准确率</div><div class="stat-value">${stats.accuracy ?? 0}%</div></div>`
      : '';

    container.innerHTML = `
      <div class="training">
        <div class="training-header">
          <h2>${modeObj.name} · 训练完成</h2>
          <button class="btn secondary" data-nav="home">← 返回首页</button>
        </div>
        <div class="stage result" style="height:auto;padding:32px">
          <div class="big-number ${rtClass(stats.mean)}">${stats.mean ?? '—'}<span style="font-size:24px">ms</span></div>
          <div class="sub-text">平均反应时间</div>
        </div>
        <div class="results-summary">
          <div class="stat-card"><div class="stat-label">中位数</div><div class="stat-value">${stats.median ?? '—'}ms</div></div>
          <div class="stat-card"><div class="stat-label">最佳</div><div class="stat-value ${rtClass(stats.best)}">${stats.best ?? '—'}ms</div></div>
          <div class="stat-card"><div class="stat-label">标准差</div><div class="stat-value">${stats.std ?? '—'}ms</div></div>
          <div class="stat-card"><div class="stat-label">有效次数</div><div class="stat-value">${stats.valid}/${trials.length}</div></div>
          ${extraRows}
        </div>
        <div class="trial-dots">
          ${trials.map(t => `<span class="trial-dot ${(mode === 'gonogo' ? t.correct : (t.valid && t.correct !== false)) ? 'valid' : 'invalid'}"></span>`).join('')}
        </div>
        <div class="training-actions">
          <button class="btn" data-nav="${mode}">再来一组</button>
          <button class="btn secondary" data-nav="stats">查看进步曲线</button>
          <button class="btn secondary" data-nav="home">返回首页</button>
        </div>
        ${this.feedback(stats, mode)}
      </div>
    `;
  },

  feedback(stats, mode) {
    if (mode !== 'simple' || stats.mean == null) return '';
    let msg = '';
    if (stats.mean <= 190) msg = `🎉 已达成目标区间 (170–190ms)！继续保持，可尝试更难的选择反应模式。`;
    else if (stats.mean <= 220) msg = `不错的成绩。距离目标 ${stats.mean - 190}ms，继续训练。`;
    else if (stats.mean <= 260) msg = `还有提升空间。注意：保持充足睡眠和清醒状态对反应速度影响很大。`;
    else msg = `今天状态可能不佳。检查是否疲劳、屏幕刷新率（建议 60Hz+）、以及是否专注。`;
    return `<div class="training-instructions" style="margin-top:16px">${msg}</div>`;
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
