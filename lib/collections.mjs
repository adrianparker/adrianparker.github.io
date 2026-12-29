/**
 * Posts and gigs merged into one newest-first list, for the home page and
 * the RSS feed. Gigs are a separate tag, so neither collection alone is
 * the full chronological record.
 */
export function homePagePosts(collectionApi) {
  const posts = collectionApi.getFilteredByTag("post");
  const gigs = collectionApi.getFilteredByTag("gig");
  return posts.concat(gigs).sort((a, b) => b.date - a.date);
}

/** Which entries a page of a paginated list holds, as "1 to 20 of 39". */
export function pageRange({ pages, pageNumber, size }) {
  const from = pageNumber * size + 1;
  const to = from + pages[pageNumber].length - 1;
  const total = (pages.length - 1) * size + pages.at(-1).length;
  return `${from} to ${to} of ${total}`;
}
