(() => {
  const extension = () => (typeof browser !== 'undefined' ? browser : chrome);
  const loadFromExtension = () => import(extension().runtime.getURL('contrast/index.js'));
  const PANEL_ID = 'bloomlight-contrast-editor';
  const BACKDROP = 'data-bloomlight-backdrop';
  const captureFromExtension = (el, budget) => window.__bloomlightContrastReading.grab(el, budget);

  const LABELS = {
    foreground: 'Text color',
    background: 'Background color',
    swap: 'Swap the text and background colors',
    foregroundLightness: 'Lighten or darken the text',
    backgroundLightness: 'Lighten or darken the background'
  };

  const savedColors = (el) => ({
    color: el.style.color,
    opacity: el.style.getPropertyValue('opacity'),
    opacityPriority: el.style.getPropertyPriority('opacity')
  });

  const restoreColors = (el, saved) => {
    el.style.color = saved.color;
    el.style.setProperty('opacity', saved.opacity, saved.opacityPriority);
  };

  // Writes the preview onto whatever paints behind the text. Inline styles
  // can't reach a ::before or ::after, so those take the value through a
  // custom property that a rule in contrast-editor.css paints, which a strict
  // content security policy still allows.
  const backdropWriter = ({ node, pseudo }) => {
    const saved = new Map();
    const write = (property, value) => {
      if (!saved.has(property)) saved.set(property, [node.style.getPropertyValue(property), node.style.getPropertyPriority(property)]);
      node.style.setProperty(property, value, 'important');
    };

    return {
      set(property, value) {
        if (!pseudo) return write(property, value);
        node.setAttribute(BACKDROP, `${pseudo.slice(2)}-${property.slice('background-'.length)}`);
        write('--bloomlight-backdrop', value);
      },
      restore() {
        saved.forEach(([value, priority], property) => node.style.setProperty(property, value, priority));
        if (pseudo) node.removeAttribute(BACKDROP);
      }
    };
  };

  const hiddenWhile = async (selector, work) => {
    const hidden = [...document.querySelectorAll(selector)];
    hidden.forEach(element => element.style.setProperty('visibility', 'hidden', 'important'));
    try {
      return await work();
    } finally {
      hidden.forEach(element => element.style.removeProperty('visibility'));
    }
  };

  const note = (text) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'bloomlight-contrast-note';
    paragraph.textContent = text;
    return paragraph;
  };

  const openEditor = async ({ selector, label, foreground, background, required, measured }, loadContrast = loadFromExtension, capture = captureFromExtension) => {
    window.__bloomlightCloseContrastEditor?.();

    const contrast = await loadContrast();
    const el = window.__bloomlightFindElement(selector, label);
    if (!el) return;

    document.querySelectorAll('.bloomlight-highlight-overlay').forEach(card => card.remove());
    const chrome_ = window.__bloomlightPanel;
    el.scrollIntoView({ block: 'center' });
    const backdrop = window.__bloomlightContrastReading.backdropOf(el);
    const shot = backdrop?.kind === 'image' && backdrop.node
      ? await hiddenWhile('.bloomlight-highlight-box', () => capture(el, contrast.PIXEL_BUDGET)).catch(() => null)
      : null;
    const writer = backdrop?.node && (backdrop.kind === 'solid' || shot) ? backdropWriter(backdrop) : null;
    const faded = Number(getComputedStyle(el).opacity) < 1;
    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.className = 'bloomlight-panel bloomlight-contrast-editor';

    const root = document.createElement('div');
    root.className = 'bloomlight-panel-body';
    root.setAttribute('data-contrast-tool', '');
    root.dataset.foreground = foreground;
    root.dataset.background = backdrop?.color || measured?.background || background;
    root.dataset.required = required;
    root.dataset.showPreview = 'false';
    root.innerHTML = contrast.tool({ preview: false, labels: LABELS });
    if (!backdrop) root.append(note('What is behind this text comes from the page around it, so the preview only changes the text color.'));
    if (shot) root.append(note('Behind this text is a photo, a gradient or a see-through layer, so the background slider lays a dark or light shade over it. Copy gives you the CSS.'));
    if (backdrop?.kind === 'image' && !shot) root.append(note('Behind this text is a photo, a gradient or a see-through layer that this preview can’t read, so it only changes the text color.'));
    if (faded) root.append(note('This text is faded with opacity. The preview takes the fade out, so take it out of your styles too.'));
    root.append(note('The page below is only a preview. Nothing on your site changes until you put these colors in your styles.'));

    const saved = savedColors(el);
    if (faded) el.style.setProperty('opacity', '1', 'important');
    const paint = ({ detail }) => {
      if (detail.image) writer.set('background-image', detail.image.backgroundImage);
      else writer.set('background-color', detail.background);
    };
    if (writer) root.addEventListener('contrast:change', paint);

    const close = () => {
      window.__bloomlightCloseContrastEditor = null;
      restoreColors(el, saved);
      writer?.restore();
      root.removeEventListener('contrast:change', paint);
      tool.disconnect();
      target.disconnect();
      grown.disconnect();
      window.removeEventListener('resize', reflow);
      panel.remove();
    };

    window.__bloomlightCloseContrastEditor = close;
    panel.append(chrome_.header(panel, 'Fix the contrast', close), root);
    document.body.appendChild(panel);

    const reflow = () => chrome_.keepOnScreen(panel, el);
    const grown = new ResizeObserver(reflow);

    const target = new contrast.ContrastTarget(el, { properties: { foreground: 'color' } }).connect(root);
    const tool = new contrast.ContrastTool(root);
    if (shot) tool.setImage({ pixels: shot.pixels, layers: backdrop.backgroundImage });
    tool.connect();

    chrome_.placeClearOf(panel, el);
    grown.observe(panel);
    window.addEventListener('resize', reflow);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  window.__bloomlightOpenContrastEditor = openEditor;
})();
