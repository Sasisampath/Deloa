/* 8B Linea · MIT · 6ca6a7f */
motionKit.scene('calls', () => {
  const root = document.getElementById('calls');
  const list = root.querySelector('.calls__list');
  const items = [...list.children];
  const first = items[0], last = items[items.length - 1];
  motionKit.measure(() => {
    const at = motionKit.box(list), top = motionKit.box(first), end = motionKit.box(last);
    motionKit.set(root, { '--calls-top': `${top.y - at.y}px`, '--calls-span': `${end.y + end.h - top.y}px` });
  });
});
