// Simple Visual Reaction
// Stage cycles: idle → ready (red, random delay) → go (green) → click → result → next
// Anticipation guard: clicking while red invalidates the trial.

const SimpleMode = {
  id: 'simple',
  name: '简单视觉反应',
  trialsPerSet: 15,

  render(container, onDone) {
    container.innerHTML = `
      <div class="training">
        <div class="training-header">
          <h2>简单视觉反应</h2>
          <button class="btn secondary" data-nav="home">← 返回</button>
        </div>
        <div class="training-instructions">
          <strong>玩法：</strong> 屏幕变红时等待，变<span style="color:var(--accent)">绿色</span>立刻点击。<br>
          <strong>规则：</strong> 红色期间点击 = 抢跑（无效）。一组 <b>${this.trialsPerSet}</b> 次。
        </div>
        <div class="training-progress">
          <span>进度: <b id="trial-count">0 / ${this.trialsPerSet}</b></span>
          <span>上次: <b id="last-rt">—</b></span>
          <span>本组均值: <b id="set-mean">—</b></span>
        </div>
        <div class="stage idle" id="stage">点击开始</div>
        <div class="trial-dots" id="dots"></div>
      </div>
    `;

    const stage = container.querySelector('#stage');
    const trialCount = container.querySelector('#trial-count');
    const lastRt = container.querySelector('#last-rt');
    const setMean = container.querySelector('#set-mean');
    const dots = container.querySelector('#dots');

    const trials = [];
    let stageState = 'idle';
    let stimulusTs = 0;
    let readyTimer = null;

    const updateDisplay = () => {
      trialCount.textContent = `${trials.length} / ${this.trialsPerSet}`;
      const last = trials[trials.length - 1];
      if (last) {
        lastRt.textContent = last.valid ? `${last.rt}ms` : '抢跑';
        lastRt.className = last.valid ? rtClass(last.rt) : 'rt-bad';
      }
      const stats = computeStats(trials);
      setMean.textContent = stats.mean ? `${stats.mean}ms` : '—';
      setMean.className = rtClass(stats.mean);
      dots.innerHTML = trials.map(t => `<span class="trial-dot ${t.valid ? 'valid' : 'invalid'}"></span>`).join('');
    };

    const startTrial = () => {
      stageState = 'ready';
      stage.className = 'stage ready';
      stage.textContent = '等待绿色…';
      const delay = 1500 + Math.random() * 2500;
      readyTimer = setTimeout(() => {
        stageState = 'go';
        stage.className = 'stage go';
        stage.textContent = '点击!';
        stimulusTs = performance.now();
      }, delay);
    };

    const finish = () => {
      if (trials.length === 0) return;
      const session = {
        id: `s-${Date.now()}`,
        mode: this.id,
        ts: Date.now(),
        trials,
        stats: computeStats(trials),
      };
      Storage.addSession(session);
      onDone(session);
    };

    const handleClick = () => {
      if (stageState === 'idle') {
        startTrial();
        return;
      }
      if (stageState === 'ready') {
        // anticipation
        clearTimeout(readyTimer);
        trials.push({ rt: null, valid: false, reason: 'anticipation' });
        stage.className = 'stage error';
        stage.textContent = '抢跑了！太早点击';
        stageState = 'idle';
        updateDisplay();
        setTimeout(() => {
          if (trials.length >= this.trialsPerSet) {
            finish();
          } else {
            startTrial();
          }
        }, 900);
        return;
      }
      if (stageState === 'go') {
        const rt = Math.round(performance.now() - stimulusTs);
        const valid = rt < 800;
        trials.push({ rt: valid ? rt : null, valid, raw: rt });
        stage.className = 'stage result';
        stage.innerHTML = valid
          ? `<div class="big-number">${rt}<span style="font-size:24px">ms</span></div><div class="sub-text">点击屏幕继续</div>`
          : `<div class="big-number rt-bad">${rt}<span style="font-size:24px">ms</span></div><div class="sub-text">反应过慢，已忽略</div>`;
        stageState = 'idle';
        updateDisplay();
        if (trials.length >= this.trialsPerSet) {
          setTimeout(finish, 1000);
        }
        return;
      }
    };

    stage.addEventListener('click', handleClick);

    // Keyboard shortcut: spacebar
    const keyHandler = (e) => {
      if (e.code === 'Space' && document.body.contains(stage)) {
        e.preventDefault();
        handleClick();
      }
    };
    document.addEventListener('keydown', keyHandler);

    return () => {
      clearTimeout(readyTimer);
      document.removeEventListener('keydown', keyHandler);
    };
  },
};

window.SimpleMode = SimpleMode;
