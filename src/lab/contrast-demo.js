(() => {
  const { base, backgrounds } = document.currentScript.dataset;
  const loadContrast = () => import(`${base}contrast/index.js`);

  const loadImage = (url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

  // Without the extension there is no screenshot of the page, so the fixer
  // shades the samples `rake lab_backgrounds` took ahead of time.
  const sampleFor = (article) => async () => {
    const image = await loadImage(`${backgrounds}${article.id}.png`);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return { pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
  };

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bloomlight-finding]');
    if (!button) return;

    const finding = JSON.parse(button.dataset.bloomlightFinding);
    window.__bloomlightHighlight(finding, {
      measure: async () => finding.measured,
      send: ({ action, contrast }) => {
        if (action === 'openContrastEditor') {
          window.__bloomlightOpenContrastEditor(contrast, loadContrast, sampleFor(button.closest('article')));
        }
      }
    });
  });

  // With ?backgrounds, hides the text on each card the fixer shades and marks
  // the card with where that text sits, for `rake lab_backgrounds` to crop.
  if (new URLSearchParams(location.search).has('backgrounds')) {
    window.addEventListener('load', () => {
      document.querySelectorAll('#site-disclaimer, #consent-bar').forEach((notice) => notice.setAttribute('hidden', ''));
      document.body.classList.remove('overflow-hidden');

      document.querySelectorAll('[data-bloomlight-finding]').forEach((button) => {
        const { selector, label, contrast } = JSON.parse(button.dataset.bloomlightFinding);
        const el = window.__bloomlightFindElement(selector, label);
        if (!contrast || !el || window.__bloomlightContrastReading.backdropOf(el)?.kind !== 'image') return;

        el.setAttribute('data-bloomlight-measuring', '');
        const rect = el.getBoundingClientRect();
        button.closest('article').dataset.background = [rect.left + window.scrollX, rect.top + window.scrollY, rect.width, rect.height]
          .map(Math.round)
          .join(' ');
      });
    });
  }
})();
