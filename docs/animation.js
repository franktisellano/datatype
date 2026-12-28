(() => {
  if (!window.DatatypeA11y || !document.fonts) return;

  const section = document.getElementById('animation');
  const button = section.querySelector('button');
  const timeline = section.querySelector('input');
  const clock = section.querySelector('.playback span');
  const rows = section.querySelectorAll('tbody tr');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = Number(timeline.max);

  // Six samples per window, including the five seconds before playback begins.
  const cpu = [22, 48, 35, 70, 58, 81, 62, 43, 74, 88, 55, 37, 69, 90, 75, 48, 64, 82, 59, 40, 21, 8];
  const queue = [35, -20, 65, -45, 50, -30, 55, -40, 25, -60, 45, -15, 35, -55, 30, -25, 40, -65, 15, -50, -40, -20];
  let elapsed = 0;
  let playing = !reduced.matches;
  let visible = false;
  let timer;

  function show(row, expression, unit) {
    const chart = row.querySelector('.chart');
    if (chart.textContent === expression) return;
    row.querySelector('code').textContent = expression;
    chart.textContent = expression;
    DatatypeA11y.enhanceChartElement(chart, { unit, overwrite: true });
  }

  function render() {
    const second = Math.floor(elapsed);
    show(rows[0], '{l:' + cpu.slice(second, second + 6).join(',') + '}', '%');
    show(rows[1], '{b:' + queue.slice(second, second + 6).join(',') + '}', ' files');
    show(rows[2], '{h:' + Math.round(elapsed / duration * 100) + '}');
    timeline.value = elapsed;
    timeline.style.setProperty('--progress', elapsed / duration * 100 + '%');
    timeline.setAttribute('aria-valuetext', elapsed + ' of ' + duration + ' seconds');
    clock.textContent = '0:' + String(second).padStart(2, '0') + ' / 0:' + duration;
  }

  function sync() {
    clearInterval(timer);
    button.textContent = playing ? 'Pause' : elapsed === duration ? 'Replay' : 'Play';
    if (!playing || !visible || document.hidden) return;
    const start = performance.now() - elapsed * 1000;
    timer = setInterval(() => {
      elapsed = Math.min(duration, Math.floor((performance.now() - start) / 100) / 10);
      render();
      if (elapsed === duration) {
        playing = false;
        sync();
      }
    }, 100);
  }

  button.addEventListener('click', () => {
    if (elapsed === duration) elapsed = 0;
    playing = !playing;
    render();
    sync();
  });
  timeline.addEventListener('input', () => {
    playing = false;
    elapsed = timeline.valueAsNumber;
    render();
    sync();
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      playing = false;
      sync();
    }
  });
  document.addEventListener('visibilitychange', sync);
  render();
  section.hidden = false;
  document.fonts.load('1em Datatype').then(faces => {
    if (!faces.length) {
      section.hidden = true;
      return;
    }
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(section.querySelector('table'));
  }, () => { section.hidden = true; });
})();
