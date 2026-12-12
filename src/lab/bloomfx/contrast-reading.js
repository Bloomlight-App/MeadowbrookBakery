(() => {
  const extension = () => (typeof browser !== 'undefined' ? browser : chrome);
  const MEASURING = 'data-bloomlight-measuring';
  const WORST_SHARE = 0.05;

  const channel = (value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };

  const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

  const contrast = (a, b) => {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
  };

  const blend = ([r, g, b, alpha = 1], below) => [r, g, b].map((value, i) => value * alpha + below[i] * (1 - alpha));

  const hex = (rgb) => `#${rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

  const worstContrast = (pixels, text) => {
    const readings = [];
    for (let i = 0; i < pixels.length; i += 4) {
      const background = [pixels[i], pixels[i + 1], pixels[i + 2]];
      readings.push({ ratio: contrast(blend(text, background), background), background });
    }
    if (!readings.length) return null;

    readings.sort((a, b) => a.ratio - b.ratio);
    const worst = readings[Math.floor(readings.length * WORST_SHARE)];
    return { ratio: Math.round(worst.ratio * 100) / 100, background: hex(worst.background) };
  };

  const cssColor = (value) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };

  const opacity = (el) => {
    let share = 1;
    for (let node = el; node; node = node.parentElement) share *= Number(getComputedStyle(node).opacity);
    return share;
  };

  const textColor = (el) => {
    const [r, g, b, alpha] = cssColor(getComputedStyle(el).color);
    return [r, g, b, alpha * opacity(el)];
  };

  const painted = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const loadImage = (url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

  const grab = async (el, budget = Infinity) => {
    const rect = el.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const width = Math.min(window.innerWidth, rect.right) - left;
    const height = Math.min(window.innerHeight, rect.bottom) - top;
    if (width < 1 || height < 1) return null;

    const text = textColor(el);
    el.setAttribute(MEASURING, '');
    let shot = null;
    try {
      await painted();
      shot = await extension().runtime.sendMessage({ action: 'captureVisibleTab' });
    } finally {
      el.removeAttribute(MEASURING);
    }
    if (!shot?.dataUrl) return null;

    const image = await loadImage(shot.dataUrl);
    const scale = image.naturalWidth / window.innerWidth;
    const shrink = Math.min(1, Math.sqrt(budget / (width * scale * height * scale)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale * shrink));
    canvas.height = Math.max(1, Math.round(height * scale * shrink));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, left * scale, top * scale, width * scale, height * scale, 0, 0, canvas.width, canvas.height);

    return { pixels: context.getImageData(0, 0, canvas.width, canvas.height).data, text };
  };

  const read = async (el) => {
    const shot = await grab(el);
    return shot && worstContrast(shot.pixels, shot.text);
  };

  const HIT_TESTING = 'data-bloomlight-hit-testing';
  const REPLACED = new Set(['IMG', 'VIDEO', 'PICTURE', 'CANVAS', 'IFRAME', 'EMBED', 'OBJECT', 'svg']);

  // A solid colour can be recoloured. Anything else behind the text, an image,
  // a gradient or a see-through layer, can only be shaded.
  const paintKind = (style, colorOf) => {
    if (!style) return null;
    if (style.backgroundImage && style.backgroundImage !== 'none') return 'image';
    const alpha = colorOf(style.backgroundColor)[3];
    if (alpha === 0) return null;
    return alpha === 1 ? 'solid' : 'image';
  };

  const ours = (node) => Boolean(node.closest?.('[id^="bloomlight-"], [class*="bloomlight-"]'));

  // An image element, or a layer faded with opacity, can't carry the shade
  // itself: it has no background to lay it on, or its opacity would fade the
  // shade too. The shade goes on the nearest box above it that holds the text.
  const shadeAbove = (el, below, index, style) => {
    const host = below.slice(0, index).reverse().find(node => node.contains(el));
    return host
      ? { kind: 'image', node: host, pseudo: null, backgroundImage: style(host).backgroundImage || 'none' }
      : { kind: 'image', node: null };
  };

  // What paints behind the text: the element itself, an ancestor, a ::before
  // or ::after, an image, or a separate layer positioned underneath. Walks down
  // the stack of elements under the middle of the text, checking each one's
  // pseudo-elements, which paint above its own background, before it. `node`
  // and `pseudo` are where a preview writes; `node` is null when nowhere can.
  const findBackdrop = (el, stack, { style = getComputedStyle, colorOf = cssColor } = {}) => {
    const below = stack.includes(el) ? stack.slice(stack.indexOf(el)) : stack.filter(node => node.contains(el));

    for (const [index, node] of below.entries()) {
      if (node !== el && (el.contains(node) || ours(node))) continue;
      if (REPLACED.has(node.tagName)) return shadeAbove(el, below, index, style);

      for (const pseudo of ['::after', '::before', null]) {
        const computed = style(node, pseudo);
        if (pseudo && (!computed || computed.content === 'none' || computed.display === 'none')) continue;
        const kind = paintKind(computed, colorOf);
        if (!kind) continue;
        if (Number(computed.opacity ?? 1) < 1) return shadeAbove(el, below, index, style);
        if (kind === 'solid') return { kind, node, pseudo, color: hex(colorOf(computed.backgroundColor).slice(0, 3)) };
        return { kind, node, pseudo, backgroundImage: computed.backgroundImage || 'none' };
      }
    }

    return null;
  };

  // Decorative layers often ignore the pointer, which hides them from
  // `elementsFromPoint`, so everything answers it for the moment of asking.
  const backdropOf = (el) => {
    const rect = el.getBoundingClientRect();
    const x = (rect.left + rect.right) / 2;
    const y = (rect.top + rect.bottom) / 2;
    if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return null;

    document.documentElement.setAttribute(HIT_TESTING, '');
    try {
      return findBackdrop(el, document.elementsFromPoint(x, y));
    } finally {
      document.documentElement.removeAttribute(HIT_TESTING);
    }
  };

  window.__bloomlightContrastReading = { worstContrast, cssColor, opacity, read, grab, findBackdrop, backdropOf };
})();
