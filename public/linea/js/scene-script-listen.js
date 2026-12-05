/* 8B Linea · MIT · 6ca6a7f */
motionKit.scene('listen', () => {
  const root = document.getElementById('listen');
  const voice = root.querySelector('.listen__panel--voice');
  const read = root.querySelector('.listen__panel--read');
  const voiceTrack = root.querySelector('.listen__track--voice');
  const rows = [...root.querySelectorAll('.listen__track--read > .listen__row')];
  const wide = matchMedia('(min-width: 48rem)');
  const pairs = rows.map((row, index) => {
    const clone = row.cloneNode(true);
    clone.classList.add('listen__row--voice');
    const text = clone.querySelector('.m-caption__text');
    const words = (text.dataset.voice || text.textContent).trim().split(/\s+/);
    text.lang = 'fr';
    text.textContent = '';
    words.forEach((word, i) => {
      const span = document.createElement('span');
      span.className = 'listen__word';
      span.style.setProperty('--h', (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + word.length))).toFixed(2));
      span.textContent = word;
      text.append(span, i < words.length - 1 ? ' ' : '');
    });
    motionKit.set(clone, { '--i': index, '--n': rows.length });
    voiceTrack.append(clone);
    return [row, clone];
  });
  root.querySelectorAll('.listen__wave > i').forEach((bar, index) => motionKit.set(bar, { '--listen-k': index }));
  motionKit.measure(() => pairs.forEach(([row, clone]) => {
    const shift = wide.matches
      ? { '--listen-dx': `${-(row.offsetLeft - read.offsetWidth + row.offsetWidth + 32)}px`, '--listen-dy': '0px' }
      : { '--listen-dx': '0px', '--listen-dy': `${voice.offsetHeight}px` };
    motionKit.set(row, shift);
    motionKit.set(clone, shift);
  }));
});
