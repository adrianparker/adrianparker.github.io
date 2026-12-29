import { expect } from "chai";
import { homePagePosts } from "../../lib/collections.mjs";

/** Minimal stand-in for Eleventy's collection API. */
function fakeCollectionApi(byTag) {
  return {
    getFilteredByTag(tag) {
      return byTag[tag] ?? [];
    }
  };
}

const item = (title, dateString) => ({
  data: { title },
  date: new Date(dateString)
});

describe("collections — homePagePosts", () => {
  it("merges posts and gigs into one newest-first list", () => {
    const api = fakeCollectionApi({
      post: [item("old post", "2020-01-01"), item("new post", "2023-01-01")],
      gig: [item("mid gig", "2021-06-01")]
    });
    expect(homePagePosts(api).map((i) => i.data.title))
      .to.deep.equal(["new post", "mid gig", "old post"]);
  });

  it("is not capped — it backs the full home page and feed", () => {
    const api = fakeCollectionApi({
      post: Array.from({ length: 20 }, (_, i) => item(`p${i}`, "2020-01-01")),
      gig: Array.from({ length: 20 }, (_, i) => item(`g${i}`, "2021-01-01"))
    });
    expect(homePagePosts(api)).to.have.lengthOf(40);
  });

  it("copes with one side being empty", () => {
    const api = fakeCollectionApi({ post: [item("lonely", "2020-01-01")] });
    expect(homePagePosts(api).map((i) => i.data.title)).to.deep.equal(["lonely"]);
  });

  it("returns an empty array when there is nothing at all", () => {
    expect(homePagePosts(fakeCollectionApi({}))).to.deep.equal([]);
  });
});
