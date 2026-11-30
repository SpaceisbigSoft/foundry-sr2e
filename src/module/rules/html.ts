/**
 * v0.81.0: the one HTML-escaping helper (the security review found 30 hand-written copies that escaped different
 * characters). Use `escHtml` for any text that goes into HTML: element content AND attribute values (it escapes
 * both quote kinds). Never put document names, labels or anything a player typed into HTML without it.
 *
 * Foundry v14 cleans ChatMessage content, DialogV2 content, notifications and tooltips of scripts and event handlers
 * (checked live), but the system's own windows that write `innerHTML` are not cleaned, and unescaped text still breaks
 * the markup or forges buttons. So: always escape.
 */
const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for HTML content or a quoted attribute value. null/undefined become ''. */
export function escHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] as string);
}

const NAME_CHARS: Record<string, string> = { '[': '&#91;', ']': '&#93;', '{': '&#123;', '}': '&#125;', '@': '&#64;' };

/**
 * Audit 0.99.7 (SEC-B-3): a name (an actor's, an item's, a player's) for chat-card text: `escHtml`, and each of
 * `[ ] { } @` as an entity in a span of its own. Foundry enriches a card's content when it shows it (inline rolls
 * `[[…]]`, `@UUID[…]{…}`, other modules' enrichers), matching each text node's text, where an entity is already
 * decoded: the span puts each of these characters in a text node of its own, so no enricher pattern can form across
 * them (a weapon named `Knife} [[1d1+49]] {` stays text). It reads the same. Element content only: in an attribute
 * value use `escHtml` (enrichers never look at attributes).
 * Only in chat-card HTML: a notification, a window, a label or a title takes `escHtml` (plain names), and escName
 * output is never escaped again (it would show the span tags as text); text taken back from a card goes through a reader that
 * knows the spans (rules/gmtools.ts cardTitle).
 */
export function escName(value: unknown): string {
  return escHtml(value).replace(/[[\]{}@]/g, (c) => `<span>${NAME_CHARS[c] as string}</span>`);
}

/** Escape text for use inside a RegExp (a name matched literally). */
export function escRegExp(value: unknown): string {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
