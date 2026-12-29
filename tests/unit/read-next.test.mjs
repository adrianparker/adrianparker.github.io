import { expect } from "chai";
import { gigName, moreGigs, morePosts, GROUP_LIMIT, MORE_GIGS_LIMIT, MORE_POSTS_LIMIT } from "../../lib/read-next.mjs";
import { buildHubs } from "../../lib/hubs.mjs";

// Fixed data, copied from content/posts front matter: the live lists change
// as entries are added.
const gig = (slug, date, title, headlineArtist, venue, city, supportArtists) => ({
  url: `/posts/gigs/${slug}/`,
  date: new Date(date),
  data: { title, headlineArtist, supportArtists, venue, city }
});
const at = (name, date, venue, city, support) =>
  gig(`${date}-${name}`, date, `${name} @ ${venue}, ${city}`, name, venue, city, support);

const NIGHT_BEFORE = "The Night Before (Great Sounds Great) 2026";

const liveEarth = gig("live-earth", "2007-07-07", "Live Earth @ Wembley Stadium, London", "Madonna", "Wembley Stadium", "London", ["Genesis", "Metallica", "Foo Fighters"]);
const metallica = at("Metallica", "2007-07-08", "Wembley Stadium", "London", ["Machine Head", "Mastodon", "H.I.M."]);
const datsunsUnderworld = at("The Datsuns", "2009-02-18", "Underworld", "London");
const shihad = at("Shihad", "2025-03-16", "Meow Nui", "Wellington", ["Shepherd's Reign, The Boondocks"]);
const commodores = at("Commodores", "2025-10-21", "St James Theatre", "Wellington");
const beastwars = at("Beastwars", "2025-11-22", "Meow Nui", "Wellington", ["Soft Bait", "Pull Down The Sun"]);
const pixies = at("Pixies", "2025-11-26", "St James Theatre", "Wellington", ["Elliot & Vincent"]);
const transvision = at("Transvision Vamp", "2026-02-27", "Meow Nui", "Wellington", ["Dropper"]);
const datsunsSanFran = at("The Datsuns", "2026-03-20", "San Fran", "Wellington", ["Warm Leather"]);
const fatFreddys = at("Fat Freddy's Drop", "2026-05-01", "Michael Fowler Centre", "Wellington");
const teenJesus = at("Teen Jesus & the Jean Teasers", "2026-05-23", "San Fran", "Wellington", ["Ivy"]);
const nightBefore = gig("night-before", "2026-09-04", NIGHT_BEFORE, "Elly Mae, Dale Kerrigan", "Newtown Community Centre & Moon", "Wellington");
const wasp = at("W.A.S.P.", "2026-09-11", "The Wiltern", "Los Angeles", ["KK's Priest"]);
const mudhoney = at("Mudhoney", "2026-10-29", "Meow Nui", "Wellington", ["Delaney Davidson"]);

const GIGS = [
  liveEarth, metallica, datsunsUnderworld, shihad, commodores, beastwars, pixies,
  transvision, datsunsSanFran, fatFreddys, teenJesus, nightBefore, wasp, mudhoney
];

/** The groups for `page`, with real hubs built from `gigs`. */
const groupsFor = (page, gigs = GIGS) =>
  moreGigs(gigs, page.url, buildHubs(gigs, [], "performer"), buildHubs(gigs, [], "venue"));
const summary = (groups) => groups.map((g) => [g.heading, g.items.map((i) => i.label)]);

describe("read-next — gigName", () => {
  it("is the title up to the venue", () => {
    expect(gigName("Mudhoney @ Meow Nui, Wellington")).to.equal("Mudhoney");
    expect(gigName("BBC Proms 36 @ Royal Albert Hall, London")).to.equal("BBC Proms 36");
  });

  it("is the whole title when there is no venue in it", () => {
    expect(gigName(NIGHT_BEFORE)).to.equal(NIGHT_BEFORE);
  });
});

