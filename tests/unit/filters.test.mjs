import { expect } from "chai";
import { readableDate, fullDate, shortDate, isoDate, nzDateTime, limit, markdownLibrary } from "../../lib/filters.mjs";

describe("filters — limit", () => {
  it("returns the first n items", () => {
    expect(limit([1, 2, 3, 4, 5], 3)).to.deep.equal([1, 2, 3]);
  });

  it("returns everything when n exceeds the length", () => {
    expect(limit([1, 2], 10)).to.deep.equal([1, 2]);
  });

  it("returns an empty array for a count of zero", () => {
    expect(limit([1, 2, 3], 0)).to.deep.equal([]);
  });

  it("handles an empty array", () => {
    expect(limit([], 5)).to.deep.equal([]);
  });

  it("does not mutate the input", () => {
    const source = [1, 2, 3, 4];
    limit(source, 2);
    expect(source).to.deep.equal([1, 2, 3, 4]);
  });

  it("throws on a non-array", () => {
    expect(() => limit("not an array", 2)).to.throw(TypeError);
    expect(() => limit(undefined, 2)).to.throw(TypeError);
  });

  it("throws on a negative or non-integer count", () => {
    expect(() => limit([1, 2], -1)).to.throw(TypeError);
    expect(() => limit([1, 2], 1.5)).to.throw(TypeError);
    expect(() => limit([1, 2], "3")).to.throw(TypeError);
  });
});

describe("filters — nzDateTime", () => {
  const nz = (day) => nzDateTime(new Date(day));

  it("is +13:00 in summer and +12:00 in winter", () => {
    expect(nz("2026-01-15")).to.equal("2026-01-15T00:00:00+13:00");
    expect(nz("2026-07-19")).to.equal("2026-07-19T00:00:00+12:00");
  });

  it("uses midnight's offset on the days daylight saving starts and ends", () => {
    expect(nz("2026-09-27")).to.equal("2026-09-27T00:00:00+12:00");
    expect(nz("2026-09-28")).to.equal("2026-09-28T00:00:00+13:00");
    expect(nz("2026-04-05")).to.equal("2026-04-05T00:00:00+13:00");
    expect(nz("2026-04-06")).to.equal("2026-04-06T00:00:00+12:00");
  });

  it("throws on a non-Date", () => {
    expect(() => nzDateTime("2026-07-19")).to.throw(TypeError);
  });
});

describe("filters — isoDate", () => {
  it("formats as YYYY-MM-DD for sitemap lastmod", () => {
    expect(isoDate(new Date("2026-07-19T00:00:00Z"))).to.equal("2026-07-19");
  });

  it("zero-pads month and day", () => {
    expect(isoDate(new Date("2026-02-03T00:00:00Z"))).to.equal("2026-02-03");
  });

  it("drops the time, so a rebuild does not churn the sitemap", () => {
    const morning = isoDate(new Date("2026-07-19T01:30:00Z"));
    const evening = isoDate(new Date("2026-07-19T23:45:00Z"));
    expect(morning).to.equal(evening);
    expect(morning).to.not.contain("T");
  });

  it("throws on a non-Date", () => {
    expect(() => isoDate("2026-07-19")).to.throw(TypeError);
    expect(() => isoDate(undefined)).to.throw(TypeError);
  });

  it("throws on an unparseable Date", () => {
    expect(() => isoDate(new Date("nope"))).to.throw(TypeError);
  });
});

describe("filters — readableDate", () => {
  it("formats a date the way the site displays it", () => {
    expect(readableDate(new Date("2026-07-19T00:00:00Z"))).to.equal("Sunday, 19 July 2026");
  });

  it("uses en-GB day-before-month ordering, not US ordering", () => {
    // 3 February, not March 2 — this is the failure mode a locale slip produces
    expect(readableDate(new Date("2026-02-03T00:00:00Z"))).to.equal("Tuesday, 3 February 2026");
  });

  it("does not zero-pad the day", () => {
    expect(readableDate(new Date("2026-05-01T00:00:00Z"))).to.contain(" 1 May ");
  });

  it("throws on a non-Date rather than rendering 'Invalid Date' into the page", () => {
    expect(() => readableDate("2026-07-19")).to.throw(TypeError);
    expect(() => readableDate(undefined)).to.throw(TypeError);
    expect(() => readableDate(null)).to.throw(TypeError);
  });

  it("throws on an unparseable Date", () => {
    expect(() => readableDate(new Date("not a date"))).to.throw(TypeError);
  });
});

