import { expect } from "chai";
import { homePagePosts, pageRange } from "../../lib/collections.mjs";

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

describe("collections — pageRange", () => {
  const pages = [Array(20).fill(0), Array(20).fill(0), Array(5).fill(0)];
  const range = (pageNumber) => pageRange({ pages, pageNumber, size: 20 });

  it("counts from one on the first page", () => {
    expect(range(0)).to.equal("1 to 20 of 45");
  });

  it("stops at the total on a short last page", () => {
    expect(range(2)).to.equal("41 to 45 of 45");
  });

  it("covers everything when there is only one page", () => {
    expect(pageRange({ pages: [Array(13).fill(0)], pageNumber: 0, size: 20 })).to.equal("1 to 13 of 13");
  });
});
