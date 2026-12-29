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
