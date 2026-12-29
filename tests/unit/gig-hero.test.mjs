import { expect } from "chai";
import * as cheerio from "cheerio";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { heroShortcode, hasGallery } from "../../lib/gig-hero.mjs";

const MEDIA = "https://media.example.net";

let setsDir;

const writeSet = (id, photos) => fs.writeFileSync(path.join(setsDir, `${id}.json`), JSON.stringify({ photos }));

before(() => {
  setsDir = fs.mkdtempSync(path.join(os.tmpdir(), "gig-hero-"));
  writeSet("A-Gig", [
    { name: "IMG_1", width: 800, height: 600, caption: `The <Band> & "Friends"` },
    { name: "IMG_2", width: 800, height: 600 }
  ]);
  writeSet("One-Photo", [{ name: "IMG_1", width: 800, height: 600 }]);
});

after(() => fs.rmSync(setsDir, { recursive: true, force: true }));

describe("gig-hero — heroShortcode", () => {
  const hero = (name, label = "Band @ Venue") => heroShortcode(MEDIA, "A-Gig", name, label, setsDir);

  it("renders the photo in a figure, loaded eagerly, in both formats", () => {
    const $ = cheerio.load(hero("IMG_1"));
    expect($("figure.gig-hero")).to.have.lengthOf(1);
    expect($("figure.gig-hero img").attr("src")).to.equal(`${MEDIA}/photos/A-Gig/IMG_1-800.jpeg`);
    expect($("figure.gig-hero img").attr("loading")).to.equal("eager");
    expect($("source").map((_, el) => $(el).attr("type")).get()).to.deep.equal(["image/webp", "image/jpeg"]);
  });

  it("uses the caption, escaped, as alt text and figcaption", () => {
    const html = hero("IMG_1");
    const escaped = "The &lt;Band&gt; &amp; &quot;Friends&quot;";
    expect(html).to.contain(`alt="${escaped}"`);
    expect(html).to.contain(`<figcaption>${escaped}</figcaption>`);
  });

  it("falls back to the escaped label as alt, with no figcaption", () => {
    const html = hero("IMG_2", "Band & Co @ Venue");
    expect(html).to.contain('alt="Band &amp; Co @ Venue"');
    expect(html).to.not.contain("<figcaption");
  });

  it("fails the build on a wrong name, naming the photo and the set", () => {
    expect(() => hero("IMG_9")).to.throw(/No photo "IMG_9" in set "A-Gig"/);
  });

  it("says to add photos when there is no set", () => {
    expect(() => heroShortcode(MEDIA, undefined, "IMG_1", "x", setsDir))
      .to.throw(/hero "IMG_1" needs a photo set: add `photos`/);
  });
});

describe("gig-hero — hasGallery", () => {
  it("is false when the hero is the set's only photo", () => {
    expect(hasGallery("One-Photo", "IMG_1", setsDir)).to.equal(false);
  });

  it("is true without a hero", () => {
    expect(hasGallery("One-Photo", undefined, setsDir)).to.equal(true);
  });

  it("is true with a hero and several photos", () => {
    expect(hasGallery("A-Gig", "IMG_1", setsDir)).to.equal(true);
  });
});
