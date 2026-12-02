// Minimal DOM substitute for handler integration tests. No layout, browser,
// clipboard permissions, CSS, native print or accessibility claims are made here.
export function createDOM() {
  const elements = new Map();
  class Element {
    constructor(tag = 'div') {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.listeners = new Map();
      this.attributes = new Map();
      this.dataset = {};
      this.hidden = false;
      this.value = '';
      this.disabled = false;
      this.className = '';
      this.ownText = '';
    }
    set textContent(value) { this.ownText = String(value); this.children = []; }
    get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(''); }
    append(...children) {
      for (const child of children) { child.parentElement = this; this.children.push(child); }
    }
    replaceChildren(...children) {
      this.ownText = '';
      this.children = [];
      this.append(...children.map((c) => typeof c === 'string' ? text(c) : c));
    }
    setAttribute(key, value) {
      this.attributes.set(key, String(value));
      if (key === 'id') { this.id = String(value); elements.set(this.id, this); }
      if (key === 'value') this.value = String(value);
      if (key.startsWith('data-')) this.dataset[key.slice(5)] = String(value);
    }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    addEventListener(type, handler) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), handler]);
    }
    async dispatch(type, details = {}) {
      const event = { target: this, preventDefault() {}, ...details };
      for (const handler of this.listeners.get(type) ?? []) await handler(event);
    }
    closest(selector) {
      const match = selector.match(/^button\[data-(.+)\]$/);
      return this.tagName === 'BUTTON' && match && this.dataset[match[1]] ? this : null;
    }
    focus() { document.activeElement = this; }
  }
  const text = (value) => ({ nodeType: 3, textContent: String(value) });
  const document = {
    activeElement: null,
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => new Element(tag),
    createTextNode: text,
    querySelectorAll: (selector) => {
      if (selector === '[data-copy]') return copies;
      throw new Error(`Unsupported test DOM selector: ${selector}`);
    },
  };
  const ids = ['presets', 'searchForm', 'q', 'results', 'modes', 'school', 'kidLang', 'tab-notice', 'tab-kids', 'pane-notice', 'pane-kids', 'printBtn', 'cachedBtn', 'loading', 'plan', 'banner', 'days', 'fresh', 'hero', 'ttHead', 'strip', 'blocks', 'noticeEn', 'noticeHi', 'kids', 'printNone', 'demoBtn', 'announce'];
  for (const id of ids) { const el = new Element(); el.setAttribute('id', id); }
  const button = (attr, value) => {
    const b = new Element('button');
    b.setAttribute(attr, value);
    return b;
  };
  elements.get('modes').append(...['standard', 'cautious'].map((v) => button('data-mode', v)));
  elements.get('kidLang').append(...['en', 'hi'].map((v) => button('data-lang', v)));
  const tabs = new Element();
  tabs.append(elements.get('tab-notice'), elements.get('tab-kids'));
  const copies = ['noticeEn', 'noticeHi'].map((id) => button('data-copy', id));
  return { document, window: new Element(), copies, get: document.getElementById };
}
