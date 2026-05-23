// Go / No-Go Inhibition Training
// Stream of stimuli; 70% Go (green circle → press space) and 30% No-Go (red square → DO NOT press).
// Each stimulus shows for 700ms with a 800-1400ms inter-stimulus interval.
// Trains response inhibition — directly relevant to "don't engage" / "don't dodge yet" decisions.

const GoNoGoMode = {
  id: 'gonogo',
  name: 'Go/No-Go 抑制',
  totalTrials: 30,
  goRatio: 0.7,
  stimulusDuration: 700,
  isiMin: 800,
  isiMax: 1400,

  render(container, onDone) {
    container.innerHTML = `
      <div class="training">
        <div class="training-header">
          <h2>Go / No-Go 抑制训练</h2>
          <button class="btn secondary" data-nav="home">← 返回</button>
        </div>
        <div class="training-instructions">
          <strong>玩法：</strong> 看到<span style="color:var(--accent)">绿色圆</span>立刻按<b>空格</b>（Go），看到<span style="color:var(--danger)">红色方块</span><b>不要按</b>（No-Go）。<br>
          <strong>规则：</strong> 该按时没按 = 漏击；不该按时按了 = 冲动错误。一组 <b>${this.totalTrials}</b> 个刺激。
        </div>
        <div class="training-progress">
          <span>进度: <b id="trial-count">0 / ${this.totalTrials}</b></span>
          <span>Go 均值: <b id="go-mean">—</b></span>
          <span>漏击: <b id="miss">0</b></span>
          <span>冲动错误: <b id="false-alarm">0</b></span>
        </div>
        <div class="stage idle" id="stage">按空格开始</div>
        <div class="trial-dots" id="dots"></div>
      </div>
    `;

    const stage = container.querySelector('#stage');
    const trialCount = container.querySelector('#trial-count');
    const goMeanEl = container.querySelector('#go-mean');
    const missEl = container.querySelector('#miss');
    const faEl = container.querySelector('#false-alarm');
    const dots = container.querySelector('#dots');

    const trials = [];
    let running = false;
    let currentTrial = null;
    let stimulusTimer = null;
    let isiTimer = null;
    let responseHandled = false;

    const updateDisplay = () => {
      trialCount.textContent = `${trials.length} / ${this.totalTrials}`;
      const goCorrect = trials.filter(t => t.type === 'go' && t.correct);
      const goRts = goCorrect.map(t => ({ rt: t.rt, valid: true }));
      const stats = computeStats(goRts);
      goMeanEl.textContent = stats.mean ? `${stats.mean}ms` : '—';
      goMeanEl.className = rtClass(stats.mean);
      missEl.textContent = trials.filter(t => t.type === 'go' && !t.correct).length;
      faEl.textContent = trials.filter(t => t.type === 'nogo' && !t.correct).length;
      dots.innerHTML = trials.map(t => `<span class="trial-dot ${t.correct ? 'valid' : 'invalid'}"></span>`).join('');
    };

    const finish = () => {
      const goCorrect = trials.filter(t => t.type === 'go' && t.correct);
      const stats = computeStats(goCorrect.map(t => ({ rt: t.rt, valid: true })));
      stats.misses = trials.filter(t => t.type === 'go' && !t.correct).length;
      stats.falseAlarms = trials.filter(t => t.type === 'nogo' && !t.correct).length;
      stats.accuracy = trials.length
        ? Math.round((trials.filter(t => t.correct).length / trials.length) * 100)
        : 0;
      const session = {
        id: `s-${Date.now()}`,
        mode: this.id,
        ts: Date.now(),
        trials,
        stats,
      };
      Storage.addSession(session);
      running = false;
      onDone(session);
    };

    const nextTrial = () => {
      if (trials.length >= this.totalTrials) {
        stage.className = 'stage idle';
        stage.textContent = '完成！正在保存…';
        setTimeout(finish, 600);
        return;
      }
      // Inter-stimulus interval
      stage.className = 'stage idle';
      stage.innerHTML = '<div style="font-size:48px;color:#3a4258">+</div>';
      const isi = this.isiMin + Math.random() * (this.isiMax - this.isiMin);
      isiTimer = setTimeout(() => {
        const isGo = Math.random() < this.goRatio;
        currentTrial = {
          type: isGo ? 'go' : 'nogo',
          stimulusTs: performance.now(),
        };
        responseHandled = false;
        stage.className = 'stage idle';
        stage.innerHTML = isGo
          ? '<div class="shape circle-green"></div>'
          : '<div class="shape square-red"></div>';
        stimulusTimer = setTimeout(() => {
          // Stimulus ended without (further) response
          if (!responseHandled) {
            // No response: correct for nogo, miss for go
            const correct = currentTrial.type === 'nogo';
            trials.push({
              type: currentTrial.type,
              rt: null,
              valid: false,
              correct,
              reason: correct ? 'inhibit' : 'miss',
            });
            updateDisplay();
          }
          nextTrial();
        }, this.stimulusDuration);
      }, isi);
    };

    const handleResponse = () => {
      if (!running) return;
      if (!currentTrial || responseHandled) return;
      responseHandled = true;
      const rt = Math.round(performance.now() - currentTrial.stimulusTs);
      const correct = currentTrial.type === 'go';
      trials.push({
        type: currentTrial.type,
        rt,
        valid: correct, // RT counts only for correct go-responses
        correct,
      });
      updateDisplay();
      clearTimeout(stimulusTimer);
      // Brief feedback
      stage.innerHTML = correct
        ? `<div style="color:var(--accent);font-size:48px">✓ ${rt}ms</div>`
        : `<div style="color:var(--danger);font-size:48px">✗ 冲动</div>`;
      setTimeout(nextTrial, 350);
    };

    const handleKey = (e) => {
      if (!document.body.contains(stage)) return;
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!running) {
        running = true;
        nextTrial();
        return;
      }
      handleResponse();
    };

    stage.addEventListener('click', (e) => {
      if (!running) {
        running = true;
        nextTrial();
      } else {
        handleResponse();
      }
    });

    document.addEventListener('keydown', handleKey);

    return () => {
      clearTimeout(stimulusTimer);
      clearTimeout(isiTimer);
      document.removeEventListener('keydown', handleKey);
      running = false;
    };
  },
};

window.GoNoGoMode = GoNoGoMode;
