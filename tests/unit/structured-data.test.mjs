import { expect } from "chai";
import { structuredData, wordCount, jsonLd } from "../../lib/structured-data.mjs";

const SITE = { name: "Example.com", url: "https://example.com" };
const PERSON_ID = "https://example.com/#person";
const build = (page) => structuredData({ title: "T", description: "D", ...page }, SITE);
const node = (page, type) => build(page)["@graph"].find((n) => n["@type"] === type);

describe("structured-data — which pages get what", () => {
  it("gives the home page a WebSite", () => {
    const site = node({ url: "/" }, "WebSite");
    expect(site).to.include({ name: "Example.com", url: "https://example.com/", inLanguage: "en-NZ" });
    expect(site.publisher["@id"]).to.equal(PERSON_ID);
  });

  it("gives untagged pages, and pages with other tags, nothing", () => {
    expect(build({ url: "/about/" })).to.equal(null);
    expect(build({ url: "/x/", tags: ["diving"] })).to.equal(null);
  });

  it("puts each page under its section in the breadcrumb", () => {
    const crumbs = node({ url: "/posts/X/", tags: ["post"], date: "2026-01-01", markdown: "" }, "BreadcrumbList");
    expect(crumbs.itemListElement.map((i) => [i.position, i.name, i.item])).to.deep.equal([
      [1, "Home", "https://example.com/"],
      [2, "Posts", "https://example.com/posts/"],
      [3, "T", "https://example.com/posts/X/"]
    ]);
  });
});

describe("structured-data — posts", () => {
  const post = { url: "/posts/X/", tags: ["post", "diving"], date: new Date("2026-01-01"), imageUrl: "https://example.com/i.jpg", markdown: "One two three." };

  it("describes the post, its author and its length", () => {
    const n = node(post, "BlogPosting");
    expect(n).to.include({
      headline: "T", description: "D", datePublished: "2026-01-01T00:00:00+13:00", dateModified: "2026-01-01T00:00:00+13:00",
      image: "https://example.com/i.jpg", mainEntityOfPage: "https://example.com/posts/X/", wordCount: 3
    });
    expect(n.author["@id"]).to.equal(PERSON_ID);
  });

  it("uses dateModified when there is one", () => {
    expect(node({ ...post, dateModified: "2026-02-02" }, "BlogPosting").dateModified).to.equal("2026-02-02T00:00:00+13:00");
  });
});

describe("structured-data — gigs", () => {
  const gig = {
    url: "/posts/gigs/X/", tags: ["gig"], date: "2026-09-11", summary: "Loud, <em>very</em> loud",
    headlineArtist: "A", supportArtists: ["B, C"], venue: "Hall", city: "Wellington", country: "New Zealand"
  };

  it("reviews the event, naming every act and the venue", () => {
    const n = node(gig, "Review");
    expect(n).to.include({ reviewBody: "Loud, very loud", datePublished: "2026-09-11T00:00:00+12:00", dateModified: "2026-09-11T00:00:00+12:00" });
    expect(n.itemReviewed).to.include({ "@type": "MusicEvent", startDate: "2026-09-11" });
    expect(n.itemReviewed.performer.map((p) => p.name)).to.deep.equal(["A", "B", "C"]);
    expect(n.itemReviewed.location).to.deep.equal({
      "@type": "MusicVenue", name: "Hall",
      address: { "@type": "PostalAddress", addressLocality: "Wellington", addressCountry: "New Zealand" }
    });
  });

  it("lists every venue of a multi-venue gig, and a later edit", () => {
    const n = node({ ...gig, venue: "Hall, Moon", dateModified: "2026-10-01" }, "Review");
    expect(n.itemReviewed.location.map((v) => v.name)).to.deep.equal(["Hall", "Moon"]);
    expect(n.dateModified).to.equal("2026-10-01T00:00:00+13:00");
  });
});

describe("structured-data — gig event description and image", () => {
  const gig = {
    url: "/posts/gigs/X/", tags: ["gig"], date: new Date("2026-09-11"), summary: "Loud",
    headlineArtist: "A", venue: "Hall", city: "Wellington", country: "New Zealand"
  };
  const event = (extra) => node({ ...gig, ...extra }, "Review").itemReviewed;

  it("describes the event from its front matter", () => {
    expect(event().description).to.equal("A at Hall, Wellington, 11 September 2026");
    expect(event({ supportArtists: ["B"] }).description).to.equal("A with B at Hall, Wellington, 11 September 2026");
  });

  it("names up to four support acts, and counts the rest of a longer bill", () => {
    expect(event({ supportArtists: ["B", "C", "D", "E"] }).description).to.contain("A with B, C, D and E at");
    expect(event({ supportArtists: ["B", "C", "D", "E", "F"] }).description).to.contain("A with B, C, D and 2 others at");
  });

  it("lists joint headliners and several venues", () => {
    expect(event({ headlineArtist: "A, B, C", venue: "Hall, Moon" }).description)
      .to.equal("A, B and C at Hall and Moon, Wellington, 11 September 2026");
  });

  it("has the gig's own photo, but never the fallback portrait", () => {
    const imageUrl = "https://example.com/i.jpg";
    expect(event({ imageUrl, hasOwnImage: true }).image).to.equal(imageUrl);
    expect(event({ imageUrl, hasOwnImage: false })).to.not.have.property("image");
  });
});

describe("structured-data — apps", () => {
  it("describes a free browser app, and a dataset only when flagged", () => {
    const app = { url: "/x/", tags: ["app"] };
    expect(node(app, "WebApplication").offers.price).to.equal(0);
    expect(node(app, "Dataset")).to.equal(undefined);
    expect(node({ ...app, dataset: true }, "Dataset").creator["@id"]).to.equal(PERSON_ID);
  });
});

describe("structured-data — text", () => {
  it("counts prose words, not markup or shortcodes", () => {
    expect(wordCount('## A heading\n\nTwo words - {% image "set/IMG_1", "alt" %} <b>bold</b>')).to.equal(5);
  });

  it("cannot be closed early by a </script> in the text", () => {
    const text = jsonLd({ a: "</script>" });
    expect(text).to.not.contain("<");
    expect(JSON.parse(text)).to.deep.equal({ a: "</script>" });
  });
});
