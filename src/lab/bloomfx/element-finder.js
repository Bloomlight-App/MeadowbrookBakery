(() => {
  const squash = (text) => (text || '').replace(/\s+/g, ' ').trim();

  const labelOf = (el) => squash(el.innerText || el.getAttribute('alt') || el.getAttribute('aria-label'));

  const labelMatches = (el, label) => {
    const text = labelOf(el);
    const wanted = squash(label);
    return wanted.endsWith('…') ? text.startsWith(wanted.slice(0, -1).trim()) : text === wanted;
  };

  window.__bloomlightFindElement = (selector, label, root = document) => {
    if (!selector) return null;

    const matches = [...root.querySelectorAll(selector)];
    return (label && matches.find(el => labelMatches(el, label))) || matches[0] || null;
  };
})();
