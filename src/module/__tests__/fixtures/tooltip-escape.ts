// v0.99.7 (audit, SEC-B-7): a data-tooltip is rendered as HTML after the parser undoes one escape: it needs two.
// Functions named f.. must give a fix row; ok.. must not.
import { escHtml } from '../../rules/html.ts';
declare const a: { name: string };
export function f01() { return `<a data-tooltip="${escHtml(a.name)}">x</a>`; }                 // escaped once
export function f02() { return `<a class="c" data-tooltip="Name: ${escHtml(a.name)}">x</a>`; } // once, after text
export function f03() { return `<a data-tooltip='${escHtml(a.name ?? 'none')}'>x</a>`; }        // once, single quotes
export function ok01() { return `<a data-tooltip="${escHtml(escHtml(a.name))}">x</a>`; }      // twice
export function ok02() { return `<a data-tooltip="${escHtml('Fixed words here')}">x</a>`; }   // system text
export function ok03(n: number) { return `<a data-tooltip="${escHtml(n)}">x</a>`; }           // a number
export function ok04() { return `<a title="${escHtml(a.name)}">x</a>`; }                       // title is plain text
export function ok05() { return `<a data-tooltip-text="${escHtml(a.name)}">x</a>`; }           // Foundry's plain-text form
