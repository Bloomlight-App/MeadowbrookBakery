(() => {
  const extension = () => (typeof browser !== 'undefined' ? browser : chrome);
  const extensionHost = {
    send: (message) => extension().runtime.sendMessage(message),
    measure: (el) => window.__bloomlightContrastReading.read(el)
  };

  window.__bloomlightHighlight = (finding, host = extensionHost) => {
    let measured = null;

    const removeHighlight = () => {
      document.querySelectorAll('.bloomlight-highlight-overlay').forEach(label => label.remove());
      document.querySelectorAll('.bloomlight-highlight-box').forEach(box => box.remove());
    };

    const drawBox = (el) => {
      document.querySelectorAll('.bloomlight-highlight-box').forEach(box => box.remove());

      const rect = el.getBoundingClientRect();
      const box = document.createElement('div');
      box.className = 'bloomlight-highlight-box';
      box.style.top = `${rect.top + window.scrollY}px`;
      box.style.left = `${rect.left + window.scrollX}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      document.body.appendChild(box);
    };

    const READING_ICONS = {
      scan: '<rect x="3" y="3" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"></rect>',
      live: '<circle cx="8" cy="8" r="5" fill="currentColor"></circle>'
    };

    const readingRow = (kind, term, value) => {
      const row = document.createElement('div');
      row.className = 'bloomlight-highlight-row';

      const label = document.createElement('dt');
      label.title = term;
      label.setAttribute('aria-label', term);
      label.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">${READING_ICONS[kind]}</svg>`;

      const reading = document.createElement('dd');
      reading.textContent = value;

      row.append(label, reading);
      return row;
    };

    const noteBlock = (text, kind) => {
      const note = document.createElement('p');
      note.className = `bloomlight-highlight-note bloomlight-highlight-note-${kind}`;
      note.textContent = text;
      return note;
    };

    const buildHeader = () => {
      const header = document.createElement('div');
      header.className = 'bloomlight-highlight-header';

      if (finding.impact) {
        const impact = document.createElement('span');
        impact.className = 'bloomlight-highlight-impact';
        impact.textContent = finding.impact;
        header.append(impact);
      }

      const close = document.createElement('span');
      close.className = 'bloomlight-highlight-close';
      close.textContent = '×';
      close.onclick = (event) => {
        event.stopPropagation();
        removeHighlight();
      };
      header.append(close);

      return header;
    };

    const buildCard = (found) => {
      const card = document.createElement('div');
      card.className = 'bloomlight-highlight-overlay';
      card.append(buildHeader());

      const body = document.createElement('div');
      body.className = 'bloomlight-highlight-body';
      card.append(body);

      const title = document.createElement('strong');
      title.className = 'bloomlight-highlight-title';
      title.textContent = finding.title;
      body.append(title);

      if (finding.summary) {
        const summary = document.createElement('span');
        summary.className = 'bloomlight-highlight-summary';
        summary.textContent = finding.summary;
        body.append(summary);
      }

      if (finding.scan || finding.live) {
        const reading = document.createElement('dl');
        reading.className = 'bloomlight-highlight-reading';
        if (finding.scan) reading.append(readingRow('scan', 'Scan found', finding.scan));
        if (finding.live) reading.append(readingRow('live', 'Right now', finding.live));
        body.append(reading);
      }

      if (finding.contrast) {
        const reading = document.createElement('dl');
        reading.className = 'bloomlight-highlight-reading bloomlight-contrast-reading';
        reading.append(readingRow('scan', 'Scan found', `${finding.contrast.ratio}:1`));
        body.append(reading);
      }

      if (finding.selector && !found) {
        body.append(noteBlock('Bloomlight cannot find this on the page any more. If you have fixed it, mark it resolved.', 'alert'));
      } else if (!finding.selector && finding.location) {
        body.append(noteBlock(finding.location, 'where'));
      }

      if (found && finding.contrast) {
        const fix = document.createElement('button');
        fix.type = 'button';
        fix.className = 'bloomlight-highlight-action';
        fix.textContent = 'Fix the contrast';
        fix.onclick = () => host.send({
          action: 'openContrastEditor',
          contrast: { ...finding.contrast, selector: finding.selector, label: finding.label, measured }
        });
        body.append(fix);
      }

      if (finding.image) {
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'bloomlight-highlight-action';
        edit.textContent = 'Resize this image';
        edit.onclick = () => host.send({
          action: 'openImageEditor',
          image: { ...finding.image, selector: finding.selector, label: finding.label }
        });
        body.append(edit);
      }

      if (finding.font) {
        const convert = document.createElement('button');
        convert.type = 'button';
        convert.className = 'bloomlight-highlight-action';
        convert.textContent = 'Convert this font';
        convert.onclick = () => host.send({ action: 'openFontConverter', font: finding.font });
        body.append(convert);
      }

      if (finding.reload) {
        const reload = document.createElement('button');
        reload.type = 'button';
        reload.className = 'bloomlight-highlight-action';
        reload.textContent = 'Reload without cache';
        reload.onclick = () => host.send({ action: 'reloadUncached', card: finding });
        body.append(reload);
      }

      if (finding.statusNote) body.append(noteBlock(finding.statusNote, 'status'));

      return card;
    };

    const makeDraggable = (label) => {
      const handle = label.querySelector('.bloomlight-highlight-header');
      let grabX = 0;
      let grabY = 0;

      const move = (event) => {
        label.style.left = `${event.pageX - grabX}px`;
        label.style.top = `${event.pageY - grabY}px`;
      };

      const drop = (event) => {
        delete label.dataset.dragging;
        handle.releasePointerCapture(event.pointerId);
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', drop);
      };

      handle.addEventListener('pointerdown', (event) => {
        if (event.target.closest('.bloomlight-highlight-close')) return;

        const rect = label.getBoundingClientRect();
        grabX = event.pageX - (rect.left + window.scrollX);
        grabY = event.pageY - (rect.top + window.scrollY);
        label.dataset.moved = 'true';
        label.dataset.dragging = 'true';
        handle.setPointerCapture(event.pointerId);
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', drop);
        event.preventDefault();
      });
    };

    const place = (label, el) => {
      if (!el) {
        const margin = 12;
        label.style.top = `${window.scrollY + margin}px`;
        label.style.left = `${window.scrollX + Math.max(margin, (window.innerWidth - label.offsetWidth) / 2)}px`;
        return;
      }

      const rect = el.getBoundingClientRect();
      const labelWidth = label.offsetWidth;
      const labelHeight = label.offsetHeight;
      const margin = 12;

      let left = rect.left + window.scrollX + (rect.width / 2) - (labelWidth / 2);
      const minLeft = window.scrollX + margin;
      const maxLeft = window.scrollX + window.innerWidth - labelWidth - margin;
      left = Math.max(minLeft, Math.min(left, maxLeft));

      let top;
      const spaceAbove = rect.top;
      const spaceBelow = window.innerHeight - rect.bottom;

      if (spaceAbove >= labelHeight + margin) {
        top = rect.top + window.scrollY - labelHeight - margin;
      } else if (spaceBelow >= labelHeight + margin) {
        top = rect.bottom + window.scrollY + margin;
      } else {
        top = window.scrollY + margin;
      }

      label.style.top = `${top}px`;
      label.style.left = `${left}px`;
    };

    const watchForLateElement = () => {
      const observer = new MutationObserver((mutations, obs) => {
        if (document.querySelector(finding.selector)) {
          obs.disconnect();
          highlightElement();
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => observer.disconnect(), 5000);
    };

    const measureContrast = async (card, el) => {
      measured = await host.measure(el).catch(() => null);
      if (!measured) return;

      const passes = measured.ratio >= finding.contrast.required;
      const reading = card.querySelector('.bloomlight-contrast-reading');
      reading.append(readingRow('live', 'Right now', `${measured.ratio}:1, ${passes ? 'passes' : 'fails'}`));
      if (passes) {
        reading.after(noteBlock('On screen this passes. The scan could not see what is really behind this text, so this is probably a false alarm. If it reads well to you, ignore it.', 'status'));
      }
    };

    const highlightElement = () => {
      removeHighlight();

      const el = window.__bloomlightFindElement(finding.selector, finding.label);

      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (finding.selector) watchForLateElement();
      }

      const label = buildCard(el);
      label.style.visibility = 'hidden';
      document.body.appendChild(label);
      makeDraggable(label);

      let measuring = null;
      const settle = async () => {
        if (el && finding.contrast) await (measuring ||= measureContrast(label, el));
        if (el) drawBox(el);
        if (!label.dataset.moved) place(label, el);
        label.style.visibility = 'visible';
      };

      window.addEventListener('scrollend', settle, { once: true });
      setTimeout(settle, 700);
    };

    // Give the page a short moment to render any dynamic client-side content
    setTimeout(highlightElement, 200);
  };
})();
