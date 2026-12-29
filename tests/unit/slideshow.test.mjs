import { expect } from "chai";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { slideshowShortcode, escapeHtml, SLIDESHOW_SCRIPT } from "../../lib/slideshow.mjs";

const MEDIA = "https://media.example.net";

describe("slideshow — escapeHtml", () => {
  it("escapes the characters that would break an attribute or inject markup", () => {
    expect(escapeHtml(`Teen Jesus & the <Jean> "Teasers"`)).to.equal("Teen Jesus &amp; the &lt;Jean&gt; &quot;Teasers&quot;");
  });

  it("leaves plain text alone", () => {
    expect(escapeHtml("Datsuns @ Underworld, London")).to.equal("Datsuns @ Underworld, London");
  });
});

describe("slideshow — slideshowShortcode", () => {
  let setsDir;
  let html;

  before(() => {
    setsDir = fs.mkdtempSync(path.join(os.tmpdir(), "slideshow-"));
    fs.writeFileSync(
      path.join(setsDir, "A-Gig.json"),
      JSON.stringify({
        photos: [
          { name: "IMG_1", width: 800, height: 600 },
          { name: "IMG_2", width: 800, height: 1066, caption: "Support act & friends" },
          { name: "IMG_3", width: 800, height: 600 }
        ]
      })
    );
    fs.writeFileSync(path.join(setsDir, "Empty.json"), JSON.stringify({ photos: [] }));
    fs.writeFileSync(
      path.join(setsDir, "Shared.json"),
      JSON.stringify({
        photos: [
          { name: "IMG_1", width: 800, height: 600, caption: "Band at Venue" },
          { name: "IMG_2", width: 800, height: 600, caption: "Band at Venue" },
          { name: "IMG_3", width: 800, height: 600, caption: "Crowd" }
        ]
      })
    );
    html = slideshowShortcode(MEDIA, "A-Gig", "Band & Co @ Venue", undefined, setsDir);
  });

  after(() => fs.rmSync(setsDir, { recursive: true, force: true }));

  it("wraps everything in the slideshow root the script looks for", () => {
    expect(html).to.match(/^<div class="slideshow" data-slideshow>/);
    expect(html).to.contain('<div class="slideshow-frame">');
  });

  it("renders one figure per photo, numbered for assistive tech", () => {
    const slides = html.match(/<figure class="slideshow-slide"/g);
    expect(slides).to.have.lengthOf(3);
    expect(html).to.contain('aria-label="Photo 1 of 3"');
    expect(html).to.contain('aria-label="Photo 3 of 3"');
  });

  it("uses the responsive picture markup with every URL on the media host", () => {
    expect(html.match(/<picture /g)).to.have.lengthOf(3);
    expect(html.match(/<source /g)).to.have.lengthOf(6);
    expect(html).to.contain(`src="${MEDIA}/photos/A-Gig/IMG_1-800.jpeg"`);
    expect(html).to.contain(`${MEDIA}/photos/A-Gig/IMG_2-400.webp 400w`);
  });

  it("loads the first photo eagerly and the rest lazily", () => {
    const loadings = [...html.matchAll(/loading="(\w+)"/g)].map((m) => m[1]);
    expect(loadings).to.deep.equal(["eager", "lazy", "lazy"]);
  });

  it("loads every slide lazily when the page has a hero", () => {
    const withHero = slideshowShortcode(MEDIA, "A-Gig", "Band", "IMG_1", setsDir);
    const loadings = [...withHero.matchAll(/loading="(\w+)"/g)].map((m) => m[1]);
    expect(loadings).to.deep.equal(["lazy", "lazy", "lazy"]);
  });

  it("numbers the slide's alt when the hero already uses its caption, leaving the figcaption", () => {
    const withHero = slideshowShortcode(MEDIA, "Shared", "Band", "IMG_3", setsDir);
    expect(withHero).to.contain('alt="Crowd, photo 3 of 3"');
    expect(withHero).to.not.contain('alt="Crowd"');
    expect(withHero).to.contain('<figcaption class="slideshow-caption">Crowd</figcaption>');
  });

  it("makes the strip keyboard-focusable and names it after the set", () => {
    expect(html).to.contain('<div class="slideshow-track" tabindex="0" aria-label="Photos: Band &amp; Co @ Venue">');
  });

  it("falls back to a positional alt when a photo has no caption", () => {
    expect(html).to.contain('alt="Band &amp; Co @ Venue, photo 1 of 3"');
    expect(html).to.contain('alt="Band &amp; Co @ Venue, photo 3 of 3"');
  });

  it("numbers the alt text of a caption shared within the set, leaving unique captions and figcaptions as written", () => {
    const shared = slideshowShortcode(MEDIA, "Shared", "Band", undefined, setsDir);
    expect(shared).to.contain('alt="Band at Venue, photo 1 of 3"');
    expect(shared).to.contain('alt="Band at Venue, photo 2 of 3"');
    expect(shared).to.contain('alt="Crowd"');
    expect(shared.match(/<figcaption class="slideshow-caption">Band at Venue<\/figcaption>/g)).to.have.lengthOf(2);
  });

  it("uses a caption as both alt text and a visible figcaption, escaped", () => {
    expect(html).to.contain('alt="Support act &amp; friends"');
    expect(html).to.contain('<figcaption class="slideshow-caption">Support act &amp; friends</figcaption>');
    expect(html.match(/<figcaption/g)).to.have.lengthOf(1);
  });

  it("renders prev/next buttons and a badge: a photo count the script takes over, then the label for screen readers", () => {
    expect(html).to.contain('<button type="button" class="slideshow-prev" aria-label="Previous photo">');
    expect(html).to.contain('<button type="button" class="slideshow-next" aria-label="Next photo">');
    expect(html).to.contain(
      '<p class="slideshow-status" aria-live="polite"><span class="slideshow-count">3 photos</span><span class="visually-hidden"> - Band &amp; Co @ Venue</span></p>'
    );
  });

  it("loads the enhancement script from this origin, deferred", () => {
    expect(SLIDESHOW_SCRIPT).to.equal("/slideshow.js");
    expect(html.trim()).to.match(/<script src="\/slideshow\.js" defer><\/script>$/);
  });

  it("fails the build on an unknown set", () => {
    expect(() => slideshowShortcode(MEDIA, "Nope", "x", undefined, setsDir)).to.throw(/Unknown photo set "Nope"/);
  });

  it("fails the build on an empty set rather than rendering an empty frame", () => {
    expect(() => slideshowShortcode(MEDIA, "Empty", "x", undefined, setsDir)).to.throw(/"Empty" is empty/);
  });
});
