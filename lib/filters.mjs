import markdownIt from "markdown-it";
import markdownItFootnote from "markdown-it-footnote";

/**
 * markdown-it's table rule renders column alignment (`:---`, `---:`, `:---:`)
 * as a `style="text-align:…"` attribute directly on each `<th>`/`<td>`. That
 * is an inline style attribute, which the site's CSP cannot cover with a
 * build-time hash (see lib/csp-hash.mjs) — only a fixed, pre-known value can
 * be hashed, and every table's cells differ. Rewriting it to a class here,
 * once, keeps markdown table alignment working without weakening the CSP
 * for every post that happens to use one (#100). The three classes this
 * produces (ta-left/ta-right/ta-center) are styled in static/index.css.
 */
function tableAlignmentClasses(state) {
  for (const token of state.tokens) {
    if (token.type !== "th_open" && token.type !== "td_open") continue;
    const style = token.attrGet("style");
    if (!style) continue;
    const align = style.replace("text-align:", "");
    token.attrSet("class", `ta-${align}`);
    token.attrs = token.attrs.filter(([name]) => name !== "style");
  }
}

/**
 * The site's markdown renderer. Shared by the `md` filter and by the
 * library Eleventy uses for .md files, so both behave identically.
 */
export const markdownLibrary = markdownIt({ html: true }).use(markdownItFootnote);

markdownLibrary.core.ruler.push("table-alignment-classes", tableAlignmentClasses);

/**
 * When a footnote is referenced more than once, markdown-it-footnote gives
 * each repeat reference an id like `fnref4:1`, and the matching backref an
 * `href="#fnref4:1"`. html-validate's `valid-id` rule rejects the colon, so
 * CI fails on any post that cites a footnote twice. Rewriting the colon to a
 * dash in both renderers keeps every id and its backref link in step.
 */
for (const rule of ["footnote_ref", "footnote_anchor"]) {
  const render = markdownLibrary.renderer.rules[rule];
  markdownLibrary.renderer.rules[rule] = (...args) =>
    render(...args).replace(/(fnref[\w-]*):(\d+)/g, "$1-$2");
}

/**
 * Renders a markdown string to HTML in place. Exposed as the `md` filter so
 * a template can render markdown held in front matter or data.
 */
export function renderMarkdown(content = "") {
  return markdownLibrary.render(content);
}

/**
 * Removes every heading element from rendered HTML. Index pages show each
 * post's excerpt under the post's own <h2> title; the excerpt usually opens
 * with the post's first `##` section heading, which then sat at the same
 * level as the title and muddled the page outline (#254).
 */
export function stripHeadings(html = "") {
  return html.replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>\s*/gi, "");
}

/**
 * The first `count` items of an array, without mutating it.
 *
 * Nunjucks has no Python-style slicing and its built-in `slice` filter splits
 * an array into N chunks rather than truncating, which is a trap worth
 * avoiding in a template.
 */
export function limit(array, count) {
  if (!Array.isArray(array)) {
    throw new TypeError(`limit expects an array, received: ${typeof array}`);
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError(`limit expects a non-negative integer count, received: ${count}`);
  }
  return array.slice(0, count);
}

/**
 * Formats a date as YYYY-MM-DD, the W3C Datetime form sitemaps use for
 * <lastmod>. Deliberately date-only: the time of day is noise for a sitemap
 * and would change the file on every rebuild.
 */
export function isoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError(`isoDate expects a valid Date, received: ${date}`);
  }
  return date.toISOString().slice(0, 10);
}

function displayDate(date, name, options) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError(`${name} expects a valid Date, received: ${date}`);
  }
  return date.toLocaleDateString("en-GB", { year: "numeric", day: "numeric", ...options });
}

/** "Sunday, 19 July 2026", for the list pages and the artist and venue pages. */
export function readableDate(date) {
  return displayDate(date, "readableDate", { weekday: "long", month: "long" });
}

/** "19 July 2026", at the top of a post or gig. */
export function fullDate(date) {
  return displayDate(date, "fullDate", { month: "long" });
}

/** "19 Jul 2026", beside an entry in a list. en-GB's own short form is "Sept". */
export function shortDate(date) {
  return displayDate(date, "shortDate", { month: "short" }).replace("Sept", "Sep");
}
