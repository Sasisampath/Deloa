/* 8B Linea · MIT · 6ca6a7f */
motionKit.scene('setup', () => {
  const steps = document.getElementById('setup').querySelector('.setup__steps');
  const cards = [...steps.children];
  motionKit.measure(() => {
    const gap = parseFloat(getComputedStyle(steps).rowGap) || 0;
    let natural = 0;
    cards.slice(0, -1).forEach((card, index) => {
      natural += card.offsetHeight + gap;
      const stuck = parseFloat(getComputedStyle(cards[index + 1]).top) || 0;
      motionKit.set(card, { '--setup-from': `${natural}px`, '--setup-to': `${natural - stuck}px` });
    });
  });
});
