// Run in the same browser that renders the book. Publish only element
// positions and times so the reader doesn't rematch the transcript on load.
export function indexNarration({ sections, chapters }) {
  const doc = new DOMParser().parseFromString(sections, 'text/html');
  const result = {};
  for (const [id, { src, t, k }] of Object.entries(chapters)) {
    const section = doc.getElementById(id);
    if (!section || k.length !== t.length) throw new Error('Invalid narration for ' + id);
    const elements = [...section.querySelectorAll('h1, h2, h3, p, li, tr, pre.code')];
    // A picture or example is read by its description, which its label begins with.
    const text = elements.map(el => el.matches('pre')
      ? (el.dataset.pic ? el.getAttribute('aria-label').toLowerCase().replace(/[^a-z0-9]+/g, '') : null) :
      el.closest('pre, .meta, .crumb, .outline, .footnotes') || (el.tagName === 'TR' && el.querySelector('th'))
        ? null : el.textContent.toLowerCase().replace(/[^a-z0-9]+/g, ''));
    const eligible = elements.map((_, i) => i).filter(i => text[i] !== null);
    if (!eligible.length) throw new Error('No readable elements in ' + id);
    let cursor = -1;
    const positions = k.map(([line, caption]) => {
      // The element that begins with the line, or is the whole of a short one; failing that, one that holds it.
      for (let n = cursor + 1; n < Math.min(cursor + 12, eligible.length); n++) {
        const target = text[eligible[n]];
        if (line && (line.length < 24 ? target === line : target.startsWith(line.slice(0, 24)))) return eligible[cursor = n];
      }
      cursor = Math.max(cursor, 0);
      for (let n = cursor; n < Math.min(cursor + 12, eligible.length); n++) {
        const target = text[eligible[n]];
        if ((line && target.includes(line.slice(0, 24))) ||
            (caption && caption.length > 3 && target.includes(caption.slice(0, 24)))) {
          cursor = n;
          break;
        }
      }
      return eligible[cursor];
    });
    result[id] = { src, t, positions };
  }
  return result;
}
