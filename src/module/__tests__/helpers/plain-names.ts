/**
 * Attack test (30 Nov 2026): card HTML with escName's one-character spans (`<span>&#91;</span>` …) read back as the
 * plain characters, for tests that look for a card's visible text ("AK-97 [BF]"). Only those exact spans change, so
 * every other escaping check still sees the real HTML.
 */
const CHARS: Record<string, string> = { '&#91;': '[', '&#93;': ']', '&#123;': '{', '&#125;': '}', '&#64;': '@' };
export function plainNames(html: string): string {
  return html.replace(/<span>(&#91;|&#93;|&#123;|&#125;|&#64;)<\/span>/g, (_m, e: string) => CHARS[e] as string);
}
