import { expect } from "chai";
import { readingMinutes } from "../../lib/reading-time.mjs";

const words = (n) => "word ".repeat(n).trim();

// 356 words is just under a minute and a half, so one more word tips it to 2
// minutes. Anything wrongly counted on top of this shows up.
const BRINK = words(356);
const ignores = (extra) => expect(readingMinutes(`${BRINK}\n\n${extra}`), extra).to.equal(1);
const counts = (extra) => expect(readingMinutes(`${BRINK}\n\n${extra}`), extra).to.equal(2);

describe("reading-time — rounding", () => {
  it("rounds to the nearest minute at 238 words a minute", () => {
    expect(readingMinutes(words(356))).to.equal(1);
    expect(readingMinutes(words(357))).to.equal(2);
  });

  it("never says less than one minute", () => {
    expect(readingMinutes("")).to.equal(1);
    expect(readingMinutes("Two words")).to.equal(1);
  });
});

describe("reading-time — what a reader never sees", () => {
  it("leaves out front matter", () => {
    expect(readingMinutes(`---\ntitle: 'Extra words'\n---\n${BRINK}`)).to.equal(1);
  });

  it("leaves out shortcodes and HTML tags", () => {
    ignores('{% image "set/IMG_1", "some alt text" %}');
    ignores('<a href="/about/" target="_blank"></a>');
  });

  it("leaves out all comments, cspell ones included", () => {
    ignores("<!-- excerpt -->");
    ignores("<!-- cspell:words Limbrick Waipawa -->");
    ignores("<!--\nseveral\nlines\n-->");
  });

  it("leaves out fenced and inline code", () => {
    ignores("```js\nconst a = 1;\n\nconst b = 2;\n```");
    ignores("~~~\nsome code\n~~~");
    ignores("`npm run build`");
  });

  it("counts the prose after code", () => {
    counts("```\ncode\n```\nafter");
  });

  it("leaves out link and image addresses", () => {
    ignores("[](/posts/gigs/some-gig/) ![](../img/photo.jpg)");
    ignores('[](https://en.wikipedia.org/wiki/Devolve_(ep) "")');
  });

  it("keeps the link text", () => {
    counts("[more](/about/)");
  });
});

describe("reading-time — footnotes", () => {
  it("leaves out references and definitions", () => {
    ignores("[^1]\n\n[^1]: A note about it\n[^two]: Another note");
  });

  it("leaves out indented continuation lines and paragraphs", () => {
    ignores("[^1]: First line\n    second line\n\n    Second paragraph\n\n\tThird paragraph");
  });

  it("counts the paragraph after a definition", () => {
    counts("[^1]: A note\n\n    more note\n\nAfterwards");
  });

  it("does not count a reference as part of the word count", () => {
    ignores("[^1] [^note]");
  });
});
