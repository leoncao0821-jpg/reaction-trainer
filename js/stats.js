// Stats view: progress chart + recent session history.

const MODE_LABELS = {
  simple: '简单反应',
  choice: '选择反应',
  gonogo: 'Go/No-Go',
};

const StatsView = {
  chart: null,

  render(container) {
    const sessions = Storage.getAllSessions();

    if (sessions.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>暂无训练记录</h3>
          <p>完成一次训练后，这里会显示你的进步曲线和历史成绩。</p>
        </div>
      `;
      return;
    }

    const daily = aggregateDaily(sessions);
    const recent = sessions.slice().sort((a, b) => b.ts - a.ts).slice(0, 30);

    container.innerHTML = `
      <h2 style="margin-bottom:16px">数据与进步</h2>

      <div class="chart-card">
        <h3>每日平均反应时间趋势</h3>
        <div class="chart-wrap"><canvas id="progress-chart"></canvas></div>
        <p style="font-size:12px;color:var(--text-muted);margin-top:8px">
          绿线 = 目标区间 (170–190ms)。每个点是当日所有训练会话的均值。
        </p>
      </div>

      <div class="chart-card">
        <h3>各模式对比</h3>
        <div class="chart-wrap"><canvas id="mode-chart"></canvas></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin:20px 0 12px">
        <h3 style="font-size:16px">最近 ${recent.length} 次训练</h3>
        <button class="btn secondary" id="export-btn">导出 JSON</button>
        <button class="btn danger" id="clear-btn" style="margin-left:8px">清空数据</button>
      </div>
      <div class="history-list">
        <div class="history-row head">
          <span>时间</span>
          <span>模式</span>
          <span>均值</span>
          <span>最佳</span>
          <span class="col-hide-sm">有效/无效</span>
          <span class="col-hide-sm">详情</span>
        </div>
        ${recent.map(s => this.renderRow(s)).join('')}
      </div>
    `;

    this.renderProgressChart(daily);
    this.renderModeChart(sessions);

    container.querySelector('#export-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(Storage.load(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reaction-training-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    container.querySelector('#clear-btn').addEventListener('click', () => {
      if (confirm('确定要清空所有训练数据吗？此操作无法撤销。')) {
        Storage.clearAll();
        this.render(container);
      }
    });
  },

  renderRow(s) {
    const date = new Date(s.ts);
    const timeStr = `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    const mode = MODE_LABELS[s.mode] || s.mode;
    const mean = s.stats.mean != null ? `<span class="${rtClass(s.stats.mean)}">${s.stats.mean}ms</span>` : '—';
    const best = s.stats.best != null ? `<span class="${rtClass(s.stats.best)}">${s.stats.best}ms</span>` : '—';
    const extra = s.mode === 'gonogo'
      ? `漏${s.stats.misses ?? 0} 冲${s.stats.falseAlarms ?? 0}`
      : s.mode === 'choice'
      ? `准确率 ${s.stats.accuracy ?? 0}%`
      : '';
    return `
      <div class="history-row">
        <span>${timeStr}</span>
        <span><span class="mode-tag">${mode}</span></span>
        <span>${mean}</span>
        <span>${best}</span>
        <span class="col-hide-sm">${s.stats.valid} / ${s.stats.invalid}</span>
        <span class="col-hide-sm" style="color:var(--text-muted)">${extra}</span>
      </div>
    `;
  },

  renderProgressChart(daily) {
    const canvas = document.getElementById('progress-chart');
    if (!canvas) return;
    if (this.chart) {
      this.chart.destroy();
    }
    this.chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: daily.map(d => d.date.slice(5)),
        datasets: [
          {
            label: '每日均值 (ms)',
            data: daily.map(d => d.mean),
            borderColor: '#00d4aa',
            backgroundColor: 'rgba(0, 212, 170, 0.1)',
            tension: 0.3,
            fill: true,
            pointRadius: 5,
            pointHoverRadius: 7,
          },
          {
            label: '目标上限 (190ms)',
            data: daily.map(() => 190),
            borderColor: 'rgba(0, 212, 170, 0.4)',
            borderDash: [5, 5],
            pointRadius: 0,
            fill: false,
          },
          {
            label: '目标下限 (170ms)',
            data: daily.map(() => 170),
            borderColor: 'rgba(0, 212, 170, 0.4)',
            borderDash: [5, 5],
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#e8edf2' } },
        },
        scales: {
          x: { ticks: { color: '#8b95a8' }, grid: { color: '#2a3147' } },
          y: {
            ticks: { color: '#8b95a8' },
            grid: { color: '#2a3147' },
            title: { display: true, text: 'ms', color: '#8b95a8' },
          },
        },
      },
    });
  },

  renderModeChart(sessions) {
    const canvas = document.getElementById('mode-chart');
    if (!canvas) return;

    const byMode = { simple: [], choice: [], gonogo: [] };
    for (const s of sessions) {
      if (s.stats.mean != null && byMode[s.mode]) {
        byMode[s.mode].push(s.stats.mean);
      }
    }
    const avg = arr => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
    const best = arr => arr.length ? Math.min(...arr) : 0;

    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['简单反应', '选择反应', 'Go/No-Go'],
        datasets: [
          {
            label: '历史均值 (ms)',
            data: [avg(byMode.simple), avg(byMode.choice), avg(byMode.gonogo)],
            backgroundColor: 'rgba(52, 152, 219, 0.6)',
          },
          {
            label: '最佳成绩 (ms)',
            data: [best(byMode.simple), best(byMode.choice), best(byMode.gonogo)],
            backgroundColor: 'rgba(0, 212, 170, 0.6)',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#e8edf2' } } },
        scales: {
          x: { ticks: { color: '#8b95a8' }, grid: { color: '#2a3147' } },
          y: { ticks: { color: '#8b95a8' }, grid: { color: '#2a3147' } },
        },
      },
    });
  },
};

window.StatsView = StatsView;
