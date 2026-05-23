// Choice Reaction
// 4 possible stimuli mapped to keys: green/red/blue/yellow → F/J/D/K
// Player must press the correct key matching the stimulus color.
// Trains discrimination + reaction together — closer to actual game decisions.

const ChoiceMode = {
  id: 'choice',
  name: '选择反应',
  trialsPerSet: 20,

  colors: [
    { key: 'f', label: '绿', css: '#00d4aa' },
    { key: 'j', label: '红', css: '#ff4757' },
    { key: 'd', label: '蓝', css: '#3498db' },
    { key: 'k', label: '黄', css: '#ffd02c' },
  ],

  render(container, onDone) {
    const keyMap = this.colors.map(c => `<b>${c.key.toUpperCase()}</b>=${c.label}`).join('  ');
    container.innerHTML = `
      <div class="training">
        <div class="training-header">
          <h2>选择反应</h2>
          <button class="btn secondary" data-nav="home">← 返回</button>
        </div>
        <div class="training-instructions">
          <strong>玩法：</strong> 屏幕显示颜色，立刻按对应键。<br>
          <strong>按键：</strong> ${keyMap}<br>
          <strong>规则：</strong> 按错键 = 错误（仍计时间），无键反应过慢 = 无效。一组 <b>${this.trialsPerSet}</b> 次。
        </div>
        <div class="training-progress">
          <span>进度: <b id="trial-count">0 / ${this.trialsPerSet}</b></span>
          <span>上次: <b id="last-rt">—</b></span>
          <span>本组均值: <b id="set-mean">—</b></span>
          <span>正确率: <b id="accuracy">—</b></span>
        </div>
        <div class="stage idle" id="stage">按空格开始</div>
        <div class="trial-dots" id="dots"></div>
      </div>
    `;

    const stage = container.querySelector('#stage');
    const trialCount = container.querySelector('#trial-count');
    const lastRt = container.querySelector('#last-rt');
    const setMean = container.querySelector('#set-mean');
    const accuracyEl = container.querySelector('#accuracy');
    const dots = container.querySelector('#dots');

    const trials = [];
    let stageState = 'idle';
    let currentColor = null;
    let stimulusTs = 0;
    let readyTimer = null;
    let lapseTimer = null;

    const updateDisplay = () => {
      trialCount.textContent = `${trials.length} / ${this.trialsPerSet}`;
      const last = trials[trials.length - 1];
      if (last) {
        if (last.valid && last.correct) {
          lastRt.textContent = `${last.rt}ms ✓`;
          lastRt.className = rtClass(last.rt);
        } else if (last.valid && !last.correct) {
          lastRt.textContent = `${last.rt}ms ✗`;
          lastRt.className = 'rt-bad';
        } else {
          lastRt.textContent = '无效';
          lastRt.className = 'rt-bad';
        }
      }
      const correctTrials = trials.filter(t => t.valid && t.correct);
      const stats = computeStats(correctTrials.map(t => ({ rt: t.rt, valid: true })));
      setMean.textContent = stats.mean ? `${stats.mean}ms` : '—';
      setMean.className = rtClass(stats.mean);
      const attempted = trials.filter(t => t.valid);
      accuracyEl.textContent = attempted.length
        ? `${Math.round((correctTrials.length / attempted.length) * 100)}%`
        : '—';
      dots.innerHTML = trials.map(t => `<span class="trial-dot ${(t.valid && t.correct) ? 'valid' : 'invalid'}"></span>`).join('');
    };

    const finish = () => {
      const correctOnly = trials.filter(t => t.valid && t.correct).map(t => ({ rt: t.rt, valid: true }));
      const stats = computeStats(correctOnly);
      stats.accuracy = trials.length
        ? Math.round((trials.filter(t => t.valid && t.correct).length / trials.length) * 100)
        : 0;
      const session = {
        id: `s-${Date.now()}`,
        mode: this.id,
        ts: Date.now(),
        trials,
        stats,
      };
      Storage.addSession(session);
      onDone(session);
    };

    const startTrial = () => {
      stageState = 'ready';
      stage.className = 'stage ready';
      stage.textContent = '准备…';
      const delay = 1200 + Math.random() * 2000;
      readyTimer = setTimeout(() => {
        currentColor = this.colors[Math.floor(Math.random() * this.colors.length)];
        stageState = 'go';
        stage.className = 'stage';
        stage.style.background = currentColor.css;
        stage.style.color = '#0a0a0a';
        stage.innerHTML = `<div style="font-size:48px">按 ${currentColor.key.toUpperCase()}</div>`;
        stimulusTs = performance.now();
        lapseTimer = setTimeout(() => {
          if (stageState === 'go') {
            // Lapse — no input
            trials.push({ rt: null, valid: false, reason: 'lapse' });
            stage.style.background = '';
            stage.style.color = '';
            stage.className = 'stage error';
            stage.textContent = '太慢了！';
            stageState = 'idle';
            updateDisplay();
            scheduleNext();
          }
        }, 1500);
      }, delay);
    };

    const scheduleNext = () => {
      if (trials.length >= this.trialsPerSet) {
        setTimeout(finish, 900);
      } else {
        setTimeout(startTrial, 900);
      }
    };

    const recordTrial = (rt, valid, correct) => {
      trials.push({ rt: valid ? rt : null, valid, correct, raw: rt });
      stage.style.background = '';
      stage.style.color = '';
      if (valid && correct) {
        stage.className = 'stage result';
        stage.innerHTML = `<div class="big-number">${rt}<span style="font-size:24px">ms</span></div><div class="sub-text">✓ 正确</div>`;
      } else if (valid && !correct) {
        stage.className = 'stage error';
        stage.innerHTML = `<div class="big-number rt-bad">${rt}<span style="font-size:24px">ms</span></div><div class="sub-text">✗ 按错键</div>`;
      } else {
        stage.className = 'stage error';
        stage.textContent = '抢跑！';
      }
      stageState = 'idle';
      updateDisplay();
      scheduleNext();
    };

    const handleKey = (e) => {
      if (!document.body.contains(stage)) return;
      const key = e.key.toLowerCase();
      if (stageState === 'idle' && e.code === 'Space') {
        e.preventDefault();
        startTrial();
        return;
      }
      if (stageState === 'ready') {
        // anticipation — any key
        if (this.colors.some(c => c.key === key) || e.code === 'Space') {
          clearTimeout(readyTimer);
          trials.push({ rt: null, valid: false, reason: 'anticipation' });
          stage.className = 'stage error';
          stage.textContent = '抢跑了！';
          stageState = 'idle';
          updateDisplay();
          scheduleNext();
        }
        return;
      }
      if (stageState === 'go') {
        const matched = this.colors.find(c => c.key === key);
        if (!matched) return;
        clearTimeout(lapseTimer);
        const rt = Math.round(performance.now() - stimulusTs);
        const correct = matched.key === currentColor.key;
        recordTrial(rt, true, correct);
      }
    };

    document.addEventListener('keydown', handleKey);

    return () => {
      clearTimeout(readyTimer);
      clearTimeout(lapseTimer);
      document.removeEventListener('keydown', handleKey);
    };
  },
};

window.ChoiceMode = ChoiceMode;
