/*
  schema.org JSON-LD (#253), built from the front matter every page already
  has and emitted by partials/head.njk. Nothing is hand-written per page.

  The author is the Person described in full on the About page. Every other
  page points at that node by @id, repeating only the name, which Google
  requires wherever an author appears.
*/

import { fullDate, nzDateTime } from "./filters.mjs";
import { plainText } from "./head-meta.mjs";
import { performersOf, splitNames } from "./hubs.mjs";
import { extractSpellcheckText } from "./spellcheck-targets.mjs";

const LANGUAGE = "en-NZ";

/** The section each kind of page sits under, for its breadcrumb. */
const SECTIONS = {
  post: { name: "Posts", path: "/posts/" },
  gig: { name: "Gigs", path: "/gigs/" },
  app: { name: "Apps", path: "/apps/" }
};

/** A gig's startDate stays date only: show times aren't recorded, so midnight would be wrong. */
const isoDay = (date) => new Date(date).toISOString().slice(0, 10);

/** Words in a post's markdown, without front matter, shortcodes, HTML or URLs. */
export function wordCount(markdown) {
  return extractSpellcheckText(markdown).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function breadcrumb(kind, page, site) {
  const { name, path } = SECTIONS[kind];
  const trail = [["Home", `${site.url}/`], [name, `${site.url}${path}`], [page.title, page.pageUrl]];
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([label, item], i) => ({ "@type": "ListItem", position: i + 1, name: label, item }))
  };
}

function website(page, site, person) {
  return {
    "@type": "WebSite",
    "@id": `${site.url}/#website`,
    name: site.name,
    url: `${site.url}/`,
    inLanguage: LANGUAGE,
    author: person,
    publisher: person
  };
}

function blogPosting(page, site, person) {
  return {
    "@type": "BlogPosting",
    headline: page.title,
    description: page.description,
    datePublished: nzDateTime(new Date(page.date)),
    dateModified: nzDateTime(new Date(page.dateModified ?? page.date)),
    author: person,
    publisher: person,
    image: page.imageUrl,
    mainEntityOfPage: page.pageUrl,
    wordCount: wordCount(page.markdown),
    inLanguage: LANGUAGE
  };
}

/** "A", "A and B", "A, B and C". */
const listNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/** Beyond this many support acts, a description names the first few and counts the rest. */
const MAX_NAMED_SUPPORT = 4;

/** "W.A.S.P. with KK's Priest at The Wiltern, Los Angeles, 11 September 2026" */
function eventDescription(page) {
  const support = splitNames(page.supportArtists);
  const named = support.length > MAX_NAMED_SUPPORT
    ? [...support.slice(0, MAX_NAMED_SUPPORT - 1), `${support.length - MAX_NAMED_SUPPORT + 1} others`]
    : support;
  const acts = [listNames(splitNames(page.headlineArtist)), ...(named.length ? [listNames(named)] : [])].join(" with ");
  return `${acts} at ${listNames(splitNames(page.venue))}, ${page.city}, ${fullDate(new Date(page.date))}`;
}

/** A gig's front matter `date` is the night of the show, and the date displayed. */
function gigReview(page, site, person) {
  const venues = splitNames(page.venue).map((name) => ({
    "@type": "MusicVenue",
    name,
    address: { "@type": "PostalAddress", addressLocality: page.city, addressCountry: page.country }
  }));
  return {
    "@type": "Review",
    name: page.title,
    url: page.pageUrl,
    itemReviewed: {
      "@type": "MusicEvent",
      name: page.title,
      description: eventDescription(page),
      // The fallback portrait isn't a picture of the event, so it is left out.
      ...(page.hasOwnImage && { image: page.imageUrl }),
      startDate: isoDay(page.date),
      performer: performersOf(page).map((name) => ({ "@type": "MusicGroup", name })),
      location: venues.length === 1 ? venues[0] : venues
    },
    author: person,
    datePublished: nzDateTime(new Date(page.date)),
    dateModified: nzDateTime(new Date(page.dateModified ?? page.date)),
    reviewBody: plainText(page.summary),
    inLanguage: LANGUAGE
  };
}

function webApplication(page, site, person) {
  return {
    "@type": "WebApplication",
    name: page.title,
    description: page.description,
    url: page.pageUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any (browser)",
    offers: { "@type": "Offer", price: 0, priceCurrency: "NZD" },
    author: person
  };
}

/** For an app whose page publishes its data as a table: `dataset: true`. */
function dataset(page, site, person) {
  return {
    "@type": "Dataset",
    name: page.title,
    description: page.description,
    url: page.pageUrl,
    creator: person,
    inLanguage: LANGUAGE
  };
}

/**
 * A page's JSON-LD as an object, or null for a page with none (index pages,
 * hubs, 404). `page` is its front matter plus `url`, `description`,
 * `imageUrl`, `hasOwnImage` (false for the fallback portrait) and `markdown`.
 */
export function structuredData(page, site) {
  const person = { "@type": "Person", "@id": `${site.url}/#person`, name: "Adrian Parker", url: `${site.url}/about/` };
  const full = { ...page, pageUrl: `${site.url}${page.url}` };
  const nodes = (...builders) => builders.map((build) => build(full, site, person));
  const graph = (list) => ({ "@context": "https://schema.org", "@graph": list });

  if (page.url === "/") return graph(nodes(website));
  const kind = Object.keys(SECTIONS).find((tag) => page.tags?.includes(tag));
  if (!kind) return null;

  const builders = { post: [blogPosting], gig: [gigReview], app: page.dataset ? [webApplication, dataset] : [webApplication] };
  return graph([breadcrumb(kind, full, site), ...nodes(...builders[kind])]);
}

/** JSON safe inside a <script>: "<" is escaped, so no text can close the tag. */
export function jsonLd(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
