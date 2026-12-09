(() => {
  const base = document.currentScript.dataset.base;
  const loadContrast = () => import(`${base}contrast/index.js`);

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bloomlight-finding]');
    if (!button) return;

    const finding = JSON.parse(button.dataset.bloomlightFinding);
    window.__bloomlightHighlight(finding, {
      measure: async () => finding.measured,
      send: ({ action, contrast }) => {
        if (action === 'openContrastEditor') window.__bloomlightOpenContrastEditor(contrast, loadContrast);
      }
    });
  });
})();
