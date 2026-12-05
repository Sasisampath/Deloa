/* 8B Linea · MIT · 6ca6a7f */
(() => {
  const root = document.getElementById('nav');
  if (!root) return;
  const bar = root.querySelector('.nav__bar');
  const toggle = root.querySelector('.nav__toggle');
  const menu = root.querySelector('.menu');
  const close = root.querySelector('.menu__close');
  window.measureNav = () => {
    document.documentElement.style.setProperty('--page-nav-h', `${Math.ceil(bar.getBoundingClientRect().bottom + 12)}px`);
  };
  window.measureNav();
  addEventListener('resize', window.measureNav);
  if (!toggle || !menu || !close) return;
  const open = () => {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    window.motionKit?.wheel?.stop();
    close.focus();
  };
  const shut = (focusToggle = true) => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    window.motionKit?.wheel?.start();
    if (focusToggle) toggle.focus();
  };
  toggle.addEventListener('click', open);
  close.addEventListener('click', () => shut());
  menu.addEventListener('click', event => { if (event.target.closest('a')) shut(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) shut(); });
})();
