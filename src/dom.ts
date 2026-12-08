// Small DOM helpers. Every piece of user text goes in through text nodes
// (append / textContent). Nothing in this app sets innerHTML.
import { t } from './i18n';

type Child = Node | string | number | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined;
type Listeners = {
  [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void;
};
export type Props = { on?: Listeners } & { [attr: string]: AttrValue | Listeners };

const FORBIDDEN_ATTRS = new Set(['innerhtml', 'outerhtml', 'srcdoc', 'style', 'src']);

/**
 * Builds an element. Attributes are set with setAttribute, children are
 * appended as text or nodes. `href` only accepts in-app "#/..." routes:
 * external links must go through extLink(), which checks the URL.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key === 'on') {
      for (const [type, fn] of Object.entries(value as Listeners)) {
        if (fn) el.addEventListener(type, fn as EventListener);
      }
      continue;
    }
    const name = key.toLowerCase();
    if (FORBIDDEN_ATTRS.has(name) || name.startsWith('on')) {
      throw new Error(`h(): attribute "${key}" is not allowed`);
    }
    if (value === false || value === null || value === undefined) continue;
    if (name === 'href' && !String(value).startsWith('#')) {
      throw new Error('h(): use extLink() for external links');
    }
    el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'number' ? String(child) : child);
  }
  return el;
}

/**
 * Returns a normalised http(s) URL, or null if the input isn't a safe web
 * link. Accepts "example.com/x" and adds https://. Rejects javascript:,
 * data:, mailto: and friends, credentials in the URL, and hosts without a dot.
 */
export function safeHttpUrl(input: string | null | undefined): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;
  // "example.com:8080/x" has a colon but no scheme, so a digit after the colon
  // means "no scheme here".
  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(raw);
  let url: URL;
  try {
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (!url.hostname.includes('.')) return null;
  if (url.href.length > 2000) return null;
  return url.href;
}

/** "https://www.example.com/a/b" → "example.com" */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * A link that opens in a new tab without giving the other site a handle on
 * this one. Returns null when the URL isn't a safe http(s) link.
 */
export function extLink(
  href: string | null | undefined,
  text: string,
  props?: Props,
): HTMLAnchorElement | null {
  const safe = safeHttpUrl(href);
  if (!safe) return null;
  const a = h(
    'a',
    { ...props, target: '_blank', rel: 'noopener noreferrer', referrerpolicy: 'no-referrer' },
    text,
  );
  a.href = safe;
  return a;
}

let idCounter = 0;
export function uid(prefix = 'f'): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

/** A labelled input/textarea with an error line wired up for screen readers. */
export function field(
  label: string,
  control: HTMLInputElement | HTMLTextAreaElement,
  hint?: string,
): { el: HTMLElement; setError: (message: string | null) => void } {
  control.id ||= uid();
  const hintEl = hint ? h('p', { class: 'hint', id: uid('hint') }, hint) : null;
  const errorEl = h('p', { class: 'error', id: uid('err'), hidden: true });
  const describedBy = [hintEl?.id, errorEl.id].filter(Boolean).join(' ');
  control.setAttribute('aria-describedby', describedBy);
  const el = h('div', { class: 'field' }, h('label', { for: control.id }, label), control, hintEl, errorEl);
  return {
    el,
    setError(message) {
      errorEl.textContent = message ?? '';
      errorEl.hidden = !message;
      if (message) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    },
  };
}

/** Disables a button while an async action runs, so it can't fire twice. */
export async function busy<T>(button: HTMLButtonElement, action: () => Promise<T>): Promise<T> {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    return await action();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** A short message at the bottom of the screen, also read out by screen readers. */
export function notify(message: string, kind: 'info' | 'error' = 'info'): void {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.dataset.kind = kind;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 4500);
}

export function loading(text = t.loading): HTMLElement {
  return h('p', { class: 'loading', role: 'status' }, text);
}
