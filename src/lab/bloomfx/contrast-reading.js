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

  const read = async (el) => {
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
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, left * scale, top * scale, width * scale, height * scale, 0, 0, canvas.width, canvas.height);

    return worstContrast(context.getImageData(0, 0, canvas.width, canvas.height).data, text);
  };

  window.__bloomlightContrastReading = { worstContrast, cssColor, opacity, read };
})();