describe("filters — fullDate", () => {
  it("formats without the weekday", () => {
    expect(fullDate(new Date("2026-07-19T00:00:00Z"))).to.equal("19 July 2026");
  });

  it("throws on a non-Date or an unparseable one", () => {
    expect(() => fullDate("2026-07-19")).to.throw(TypeError, "fullDate");
    expect(() => fullDate(new Date("not a date"))).to.throw(TypeError, "fullDate");
  });
});

describe("filters — shortDate", () => {
  it("formats with a short month", () => {
    expect(shortDate(new Date("2026-07-19T00:00:00Z"))).to.equal("19 Jul 2026");
  });

  it("shortens September to Sep, not en-GB's Sept", () => {
    expect(shortDate(new Date("2026-09-04T00:00:00Z"))).to.equal("4 Sep 2026");
  });

  it("throws on a non-Date or an unparseable one", () => {
    expect(() => shortDate(undefined)).to.throw(TypeError, "shortDate");
    expect(() => shortDate(new Date("not a date"))).to.throw(TypeError, "shortDate");
  });
});

describe("filters — markdownLibrary", () => {
  it("renders markdown to HTML", () => {
    expect(markdownLibrary.render("*hello*").trim()).to.equal("<p><em>hello</em></p>");
  });

  it("returns empty output for empty input", () => {
    expect(markdownLibrary.render("")).to.equal("");
  });

  it("passes inline HTML through, which posts rely on", () => {
    expect(markdownLibrary.render('<div class="x">raw</div>')).to.contain('<div class="x">raw</div>');
  });

  it("supports footnotes", () => {
    const out = markdownLibrary.render("Text with a note[^1]\n\n[^1]: The note.");
    expect(out).to.contain("footnote");
  });

  it("does not leak footnote state between renders", () => {
    // Both renders share one markdown-it instance. If footnote state carried
    // over, the second render's ids would be offset from the first.
    const first = markdownLibrary.render("A[^1]\n\n[^1]: one.");
    const second = markdownLibrary.render("B[^1]\n\n[^1]: two.");
    expect(second.replace(/B|two/g, (m) => (m === "B" ? "A" : "one"))).to.equal(first);
  });

  it("gives repeat footnote references ids without a colon", () => {
    // html-validate's valid-id rule only allows letters, digits, - and _.
    const out = markdownLibrary.render("A[^1] and again[^1]\n\n[^1]: The note.");
    expect(out).to.contain('id="fnref1"');
    expect(out).to.contain('id="fnref1-1"');
    expect(out).not.to.match(/fnref\d+:\d+/);
  });

  it("points each footnote backref at its repeat reference's dashed id", () => {
    const out = markdownLibrary.render("A[^1] and again[^1]\n\n[^1]: The note.");
    expect(out).to.contain('href="#fnref1"');
    expect(out).to.contain('href="#fnref1-1"');
  });

  it("exposes the same instance Eleventy uses for .md files", () => {
    expect(markdownLibrary).to.have.property("render").that.is.a("function");
  });

  it("renders aligned table columns as classes, not inline style attributes", () => {
    const out = markdownLibrary.render("| L | R | C |\n|:---|---:|:---:|\n| a | b | c |\n");
    expect(out).to.contain('class="ta-left"');
    expect(out).to.contain('class="ta-right"');
    expect(out).to.contain('class="ta-center"');
    expect(out).to.not.contain("style=");
  });

  it("leaves unaligned table columns without a class", () => {
    const out = markdownLibrary.render("| A |\n|---|\n| a |\n");
    expect(out).to.not.contain("class=");
    expect(out).to.not.contain("style=");
  });
});
