(() => {
  const extension = () => (typeof browser !== 'undefined' ? browser : chrome);
  const loadFromExtension = () => import(extension().runtime.getURL('contrast/index.js'));
  const PANEL_ID = 'bloomlight-contrast-editor';

  const LABELS = {
    foreground: 'Text color',
    background: 'Background color',
    swap: 'Swap the text and background colors',
    foregroundLightness: 'Lighten or darken the text',
    backgroundLightness: 'Lighten or darken the background'
  };

  const savedColors = (el) => ({
    color: el.style.color,
    backgroundColor: el.style.backgroundColor,
    opacity: el.style.getPropertyValue('opacity'),
    opacityPriority: el.style.getPropertyPriority('opacity')
  });

  const restoreColors = (el, saved) => {
    el.style.color = saved.color;
    el.style.backgroundColor = saved.backgroundColor;
    el.style.setProperty('opacity', saved.opacity, saved.opacityPriority);
  };

  const note = (text) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'bloomlight-contrast-note';
    paragraph.textContent = text;
    return paragraph;
  };

  const openEditor = async ({ selector, label, foreground, background, required, measured }, loadContrast = loadFromExtension) => {
    document.getElementById(PANEL_ID)?.remove();

    const contrast = await loadContrast();
    const el = window.__bloomlightFindElement(selector, label);
    if (!el) return;

    const chrome_ = window.__bloomlightPanel;
    const paintsBackground = window.__bloomlightContrastReading.cssColor(getComputedStyle(el).backgroundColor)[3] === 1;
    const faded = Number(getComputedStyle(el).opacity) < 1;
    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.className = 'bloomlight-panel bloomlight-contrast-editor';

    const root = document.createElement('div');
    root.className = 'bloomlight-panel-body';
    root.setAttribute('data-contrast-tool', '');
    root.dataset.foreground = foreground;
    root.dataset.background = measured?.background || background;
    root.dataset.required = required;
    root.dataset.showPreview = 'false';
    root.innerHTML = contrast.tool({ preview: false, labels: LABELS });
    if (!paintsBackground) root.append(note('What is behind this text comes from the page around it, so the preview only changes the text color.'));
    if (faded) root.append(note('This text is faded with opacity. The preview takes the fade out, so take it out of your styles too.'));
    root.append(note('The page below is only a preview. Nothing on your site changes until you put these colors in your styles.'));

    const saved = savedColors(el);
    if (faded) el.style.setProperty('opacity', '1', 'important');
    const close = () => {
      restoreColors(el, saved);
      tool.disconnect();
      target.disconnect();
      grown.disconnect();
      window.removeEventListener('resize', reflow);
      panel.remove();
    };

    panel.append(chrome_.header(panel, 'Fix the contrast', close), root);
    document.body.appendChild(panel);
    document.querySelectorAll('.bloomlight-highlight-overlay').forEach(card => card.remove());

    const reflow = () => chrome_.keepOnScreen(panel, el);
    const grown = new ResizeObserver(reflow);

    const target = new contrast.ContrastTarget(el, {
      properties: paintsBackground ? { foreground: 'color', background: 'background-color' } : { foreground: 'color' }
    }).connect(root);
    const tool = new contrast.ContrastTool(root).connect();

    chrome_.placeClearOf(panel, el);
    grown.observe(panel);
    window.addEventListener('resize', reflow);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  window.__bloomlightOpenContrastEditor = openEditor;
})();