describe("read-next — moreGigs", () => {
  it("has the limits the design gives", () => {
    expect([GROUP_LIMIT, MORE_GIGS_LIMIT, MORE_POSTS_LIMIT]).to.deep.equal([3, 3, 4]);
  });

  it("lists the venue then the nearest gigs for Mudhoney", () => {
    expect(summary(groupsFor(mudhoney))).to.deep.equal([
      ["More from Meow Nui", ["Transvision Vamp", "Beastwars", "Shihad"]],
      ["More gigs", ["W.A.S.P.", NIGHT_BEFORE, "Teen Jesus & the Jean Teasers"]]
    ]);
  });

  it("lists the act, the venue, then the nearest gigs for The Datsuns in 2026", () => {
    expect(summary(groupsFor(datsunsSanFran))).to.deep.equal([
      ["More from The Datsuns", ["Underworld, London"]],
      ["More from San Fran", ["Teen Jesus & the Jean Teasers"]],
      ["More gigs", ["Fat Freddy's Drop", "Transvision Vamp", "Pixies"]]
    ]);
  });

  it("gives each item its URL and date", () => {
    const [group] = groupsFor(datsunsSanFran);
    expect(group.items).to.deep.equal([
      { url: datsunsUnderworld.url, date: datsunsUnderworld.date, label: "Underworld, London" }
    ]);
  });

  it("names another gig first under an act, and leaves out the venue group it empties", () => {
    const groups = summary(groupsFor(metallica));
    expect(groups.map(([heading]) => heading)).to.deep.equal(["More from Metallica", "More gigs"]);
    expect(groups[0][1]).to.deep.equal(["Live Earth, Wembley Stadium, London"]);
    expect(groupsFor(metallica).flatMap((g) => g.items).filter((i) => i.url === liveEarth.url)).to.have.lengthOf(1);
  });

  it("gives each act on a bill its own group, headliner first", () => {
    const page = at("Head", "2026-06-01", "Here", "Town", ["Opener"]);
    const gigs = [
      at("Opener", "2020-01-01", "Elsewhere", "City"),
      at("Head", "2019-01-01", "Far", "Away"),
      page
    ];
    expect(summary(groupsFor(page, gigs))).to.deep.equal([
      ["More from Head", ["Far, Away"]],
      ["More from Opener", ["Elsewhere, City"]]
    ]);
  });

  it("keeps three in an act or venue group, newest first", () => {
    const act = [1, 2, 3, 4, 5].map((y) => at("Band", `201${y}-01-01`, `Room ${y}`, "Town"));
    const venue = [1, 2, 3, 4].map((y) => at(`Guest ${y}`, `200${y}-01-01`, "Hall", "Town"));
    const page = at("Band", "2026-01-01", "Hall", "Town");
    const groups = groupsFor(page, [...act, ...venue, page]);
    expect(summary(groups).slice(0, 2)).to.deep.equal([
      ["More from Band", ["Room 5, Town", "Room 4, Town", "Room 3, Town"]],
      ["More from Hall", ["Guest 4", "Guest 3", "Guest 2"]]
    ]);
  });

  it("never lists a gig twice, or the page itself", () => {
    for (const page of GIGS) {
      const urls = groupsFor(page).flatMap((g) => g.items.map((i) => i.url));
      expect(urls, page.url).to.not.include(page.url);
      expect(new Set(urls).size, page.url).to.equal(urls.length);
    }
  });

  it("has no groups when there is nothing else to read", () => {
    expect(groupsFor(mudhoney, [mudhoney])).to.deep.equal([]);
  });

  it("gives a tie in distance to the newer gig", () => {
    const page = at("Page", "2026-01-10", "A", "Town");
    const gigs = [
      page,
      at("Near", "2026-01-11", "B", "Town"),
      at("Nearer", "2026-01-09", "C", "Town"),
      at("Older tie", "2026-01-05", "D", "Town"),
      at("Newer tie", "2026-01-15", "E", "Town")
    ];
    expect(summary(groupsFor(page, gigs))).to.deep.equal([["More gigs", ["Newer tie", "Near", "Nearer"]]]);
  });

  it("does not reorder the hubs' reviews or the gigs it is given", () => {
    const gigs = [...GIGS].reverse();
    const artistHubs = buildHubs(gigs, [], "performer");
    const venueHubs = buildHubs(gigs, [], "venue");
    const reviews = () => [...artistHubs, ...venueHubs].map((hub) => hub.reviews.map((r) => r.url));
    const before = reviews();
    for (const page of GIGS) moreGigs(gigs, page.url, artistHubs, venueHubs);
    expect(reviews()).to.deep.equal(before);
    expect(gigs).to.deep.equal([...GIGS].reverse());
  });
});

describe("read-next — morePosts", () => {
  const post = (slug, date, title) => ({ url: `/posts/${slug}/`, date: new Date(date), data: { title } });
  const wineCork = post("Wine-Cork-Notice-Board-How-To", "2023-10-28", "How to make a Wine Cork Notice Board");
  const POSTS = [
    post("Brighton-Weekend", "2007-07-22", "Brighton Weekend"),
    post("I-Was-On-TV", "2008-10-23", "I was on TV"),
    post("World-Cup-2010-Accommodation-Scam", "2009-12-05", "World Cup 2010 accommodation identity theft scam"),
    post("Generosity-Customer-Experience-Superpower", "2023-05-01", "Generosity is a Customer Experience Superpower"),
    post("Cognitive-Reframing", "2023-05-24", "Cognitive Reframing"),
    post("Already-Not-Dating-Her", "2023-07-12", "You're Already Not Dating Her"),
    wineCork,
    post("Favourite-Part-Of-Last-Vacation", "2024-02-17", "My Favourite Part of My Last Vacation"),
    post("Tangalooma-Wrecks", "2025-09-08", "Tangalooma Wrecks"),
    post("Beqa-Lagoon-Shark-Dive-1", "2025-09-20", "Beqa Lagoon Shark Dive"),
    post("Last-Ever-Last-Ever", "2026-01-11", "Last Ever Last Ever"),
    post("Can-I-Touch-Your-Feet", "2026-07-19", "Can I Touch Your Feet?"),
    post("When-Grandfather-Met-The-Queen", "2026-10-25", "When Grandfather Met the Queen")
  ];

  it("lists the four nearest posts, newest first", () => {
    expect(summary(morePosts(POSTS, wineCork.url))).to.deep.equal([["More posts", [
      "My Favourite Part of My Last Vacation",
      "You're Already Not Dating Her",
      "Cognitive Reframing",
      "Generosity is a Customer Experience Superpower"
    ]]]);
  });

  it("has no groups for the only post", () => {
    expect(morePosts([wineCork], wineCork.url)).to.deep.equal([]);
  });

  it("does not reorder the posts it is given", () => {
    const posts = [...POSTS];
    morePosts(posts, wineCork.url);
    expect(posts).to.deep.equal(POSTS);
  });
});
