/* 8B Linea · MIT · 6ca6a7f */
(() => {
  const form = document.getElementById('contact-form');
  if (!(form instanceof HTMLFormElement)) return;
  const status = form.querySelector('.contact__status');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const valid = form.checkValidity();
    status.textContent = valid ? form.dataset.msgOk : form.dataset.msgError;
    if (valid) form.reset();
    else form.querySelector(':invalid')?.focus();
  });
})();
