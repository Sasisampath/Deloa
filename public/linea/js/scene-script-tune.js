/* 8B Linea · MIT · 6ca6a7f */
motionKit.scene('tune', () => {
  const root = document.getElementById('tune');
  const stage = root.querySelector('.tune__stage');
  const thumbs = [...root.querySelectorAll('.tune__slider > .tune__thumb')];
  const offset = (element, stop) => {
    let x = 0, y = 0;
    for (let node = element; node && node !== stop; node = node.offsetParent) { x += node.offsetLeft; y += node.offsetTop; }
    return { x, y };
  };
  const order = [...document.querySelectorAll('[data-8b-section]')].filter(section => section.getAttribute('data-8b-section') !== 'navigation');
  const calls = order[order.indexOf(root) - 1]?.id === 'calls' ? order[order.indexOf(root) - 1] : null;
  const aside = calls?.querySelector('.calls__aside');
  const sticky = calls?.querySelector('.calls__sticky');
  const screen = calls?.querySelector('.phone__screen');
  const handoff = aside && sticky && screen;
  motionKit.measure(() => {
    thumbs.forEach(thumb => motionKit.set(thumb, { '--tune-track': `${thumb.parentElement.offsetWidth}px` }));
    if (!handoff) return;
    const startScroll = offset(root).y - innerHeight;
    const asideAt = offset(aside);
    const style = getComputedStyle(sticky);
    const released = asideAt.y + aside.offsetHeight - sticky.offsetHeight - startScroll;
    const fromBottom = style.top === 'auto' && style.bottom !== 'auto';
    const stickyY = fromBottom
      ? Math.min(released, innerHeight - (parseFloat(style.bottom) || 0) - sticky.offsetHeight)
      : Math.min(Math.max(asideAt.y - startScroll, parseFloat(style.top) || 0), released);
    const inner = offset(screen, sticky);
    const stageAt = offset(stage);
    motionKit.set(stage, {
      '--tune-x': `${asideAt.x + inner.x + screen.offsetWidth / 2 - (stageAt.x + stage.offsetWidth / 2)}px`,
      '--tune-y': `${stickyY + inner.y + screen.offsetHeight / 2 - (stageAt.y - startScroll + stage.offsetHeight / 2)}px`,
      '--tune-s': innerWidth < 768 ? 0.12 : Math.max(0.16, screen.offsetWidth / stage.offsetWidth)
    });
  });
  if (handoff) root.setAttribute('data-handoff', '');
});
