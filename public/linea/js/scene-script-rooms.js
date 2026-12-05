/* 8B Linea · MIT · 6ca6a7f */
motionKit.scene('rooms', () => {
  const root = document.getElementById('rooms');
  const track = root.querySelector('.rooms__track');
  const places = [...track.querySelectorAll('.rooms__place')];
  const wide = matchMedia('(min-width: 48rem)');
  places.forEach(place => {
    const talk = [...place.querySelectorAll('.rooms__talk > *')];
    talk.forEach((line, j) => motionKit.set(line, { '--rooms-j': j }));
    motionKit.set(place, { '--rooms-span': 0.5 + 0.3 * Math.max(0, talk.length - 1) });
  });
  motionKit.measure(() => {
    const width = track.scrollWidth;
    const travel = Math.max(0, width - innerWidth);
    motionKit.set(root, { '--rooms-travel': `${travel}px`, '--rooms-dash': 1 - Math.min(0.9, (innerWidth * 0.6) / width) });
    const end = wide.matches ? 0.66 : 0.4;
    places.forEach(place => {
      const left = motionKit.box(place).x;
      const a = (left - innerWidth) / (travel || 1), b = (left - innerWidth * end) / (travel || 1);
      motionKit.set(place, { '--rooms-a': a, '--rooms-k': 1 / (b - a) });
    });
  });
});
