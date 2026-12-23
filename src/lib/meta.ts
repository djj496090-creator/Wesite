// Dynamic OpenGraph & meta tag updater for SPA routes

function setMeta(selector: string, attr: string, value: string) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    if (selector.includes('property=')) {
      const m = selector.match(/property="([^"]+)"/);
      if (m) el.setAttribute('property', m[1]);
    } else if (selector.includes('name=')) {
      const m = selector.match(/name="([^"]+)"/);
      if (m) el.setAttribute('name', m[1]);
    }
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function updatePageMeta(title: string, description: string, image?: string): void {
  const fullTitle = `${title} · Obsidian Arcade`;
  document.title = fullTitle;
  setMeta('meta[name="description"]', 'content', description);
  setMeta('meta[property="og:title"]', 'content', fullTitle);
  setMeta('meta[property="og:description"]', 'content', description);
  if (image) {
    setMeta('meta[property="og:image"]', 'content', image);
  }
}
