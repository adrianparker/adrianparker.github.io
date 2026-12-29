/*
  What to read next, at the foot of every post and gig: gigs lead to gigs,
  posts to posts. Entries are Eleventy collection items, or anything shaped
  like one: `{ url, date, data }`.
*/

import { hubFor, performersOf } from "./hubs.mjs";

/** The most entries under one act or venue. */
export const GROUP_LIMIT = 3;
export const MORE_GIGS_LIMIT = 3;
export const MORE_POSTS_LIMIT = 4;

/**
 * A gig's display name: its title up to " @ ", or all of it without one.
 * Not headlineArtist, which is wrong for festivals and the Proms.
 */
export function gigName(title) {
  return title.split(" @ ")[0];
}

const newestFirst = (a, b) => b.date - a.date;

/** The `count` entries nearest `page` by date, newest first. A tie goes to the newer. */
function nearest(entries, page, count) {
  const distance = (entry) => Math.abs(entry.date - page.date);
  return [...entries]
    .sort((a, b) => distance(a) - distance(b) || newestFirst(a, b))
    .slice(0, count)
    .sort(newestFirst);
}

const item = (entry, label) => ({ url: entry.url, date: entry.date, label });

/** Under an act: where they played, after the gig's own name if it isn't the act's. */
function placeLabel(gig, act) {
  const name = gigName(gig.data.title);
  const { venue, city } = gig.data;
  return (name.toLowerCase() === act.toLowerCase() ? [venue, city] : [name, venue, city]).join(", ");
}

/**
 * The groups for the gig at `url`: one per act on the bill, headliner first,
 * then the venue, then the gigs nearest by date. A gig is listed once, in the
 * first group it fits, and empty groups are left out. The hubs are
 * buildHubs()'s, which already know every review of an act or venue.
 */
export function moreGigs(gigs, url, artistHubs, venueHubs) {
  const page = gigs.find((gig) => gig.url === url);
  const listed = new Set([url]);
  const unlisted = (entries) => entries.filter((entry) => !listed.has(entry.url));

  const groups = [];
  const add = (heading, entries, labelOf) => {
    if (entries.length === 0) return;
    entries.forEach((entry) => listed.add(entry.url));
    groups.push({ heading, items: entries.map((entry) => item(entry, labelOf(entry))) });
  };
  const addHub = (hub, labelOf) => {
    if (!hub) return;
    add(`More from ${hub.name}`, unlisted(hub.reviews).sort(newestFirst).slice(0, GROUP_LIMIT), labelOf);
  };

  const byName = (gig) => gigName(gig.data.title);
  for (const act of performersOf(page.data)) {
    addHub(hubFor(artistHubs, act), (gig) => placeLabel(gig, act));
  }
  addHub(hubFor(venueHubs, page.data.venue), byName);
  add("More gigs", nearest(unlisted(gigs), page, MORE_GIGS_LIMIT), byName);
  return groups;
}

/** The one group for the post at `url`: the posts nearest by date. */
export function morePosts(posts, url) {
  const page = posts.find((post) => post.url === url);
  const entries = nearest(posts.filter((post) => post.url !== url), page, MORE_POSTS_LIMIT);
  return entries.length === 0
    ? []
    : [{ heading: "More posts", items: entries.map((post) => item(post, post.data.title)) }];
}
