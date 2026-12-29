/*
  Reading time, worked out from a post's markdown at build, so nobody has to
  guess it in front matter.
*/

import { stripFrontMatter } from "./spellcheck-targets.mjs";
import { wordCount } from "./structured-data.mjs";

const WORDS_PER_MINUTE = 238;

const FENCED_CODE = /^(```|~~~)[\s\S]*?^\1.*$/gm;
const INLINE_CODE = /`[^`\n]+`/g;
// cspell comments included, which the spell checker keeps but no reader sees.
const COMMENT = /<!--[\s\S]*?-->/g;

// A definition runs on only through indented lines, blank lines between them
// included, so the paragraph after it is still counted.
const FOOTNOTE_DEFINITION = /^ {0,3}\[\^[^\]\n]+\]:.*(?:\n(?:[ \t]*\n)*(?: {4}|\t).*)*/gm;
const FOOTNOTE_REFERENCE = /\[\^[^\]\n]+\]/g;

// The "(address)" after link text or image alt, relative ones included. Allows
// one level of brackets, as in Wikipedia addresses.
const LINK_ADDRESS = /\]\((?:[^()\n]|\([^()\n]*\))*\)/g;

/** Whole minutes to read a post's visible words, never less than one. */
export function readingMinutes(markdown) {
  const prose = stripFrontMatter(markdown)
    .replace(FENCED_CODE, "")
    .replace(INLINE_CODE, "")
    .replace(COMMENT, "")
    .replace(FOOTNOTE_DEFINITION, "")
    .replace(FOOTNOTE_REFERENCE, "")
    .replace(LINK_ADDRESS, "]");

  return Math.max(1, Math.round(wordCount(prose) / WORDS_PER_MINUTE));
}
