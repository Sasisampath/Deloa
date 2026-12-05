(() => {
  const settings = document.querySelector('#tune');
  const preview = document.getElementById('agreement-preview-status');
  const [itemLine, advanceLine] = settings.querySelectorAll('.tune__line');
  let units = 150, product = 'cotton bags', advance = 30;

  function updateLine(line, text) {
    line.textContent = text;
    line.style.setProperty('--len', String([...text].length));
  }

  settings.addEventListener('click', event => {
    const button = event.target.closest('button[data-preview-options]');
    if (!button) return;

    const choices = button.dataset.previewOptions.split('|');
    const previous = Number(button.dataset.previewPicked ?? 0);
    const next = (previous + 1) % choices.length;
    const choice = choices[next];
    const setting = button.getAttribute('aria-label');
    button.dataset.previewPicked = String(next);
    preview.textContent = setting + ' · ' + choice;
    if (button.classList.contains('tune__tag')) button.textContent = choice;

    if (setting === 'Products') product = choice.toLowerCase();
    if (setting === 'Minimum order quantity') units = Number.parseInt(choice, 10);
    if (setting === 'Advance payment preference') advance = Number.parseInt(choice, 10);

    // The example agreement uses a fixed €3 unit price entirely within this preview.
    updateLine(itemLine, units + ' ' + product);
    updateLine(advanceLine, '€' + (units * 3 * advance / 100) + ' deposit');
  });
})();
