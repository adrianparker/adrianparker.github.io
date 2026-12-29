/**
 * Smoke tests for the Eleventy build.
 *
 * These assert on the rendered DOM rather than on substrings of the built
 * CSS. The previous versions checked that _site/index.css contained the
 * literal text ".video-wrapper" and ".gig-facts", which broke on any
 * CSS rename even when the site was perfectly correct, and passed happily
 * if the class was in the stylesheet but missing from the page.
 */

import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import matter from 'gray-matter';
import { parseSetlistIds } from '../lib/setlist-ids.mjs';

const SITE = path.join(process.cwd(), '_site');

const sitePath = (...parts) => path.join(SITE, ...parts);
const read = (...parts) => fs.readFileSync(sitePath(...parts), 'utf8');
const load = (...parts) => cheerio.load(read(...parts));

const VIDEO_POST = ['posts', 'Last-Ever-Last-Ever', 'index.html'];
const GIG_POST = ['posts', 'gigs', '20090218-Datsuns-Underworld-London', 'index.html'];
// A gig post with visible setlist chips for both the headline and support act.
const GIG_POST_WITH_CHIPS = ['posts', 'gigs', '20260911-WASP-Wiltern-Los-Angeles', 'index.html'];
// A post whose photos have been published to the media bucket (README → Photos).
const PHOTO_POST = ['posts', 'Wine-Cork-Notice-Board-How-To', 'index.html'];
const SITE_DATA = JSON.parse(fs.readFileSync('content/_data/site.json', 'utf8'));
const MEDIA_URL = SITE_DATA.mediaUrl;
const DEFAULT_IMAGE = 'https://www.adrianparker.com/img/adrian-parker.jpg';

const SECTIONS = [['All writing', '/'], ['Posts', '/posts/'], ['Gigs', '/gigs/'], ['Apps', '/apps/'], ['About', '/about/']];

/** Every source file carrying `tag`, read without asking Eleventy. */
function sourceEntries(tag) {
  const gigsDir = path.join('content', 'posts', 'gigs');
  // Gigs sit inside posts/, so their directory data replaces the inherited tags.
  const gigTags = JSON.parse(fs.readFileSync(path.join(gigsDir, 'gigs.11tydata.json'), 'utf8'))['override:tags'];
  return fs.readdirSync('content', { recursive: true })
    .filter((f) => /\.(md|njk)$/.test(f) && !f.startsWith('_'))
    .flatMap((f) => {
      const { data } = matter(fs.readFileSync(path.join('content', f), 'utf8'));
      const dir = path.dirname(path.join('content', f));
      // posts/ adds its own tag to whatever the file says.
      const postsData = dir === path.join('content', 'posts') ? ['post'] : [];
      // override:tags, where set, replaces rather than adds.
      const tags = data['override:tags'] ?? (dir === gigsDir ? gigTags : [data.tags, postsData].flat());
      if (data.eleventyExcludeFromCollections || !tags.includes(tag)) return [];
      return [{ url: `/${f.split(path.sep).join('/').replace(/(index)?\.(md|njk)$/, '').replace(/\/?$/, '/')}`, data }];
    });
}

const sourceCount = (tag) => sourceEntries(tag).length;

describe('Smoke Tests - Build Validation', function () {
  this.timeout(30000);

  it('should produce _site directory with expected structure', function () {
    expect(fs.existsSync(SITE)).to.be.true;
  });

  it('should generate index.html at root', function () {
    expect(fs.existsSync(sitePath('index.html'))).to.be.true;
  });

  it('should generate blog post HTML files', function () {
    expect(fs.existsSync(sitePath(...VIDEO_POST))).to.be.true;
  });

  it('should generate the stylesheet', function () {
    const css = read('index.css');
    expect(css).to.have.length.greaterThan(1000);
    expect(css).to.include(':root');
  });

  it('should render the video shortcode as a video inside its wrapper', function () {
    const $ = load(...VIDEO_POST);
    const wrapper = $('.video-wrapper');

    expect(wrapper, 'video wrapper element').to.have.lengthOf(1);
    expect(wrapper.find('video'), 'video inside the wrapper').to.have.lengthOf(1);
    expect(wrapper.find('video source').attr('src')).to.match(/^https?:\/\/.+\.mp4$/);
    expect(wrapper.find('video').attr('controls')).to.exist;
  });

  it('should style the video wrapper it renders', function () {
    // Ties the two together without hardcoding the class name in two places:
    // whatever class the shortcode emits must be addressed by the stylesheet.
    const $ = load(...VIDEO_POST);
    const wrapperClass = $('video').parent().attr('class');
    expect(wrapperClass, 'video is wrapped in a classed element').to.be.a('string');
    expect(read('index.css')).to.include(`.${wrapperClass}`);
  });

  it('should not contain raw shortcode syntax in HTML output', function () {
    const html = read(...VIDEO_POST);
    expect(html).to.not.include('{% video');
    expect(html).to.not.include('{% image');
  });

  it('should generate feed.xml for RSS', function () {
    expect(fs.existsSync(sitePath('feed.xml'))).to.be.true;
  });

  it('should render post images as figures with captions', function () {
    const $ = load(...VIDEO_POST);
    const figures = $('figure');
    expect(figures.length).to.be.greaterThan(0);

    figures.each((_, el) => {
      const $fig = $(el);
      expect($fig.find('picture source').length, 'one source per format').to.be.greaterThan(0);
      const img = $fig.find('img');
      expect(img.attr('src'), 'jpeg fallback').to.match(/\.jpeg$/);
      expect(img.attr('loading')).to.equal('lazy');
      // alt doubles as the visible caption
      expect($fig.find('figcaption').text()).to.equal(img.attr('alt'));
    });
  });

  it('should serve a migrated post\'s photos from the media host, not the repo', function () {
    const $ = load(...PHOTO_POST);
    const figures = $('figure');
    expect(figures.length).to.equal(3);

    figures.each((_, el) => {
      const $fig = $(el);
      const prefix = `${MEDIA_URL}/photos/Wine-Cork-Notice-Board-How-To/`;
      expect($fig.find('img').attr('src'), 'jpeg fallback').to.match(new RegExp(`^${prefix}IMG_\\d+-800\\.jpeg$`));
      $fig.find('picture source').each((_, source) => {
        for (const candidate of $(source).attr('srcset').split(', ')) {
          expect(candidate.startsWith(prefix), candidate).to.be.true;
        }
      });
      // still the same responsive markup the local route produced
      expect($fig.find('picture source').length).to.equal(2);
      expect($fig.find('img').attr('loading')).to.equal('lazy');
      expect($fig.find('figcaption').text()).to.equal($fig.find('img').attr('alt'));
    });
  });
});

describe('Smoke Tests - Gig Post Type', function () {
  this.timeout(30000);

  it('should generate gigs index page', function () {
    expect(fs.existsSync(sitePath('gigs', 'index.html'))).to.be.true;
  });

  it('should generate gig post HTML', function () {
    expect(fs.existsSync(sitePath(...GIG_POST))).to.be.true;
  });

  const factsOf = ($) => {
    const facts = $('.article dl.gig-facts');
    expect(facts, 'gig facts').to.have.lengthOf(1);
    return Object.fromEntries(facts.children('dt').map((_, dt) =>
      [[$(dt).text().trim(), $(dt).next('dd').text().replace(/\s+/g, ' ').trim()]]).get());
  };

  it('should render the gig facts, with city and country on the venue line', function () {
    const facts = factsOf(load(...GIG_POST));
    // No Location or Date: location is on the Venue line, date above the title.
    expect(Object.keys(facts)).to.deep.equal(['Headline', 'Venue']);
    expect(facts.Headline).to.equal('The Datsuns');
    const { data } = matter.read(path.join('content', 'posts', 'gigs', `${GIG_POST[2]}.md`));
    expect(facts.Venue).to.equal(`Underworld, London, ${data.country}`);
  });

  it('should list support acts in the gig facts', function () {
    const facts = factsOf(load(...GIG_POST_WITH_CHIPS));
    expect(Object.keys(facts)).to.deep.equal(['Headline', 'Support', 'Venue']);
    expect(facts.Support).to.contain("KK's Priest");
    expect(facts.Venue).to.match(/^The Wiltern, Los Angeles, \S/);
  });

  it('should style the gig facts it renders', function () {
    expect(load(...GIG_POST)('dl.gig-facts')).to.have.lengthOf(1);
    expect(read('index.css')).to.include('.gig-facts');
  });

  it('should not render a setlist.fm or Spotify link row on a gig post', function () {
    const $ = load(...GIG_POST_WITH_CHIPS);
    expect($('.gig-facts'), 'gig facts').to.have.lengthOf(1);
    expect($('.gig-facts a.external-link'), 'external-link row').to.have.lengthOf(0);
    expect($('.gig-facts').text()).to.not.contain('setlist.fm');
    expect($('.gig-facts').text()).to.not.contain('Spotify');
  });

  it('should render a setlist chip next to the headline and each support artist that has an id', function () {
    const $ = load(...GIG_POST_WITH_CHIPS);
    const chips = $('.gig-facts .setlist-chip');
    expect(chips, 'setlist chips').to.have.lengthOf(2);

    const byArtist = chips.map((_, el) => $(el).attr('data-artist')).get();
    expect(byArtist).to.include.members(['W.A.S.P.', "KK's Priest"]);

    chips.each((_, el) => {
      const $chip = $(el);
      expect($chip.attr('type'), 'chip is a real button, not a submit').to.equal('button');
      expect($chip.attr('data-setlist-id')).to.be.a('string').and.not.empty;
      expect($chip.attr('data-venue')).to.equal('The Wiltern');
    });
  });

  it('should not render a setlist chip for a performer whose id is marked :empty', function () {
    const $ = load(...GIG_POST);
    expect($('.gig-facts .setlist-chip'), 'suppressed chip').to.have.lengthOf(0);
  });

  // #208: a support act with no setlist of its own used to inherit the
  // headliner's chip, so clicking "Ivy" opened Teen Jesus's setlist.
  it('should not give a support act without a setlist the headliner\'s chip', function () {
    const $ = load('posts', 'gigs', '20260523-Teen-Jesus-and-the-Jean-Teasers-San-Fran-Wellington', 'index.html');
    const chips = $('.gig-facts .setlist-chip');
    expect(chips.map((_, el) => $(el).attr('data-artist')).get()).to.deep.equal(['Teen Jesus & the Jean Teasers']);
  });

  it('should only ever link a setlist chip to its own performer\'s setlist, on every gig post', function () {
    const gigsDir = path.join('content', 'posts', 'gigs');
    const gigs = fs.readdirSync(gigsDir).filter((f) => f.endsWith('.md'));
    let checked = 0;
    for (const file of gigs) {
      const { data } = matter(fs.readFileSync(path.join(gigsDir, file), 'utf8'));
      const ids = parseSetlistIds(data.setlistfm);
      const $ = load('posts', 'gigs', file.replace(/\.md$/, ''), 'index.html');
      $('.gig-facts .setlist-chip').each((_, el) => {
        const artist = $(el).attr('data-artist');
        const entry = ids.get(artist);
        expect(entry, `${file}: chip for ${artist} has no setlistfm entry`).to.exist;
        expect($(el).attr('data-setlist-id'), `${file}: chip for ${artist}`).to.equal(entry.id);
        checked++;
      });
    }
    expect(checked, 'chips checked across all gig posts').to.be.greaterThan(0);
  });

  it('should only render the setlist modal markup on a gig post that has a visible chip', function () {
    const withChips = load(...GIG_POST_WITH_CHIPS);
    expect(withChips('#setlist-modal-overlay'), 'modal on a post with chips').to.have.lengthOf(1);
    expect(withChips('#setlist-modal-img').attr('src'), 'same-origin placeholder: a data: URL is blocked by the CSP').to.equal('/blank.gif');

    const withoutChips = load(...GIG_POST);
    expect(withoutChips('#setlist-modal-overlay'), 'modal on a post with no visible chips').to.have.lengthOf(0);
  });

  it('should render the gig\'s photo set as a slideshow, one slide per manifest entry', function () {
    const $ = load(...GIG_POST);
    const setId = '20090218-Datsuns-Underworld-London';
    const manifest = JSON.parse(fs.readFileSync(`content/_data/photoSets/${setId}.json`, 'utf8'));
    const { data } = matter.read(path.join('content', 'posts', 'gigs', `${GIG_POST[2]}.md`));

    const slideshow = $('.slideshow[data-slideshow]');
    expect(slideshow, 'slideshow root').to.have.lengthOf(1);

    const slides = slideshow.find('figure.slideshow-slide');
    expect(slides.length).to.equal(manifest.photos.length);

    slides.each((i, el) => {
      const img = $(el).find('img');
      const prefix = `${MEDIA_URL}/photos/${setId}/${manifest.photos[i].name}-`;
      expect(img.attr('src'), `slide ${i + 1} src`).to.equal(`${prefix}800.jpeg`);
      expect(img.attr('loading'), `slide ${i + 1} loading`).to.equal(i === 0 && !data.hero ? 'eager' : 'lazy');
      expect($(el).find('picture source').length, 'one source per format').to.equal(2);
    });

    expect(slideshow.find('.slideshow-status').text()).to.equal(`${manifest.photos.length} photos - The Datsuns @ Underworld, London`);
    expect(slideshow.find('.slideshow-status .visually-hidden').text()).to.equal(' - The Datsuns @ Underworld, London');
    expect(slideshow.find('.slideshow-count').text()).to.equal(`${manifest.photos.length} photos`);
    expect(slideshow.find('.slideshow-prev, .slideshow-next')).to.have.lengthOf(2);
    expect($('script[src="/slideshow.js"]'), 'enhancement script').to.have.lengthOf(1);
    expect(fs.existsSync(sitePath('slideshow.js')), 'slideshow.js is served').to.be.true;
  });

  // Every gig post, leaving out the redirect stubs of renamed ones.
  const gigPosts = () => fs.readdirSync(path.join('content', 'posts', 'gigs'))
    .filter((f) => f.endsWith('.md'))
    .map((file) => ({ file, data: matter.read(path.join('content', 'posts', 'gigs', file)).data }))
    .filter(({ data }) => !data.redirectTo)
    .map(({ file, data }) => ({ file, data, $: load('posts', 'gigs', file.replace(/\.md$/, ''), 'index.html') }));
  const photosOf = (setId) => JSON.parse(fs.readFileSync(`content/_data/photoSets/${setId}.json`, 'utf8')).photos;

  it('should show the hero photo above the summary on a gig that names one, and on no other', function () {
    let heroes = 0;
    for (const { file, data, $ } of gigPosts()) {
      const figure = $('figure.gig-hero');
      if (!data.hero) {
        expect(figure, file).to.have.lengthOf(0);
        continue;
      }
      heroes++;
      expect(figure, file).to.have.lengthOf(1);
      expect(figure.prev().is('header.article-header'), `${file}: after the header`).to.be.true;
      expect(figure.next().is('.article-intro'), `${file}: before the summary`).to.be.true;

      const photo = photosOf(data.photos).find((p) => p.name === data.hero);
      const src = `${MEDIA_URL}/photos/${data.photos}/${data.hero}-800.jpeg`;
      const img = figure.find('img');
      expect(img.attr('src'), file).to.equal(src);
      expect(img.attr('loading'), file).to.equal('eager');
      expect(img.attr('alt'), file).to.equal(photo.caption || data.title);
      expect(figure.find('figcaption').text(), file).to.equal(photo.caption || '');
      // Front matter `image` would take precedence over the hero.
      if (!data.image) expect($('meta[property="og:image"]').attr('content'), file).to.equal(src);
    }
    expect(heroes, 'gigs with a hero').to.be.greaterThan(0);
  });

  it('should give a gig a gallery for its photos, unless the hero is the only one', function () {
    for (const { file, data, $ } of gigPosts()) {
      const expected = Boolean(data.photos) && !(data.hero && photosOf(data.photos).length === 1);
      expect($('.gig-photos .slideshow'), file).to.have.lengthOf(expected ? 1 : 0);
      if (!expected) continue;
      const first = $('.gig-photos figure.slideshow-slide img').first();
      expect(first.attr('loading'), `${file}: first slide`).to.equal(data.hero ? 'lazy' : 'eager');
    }
  });

  it('should render the Tangalooma Wrecks dive video from the media host', function () {
    const $ = load('posts', 'Tangalooma-Wrecks', 'index.html');
    const source = $('.video-wrapper video source');
    expect(source, 'video source').to.have.lengthOf(1);
    expect(source.attr('src')).to.match(new RegExp(`^${MEDIA_URL}/.+\\.mp4$`));
    expect($('.video-label').text()).to.contain('Tangalooma');
  });

  it('should list the gig post on the gigs index, linked to its own URL', function () {
    const href = '/posts/gigs/20090218-Datsuns-Underworld-London/';
    const entry = listPages('/gigs/')
      .flatMap(({ $ }) => $('.entries .entry').map((_, e) => $(e)).get())
      .filter((e) => e.find(`.entry-title a[href="${href}"]`).length);
    expect(entry, 'entry for the gig').to.have.lengthOf(1);
    expect(entry[0].find('.entry-title').text()).to.equal('The Datsuns');
    expect(entry[0].find('.entry-place').text()).to.equal('Underworld, London');
  });

  it('should interleave gigs with posts on the home page', function () {
    // No specific entry: naming one would pin the test to publishing order.
    const $ = load('index.html');
    const hrefs = $('.entries .entry-title a').map((_, a) => $(a).attr('href')).get();

    expect(hrefs.some((h) => h.startsWith('/posts/gigs/')), 'a gig on the home page').to.be.true;
    expect(
      hrefs.some((h) => h.startsWith('/posts/') && !h.startsWith('/posts/gigs/')),
      'a post on the home page'
    ).to.be.true;
  });

  it('should link the gigs index from the sidebar, with the number of gigs', function () {
    const link = load('index.html')('.sidebar-sections a[href="/gigs/"]');
    expect(link, 'Gigs section link').to.have.lengthOf(1);
    expect(link.find('.sidebar-count').text()).to.equal(String(sourceCount('gig')));
  });

  it('should include gig post in RSS feed', function () {
    const feed = read('feed.xml');
    const $ = cheerio.load(feed, { xmlMode: true });
    // The feed is capped at the 20 newest entries, so assert on any gig
    // rather than one specific, ageing-out gig.
    const links = $('entry > link').map((_, l) => $(l).attr('href')).get();
    expect(links.some((href) => href.includes('/posts/gigs/')), 'a gig entry').to.equal(true);
  });

  it('should produce a well-formed feed with entries', function () {
    const $ = cheerio.load(read('feed.xml'), { xmlMode: true });
    expect($('feed').length, 'atom feed root').to.equal(1);
    expect($('entry').length, 'feed entries').to.be.greaterThan(5);
    $('entry').each((_, e) => {
      expect($(e).find('id').text()).to.match(/^https:\/\//);
    });
  });
});

describe('Smoke Tests - Structure and accessibility', function () {
  this.timeout(30000);

  const PAGES = [
    ['index.html'],
    ['posts', 'index.html'],
    ['gigs', 'index.html'],
    ['apps', 'index.html'],
    ['404.html'],
    ['posts', 'Last-Ever-Last-Ever', 'index.html'],
    ['posts', 'gigs', '20090218-Datsuns-Underworld-London', 'index.html'],
    ['Site-Stats', 'index.html']
  ];

  it('should provide landmarks on every page', function () {
    PAGES.forEach((p) => {
      const $ = load(...p);
      const where = p.join('/');
      expect($('main').length, `${where}: exactly one <main>`).to.equal(1);
      expect($('nav').length, `${where}: at least one <nav>`).to.be.greaterThan(0);
      expect($('footer').length, `${where}: a <footer>`).to.equal(1);
    });
  });

  it('should provide a skip link targeting main', function () {
    PAGES.forEach((p) => {
      const $ = load(...p);
      const skip = $('.skip-link');
      expect(skip.length, `${p.join('/')}: skip link`).to.equal(1);
      const target = skip.attr('href').replace('#', '');
      expect($(`#${target}`).length, `${p.join('/')}: skip target exists`).to.equal(1);
    });
  });

  it('should have exactly one h1 per page and never skip a heading level', function () {
    PAGES.forEach((p) => {
      const $ = load(...p);
      const where = p.join('/');

      expect($('h1').length, `${where}: exactly one <h1>`).to.equal(1);

      const levels = $('h1,h2,h3,h4,h5,h6')
        .map((_, h) => Number(h.tagName.slice(1)))
        .get();

      expect(levels[0], `${where}: first heading is the h1`).to.equal(1);
      levels.slice(1).forEach((lvl, i) => {
        expect(lvl - levels[i], `${where}: no level skipped at heading ${i + 2}`).to.be.at.most(1);
      });
    });
  });

  it('should label every nav landmark', function () {
    // Multiple navs on a page are ambiguous to a screen reader without names.
    PAGES.forEach((p) => {
      const $ = load(...p);
      $('nav').each((_, n) => {
        expect($(n).attr('aria-label'), `${p.join('/')}: nav has an accessible name`).to.be.a('string');
      });
    });
  });

  it('should allow pinch zoom', function () {
    // maximum-scale=1 blocks it, a WCAG 1.4.4 failure.
    const viewport = load('index.html')('meta[name="viewport"]').attr('content');
    expect(viewport).to.not.contain('maximum-scale');
    expect(viewport).to.contain('width=device-width');
  });

  it('should make the feed discoverable from the document head', function () {
    const link = load('index.html')('link[rel="alternate"][type="application/atom+xml"]');
    expect(link.length, 'feed autodiscovery link').to.equal(1);
    expect(link.attr('href')).to.contain('/feed.xml');
  });

  it('should expose the externals in both the sidebar and the footer', function () {
    const $ = load('index.html');
    const hrefs = (selector) => $(selector).map((_, a) => $(a).attr('href')).get();

    // Sidebar copy — desktop. Footer copy — phones, where the sidebar's is hidden.
    // Both render from site.externals, so the two must match.
    const sidebar = hrefs('.sidebar-links a');
    const expected = [...SITE_DATA.externals.map((e) => e.url), '/email-updates/'];
    expect(sidebar, 'sidebar').to.deep.equal(expected);
    expect(hrefs('.site-footer-list a'), 'footer').to.deep.equal(expected);
    expect(expected).to.include.members(['https://github.com/adrianparker', '/feed.xml']);

    // Accounts no longer used (#292): gone from here and the Person data.
    const abandoned = /flickr\.com|youtube\.com|twitter\.com|\/\/x\.com/;
    expect(sidebar.filter((h) => abandoned.test(h))).to.deep.equal([]);
    expect(read('about', 'index.html')).to.not.match(abandoned);
  });

  it('should give app pages a way back into the site', function () {
    const $ = load('exif-viewer', 'index.html');

    // Desktop: the site sidebar. Mobile: the app bar and its sheet.
    [['sidebar', '.sidebar a'], ['mobile app nav', '.app-nav-bar a, .app-nav a']].forEach(([label, sel]) => {
      const navLinks = $(sel).map((_, a) => $(a).attr('href')).get();
      expect(navLinks, `${label}: link home`).to.include('/');
      expect(navLinks, `${label}: link to apps index`).to.include('/apps/');
    });
    expect($('main').length, 'exactly one main').to.equal(1);
    expect($('footer').length, 'footer present').to.equal(1);
  });

  it('should give app pages the full site sidebar', function () {
    const $ = load('Gig-History', 'index.html');
    const sidebar = $('.sidebar');

    expect(sidebar, 'sidebar').to.have.lengthOf(1);
    const current = sidebar.find('.sidebar-section[aria-current]');
    expect(current.map((_, a) => [[$(a).attr('title'), $(a).attr('aria-current')]]).get())
      .to.deep.equal([['Apps', 'true']]);
    expect(sidebar.find('#sidebar-collapse[aria-controls="sidebar"]'), 'collapse button').to.have.lengthOf(1);
    expect($('.app-nav-bar'), 'mobile app bar').to.have.lengthOf(1);
  });

  it('should offer the five sections, in order, in the sidebar and the app nav', function () {
    const $ = load('Gig-History', 'index.html');
    const links = (selector, text) => $(selector).map((_, a) => [[$(a).find(text).text(), $(a).attr('href')]]).get();
    expect(links('.sidebar-section', '.sidebar-label'), 'sidebar').to.deep.equal(SECTIONS);
    expect(links('.app-nav-link', '.app-nav-text'), 'app nav').to.deep.equal(SECTIONS);
  });

  it('should count each section from its collection', function () {
    const posts = sourceCount('post');
    const gigs = sourceCount('gig');
    const apps = sourceCount('app');
    const $ = load('index.html');
    const links = $('.sidebar-section');

    expect(links.map((_, a) => $(a).find('.sidebar-count').text()).get())
      .to.deep.equal([String(posts + gigs), String(posts), String(gigs), String(apps), '']);
    expect(links.map((_, a) => $(a).attr('aria-label')).get()).to.deep.equal([
      `All writing, ${posts + gigs} entries`,
      `Posts, ${posts} entries`,
      `Gigs, ${gigs} entries`,
      `Apps, ${apps} apps`,
      'About'
    ]);
  });

  it('should render one theme toggle per page with unique ids', function () {
    [['index.html'], ['Gig-History', 'index.html']].forEach((p) => {
      const $ = load(...p);
      expect($('#theme-toggle'), `${p.join('/')}: #theme-toggle`).to.have.lengthOf(1);
      const ids = $('[id]').map((_, el) => $(el).attr('id')).get();
      expect(new Set(ids).size, `${p.join('/')}: unique ids`).to.equal(ids.length);
    });
  });

  it('should mark All writing on the home page, and nothing on pages outside the sections', function () {
    const marked = (...parts) => {
      const $ = load(...parts);
      return $('.sidebar-section[aria-current]').map((_, a) => [[$(a).attr('title'), $(a).attr('aria-current')]]).get();
    };
    expect(marked('index.html')).to.deep.equal([['All writing', 'page']]);
    expect(marked('404.html')).to.deep.equal([]);
    expect(marked('email-updates', 'index.html')).to.deep.equal([]);
  });

  it('should load analytics exactly once per page', function () {
    // It used to be duplicated verbatim in the app layout.
    [['index.html'], ['exif-viewer', 'index.html']].forEach((p) => {
      const $ = load(...p);
      const snippets = $('script').filter((_, s) => /posthog\.init/.test($(s).html() || ''));
      expect(snippets.length, `${p.join('/')}: one analytics snippet`).to.equal(1);
    });
  });
});

/** The pages of a list, found by following its pager links as a reader would. */
function listPages(base) {
  const open = (url) => ({ url, $: load(...url.split('/').filter(Boolean), 'index.html') });
  const first = open(base);
  const hrefs = first.$('nav[aria-label="Pages"] a').map((_, a) => first.$(a).attr('href')).get();
  return [first, ...hrefs.filter((h) => h !== base).map(open)];
}

describe('Smoke Tests - Paginated lists', function () {
  this.timeout(30000);

  const PAGE_SIZE = 20;
  const LISTS = [
    ['/', 'Posts and gigs', ['post', 'gig']],
    ['/posts/', 'Posts', ['post']],
    ['/gigs/', 'Gigs', ['gig']]
  ];

  const day = (date) => new Date(date).toISOString().slice(0, 10);
  const squash = (text) => text.replace(/\s+/g, ' ').trim();
  const expected = (tags) => tags.flatMap((tag) => sourceEntries(tag).map((e) => ({ ...e, isGig: tag === 'gig' })));
  const entriesOf = (pages) => pages.flatMap(({ $ }) => $('.entries .entry').map((_, e) => $(e)).get());
  const hrefOf = (entry) => entry.find('.entry-title a').attr('href');

  for (const [base, heading, tags] of LISTS) {
    describe(base, function () {
      let source;
      let pages;

      before(function () {
        source = expected(tags);
        pages = listPages(base);
      });

      it(`should hold at most ${PAGE_SIZE} entries a page`, function () {
        expect(pages).to.have.lengthOf(Math.ceil(source.length / PAGE_SIZE));
        for (const { url, $ } of pages) {
          expect($('.entries .entry').length, url).to.be.within(1, PAGE_SIZE);
        }
      });

      it('should list every entry exactly once, newest first across the pages', function () {
        const listed = entriesOf(pages);
        expect(listed.map(hrefOf).sort()).to.deep.equal(source.map((e) => e.url).sort());

        const dates = listed.map((e) => e.find('time').attr('datetime'));
        expect(dates).to.deep.equal([...dates].sort().reverse());
      });

      it('should say which entries each page holds, and how many there are', function () {
        let before = 0;
        for (const { url, $ } of pages) {
          const count = $('.entries .entry').length;
          expect($('.pager-range').text(), url).to.equal(`${before + 1} to ${before + count} of ${source.length}`);
          before += count;
        }
        expect(before).to.equal(source.length);
      });

      it('should link every page from every page, marking the current one', function () {
        const hrefs = pages.length > 1 ? pages.map((_, i) => (i ? `${base}page/${i + 1}/` : base)) : [];
        for (const { url, $ } of pages) {
          const nav = $('nav[aria-label="Pages"]');
          expect(nav.length, `${url}: nav`).to.equal(hrefs.length ? 1 : 0);
          expect(nav.find('a').map((_, a) => $(a).attr('href')).get(), url).to.deep.equal(hrefs);
          expect(nav.find('a[aria-current="page"]').map((_, a) => $(a).attr('href')).get(), `${url}: current`)
            .to.deep.equal(hrefs.length ? [url] : []);
        }
      });

      it('should give each page a canonical link, sitemap entry, title and description of its own', function () {
        const sitemap = read('sitemap.xml');
        const titles = new Set();
        const descriptions = new Set();
        for (const { url, $ } of pages) {
          const own = `https://www.adrianparker.com${url}`;
          expect($('link[rel="canonical"]').attr('href'), url).to.equal(own);
          expect(sitemap, url).to.include(`<loc>${own}</loc>`);
          titles.add($('title').text().trim());
          descriptions.add($('meta[name="description"]').attr('content'));
        }
        expect(titles.size, 'titles').to.equal(pages.length);
        expect(descriptions.size, 'descriptions').to.equal(pages.length);
      });

      it('should put every entry it lists in the sitemap', function () {
        const sitemap = read('sitemap.xml');
        for (const entry of entriesOf(pages)) {
          expect(sitemap).to.include(`<loc>https://www.adrianparker.com${hrefOf(entry)}</loc>`);
        }
      });

      it('should show each entry\'s tag, date, reading time, title and summary', function () {
        const byUrl = new Map(source.map((e) => [e.url, e]));
        for (const entry of entriesOf(pages)) {
          const url = hrefOf(entry);
          const { data, isGig } = byUrl.get(url);
          const meta = entry.find('.entry-meta');

          expect(meta.find('.entry-tag').text(), url).to.equal(isGig ? 'Gig' : 'Post');
          expect(meta.find('time').attr('datetime'), url).to.equal(day(data.date));
          expect(squash(meta.text()), url).to.match(/\b\d+ min$/);
          expect(entry.find('.entry-title').text(), url).to.equal(isGig ? data.title.split(' @ ')[0] : data.title);
          expect(entry.find('.entry-place').text(), url).to.equal(isGig ? `${data.venue}, ${data.city}` : '');
          expect(squash(entry.find('.entry-summary').text()), url).to.equal(squash(cheerio.load(data.summary).text()));
        }
      });

      it('should show no excerpt, "Read more", image or extra heading', function () {
        for (const { url, $ } of pages) {
          const extras = $('.entry > :not(.entry-meta, .entry-title, .entry-place, .entry-summary)');
          expect(extras, `${url}: excerpt`).to.have.lengthOf(0);
          expect($('.entries img'), `${url}: image`).to.have.lengthOf(0);
          expect($('.entries :header:not(.entry-title)'), `${url}: heading`).to.have.lengthOf(0);
          expect($('main').text(), url).to.not.match(/read more\.\.\./i);
        }
      });

      it(`should head every page "${heading}", visibly`, function () {
        for (const { url, $ } of pages) {
          expect($('h1').text(), url).to.equal(heading);
          expect($('h1').closest('.visually-hidden'), url).to.have.lengthOf(0);
        }
      });
    });
  }

  it('should list no gigs on /posts/ and no posts on /gigs/', function () {
    const hrefs = (base) => entriesOf(listPages(base)).map(hrefOf);
    expect(hrefs('/posts/').filter((h) => h.startsWith('/posts/gigs/'))).to.deep.equal([]);
    expect(hrefs('/gigs/').filter((h) => !h.startsWith('/posts/gigs/'))).to.deep.equal([]);
  });
});

describe('Smoke Tests - Feed', function () {
  this.timeout(30000);

  const FEED_LIMIT = 20;

  it(`should cap the feed at ${FEED_LIMIT} entries`, function () {
    const $ = cheerio.load(read('feed.xml'), { xmlMode: true });
    expect($('entry').length).to.be.at.most(FEED_LIMIT);
  });
});

describe('Smoke Tests - Apps', function () {
  this.timeout(30000);

  it('should generate an apps index listing each app', function () {
    expect(fs.existsSync(sitePath('apps', 'index.html')), '/apps/ page').to.be.true;

    const $ = load('apps', 'index.html');
    expect($('h1').text()).to.equal('Apps');
    expect($('h1').closest('.visually-hidden')).to.have.lengthOf(0);
    const entries = $('.entries .entry');
    expect(entries.length, 'app entries').to.equal(sourceCount('app'));
    // Apps carry a title and summary only.
    expect(entries.find('.entry-meta, .entry-tag, time')).to.have.lengthOf(0);
    expect(entries.text()).to.not.match(/\b\d+ min\b/);

    entries.each((_, e) => {
      const $e = $(e);
      expect($e.find('.entry-title').text().trim(), 'app title').to.not.be.empty;
      expect($e.find('.entry-summary').text().trim(), 'app summary').to.not.be.empty;
      expect($e.find('.entry-title a').attr('href'), 'link to the app').to.match(/^\//);
    });
  });

  it('should list the EXIF Viewer at its own URL', function () {
    const $ = load('apps', 'index.html');
    expect($('.entry-title a[href="/exif-viewer/"]'), 'EXIF Viewer link').to.have.lengthOf(1);
    // The URL predates the collection; moving it would break inbound links.
    expect(fs.existsSync(sitePath('exif-viewer', 'index.html'))).to.be.true;
  });

  it('should allow the EXIF Viewer to preview a photo from a blob: URL', function () {
    const csp = load('exif-viewer', 'index.html')('meta[http-equiv="Content-Security-Policy"]').attr('content');
    const imgSrc = csp.split(';').find((d) => d.trim().startsWith('img-src'));
    expect(imgSrc.split(/\s+/)).to.include('blob:');
  });

  it('should embed the Gig History from its source files', function () {
    const $ = load('Gig-History', 'index.html');
    const app = $('.gig-history-app');

    expect(app.length, 'app embedded once').to.equal(1);
    expect(app.find('table thead th').length, 'table headings').to.be.greaterThan(0);
    // The gig data is baked in at build time, not fetched at runtime. Select
    // the inline script specifically — the app also loads a vendored, external
    // Leaflet <script src> for the Statistics map view (#139).
    const script = app.find('script:not([src])').html() || '';
    expect(script, 'gig data inlined').to.match(/GIGS\s*=\s*\[\s*\{/);
  });

  it('should render every gig as a table row in static HTML', function () {
    const $ = load('Gig-History', 'index.html');
    const rows = $('#tbody tr');
    const source = fs.readFileSync('content/GigHistory/gig-history.md', 'utf8');
    expect(rows.length).to.equal(source.match(/^\| \d{4}-\d{2}-\d{2} \|/gm).length);
    expect(rows.first().find('time[datetime]').length).to.equal(1);
    expect($('#subtitle').text()).to.match(/^\d+ gigs from \d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}$/);
    expect($('#tbody a[href^="/posts/gigs/"]').length, 'review links').to.be.greaterThan(0);
  });

  it('should not publish the Gig History sources as pages of their own', function () {
    // Eleventy treats a stray .html or .md file as a template, which would put
    // orphaned, unstyled pages at their own URLs — see #45.
    expect(fs.existsSync(sitePath('GigHistory', 'gig-history')), 'orphaned app copy').to.be.false;
    expect(fs.existsSync(sitePath('GigHistory', 'setlist-songs')), 'orphaned setlist songs data').to.be.false;
    expect(fs.existsSync(sitePath('GigHistory', 'README')), 'orphaned contract doc').to.be.false;
  });

  it('should make the Gig History reload controls unreachable', function () {
    // They re-read a markdown file off disk that the site does not publish;
    // left live, a visitor clicking Reload lands in a file picker.
    const $ = load('Gig-History', 'index.html');
    ['#reload', '#file-input', '#reload-status'].forEach((selector) => {
      const control = $(selector);
      // Still in the DOM — the app's own script looks each one up on load,
      // and a missing element would throw and stop the table rendering.
      expect(control.length, `${selector} present`).to.equal(1);
      expect(control.closest('[hidden]').length, `${selector} hidden`).to.equal(1);
    });
  });

  it('should confine the embedded app stylesheet to the app', function () {
    const $ = load('Gig-History', 'index.html');
    const styles = $('head style').map((_, s) => $(s).html()).get().join('\n');
    expect(styles, 'inline app styles').to.not.be.empty;

    // Every selector must be scoped. An app shipping :root or body would
    // redefine the site's theme tokens or repaint the whole page.
    const selectors = styles
      .replace(/@[^{]+\{/g, '')
      .split('}')
      .map((rule) => rule.split('{')[0].trim())
      .filter(Boolean)
      .flatMap((list) => list.split(',').map((s) => s.trim()))
      .filter(Boolean);

    expect(selectors.length, 'rules found').to.be.greaterThan(0);
    selectors.forEach((selector) => {
      expect(selector, 'scoped to the app').to.match(/^\.gig-history-app\b/);
    });
  });

  it('should leave no unthemed colour in the embedded app stylesheet', function () {
    // A literal colour cannot follow the light/dark toggle. Everything has to
    // come through a token, either the app's own custom properties or ours.
    const $ = load('Gig-History', 'index.html');
    const styles = $('head style').map((_, s) => $(s).html()).get().join('\n');
    const literals = styles.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) || [];
    expect([...new Set(literals)], 'literal colours').to.deep.equal([]);
  });

  it('should include apps in the sitemap and the app nav', function () {
    const $sitemap = cheerio.load(read('sitemap.xml'), { xmlMode: true });
    const locs = $sitemap('url > loc').map((_, l) => $sitemap(l).text()).get();
    expect(locs).to.include('https://www.adrianparker.com/apps/');
    expect(locs).to.include('https://www.adrianparker.com/exif-viewer/');

    const $ = load('exif-viewer', 'index.html');
    expect($('.app-nav a[href="/apps/"]'), 'app nav link').to.have.lengthOf(1);
  });
});

describe('Smoke Tests - Discoverability', function () {
  this.timeout(30000);

  it('should generate a 404 page with working navigation', function () {
    expect(fs.existsSync(sitePath('404.html')), '404.html at site root').to.be.true;

    const $ = load('404.html');
    // GitHub Pages serves this for any unmatched path, so it needs the full
    // site chrome, not a bare message.
    expect($('h1').first().text()).to.contain('not found');
    expect($('a[href="/"]').length, 'link home').to.be.greaterThan(0);
    expect($('a[href="/posts/"]').length, 'link to posts').to.be.greaterThan(0);
    expect($('a[href="/gigs/"]').length, 'link to gigs').to.be.greaterThan(0);
  });

  it('should generate robots.txt pointing at the sitemap', function () {
    const robots = read('robots.txt');
    expect(robots).to.contain('User-agent: *');
    expect(robots).to.contain('Sitemap: https://www.adrianparker.com/sitemap.xml');
  });

  it('should welcome AI crawlers by name in robots.txt and disallow nothing', function () {
    const robots = read('robots.txt');
    for (const bot of ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended']) {
      expect(robots, bot).to.contain(`User-agent: ${bot}`);
    }
    expect(robots).to.not.match(/^Disallow:/m);
  });

  it('should serve the IndexNow key file matching site.json', function () {
    const { indexNowKey } = JSON.parse(fs.readFileSync('content/_data/site.json', 'utf8'));
    expect(indexNowKey).to.match(/^[0-9a-f]{32}$/);
    expect(read(`${indexNowKey}.txt`)).to.equal(indexNowKey);
  });

  it('should serve llms.txt linking to the main sections', function () {
    const llms = read('llms.txt');
    for (const section of ['/posts/', '/gigs/', '/apps/']) {
      expect(llms).to.contain(`https://www.adrianparker.com${section}`);
    }
  });

  it('should keep redirect stubs out of the sitemap', function () {
    expect(read('sitemap.xml')).to.not.contain('/GigTracker/');
  });

  it('should generate a sitemap listing every page', function () {
    const $ = cheerio.load(read('sitemap.xml'), { xmlMode: true });
    const locs = $('url > loc').map((_, l) => $(l).text()).get();

    expect(locs.length, 'sitemap entries').to.be.greaterThan(15);

    // Every URL absolute and on the canonical host
    locs.forEach((loc) => {
      expect(loc).to.match(/^https:\/\/www\.adrianparker\.com\//);
    });

    // The pages a reader would expect to find
    expect(locs).to.include('https://www.adrianparker.com/');
    expect(locs).to.include('https://www.adrianparker.com/posts/');
    expect(locs).to.include('https://www.adrianparker.com/gigs/');

    // Every lastmod is a bare date, not a timestamp — otherwise the file
    // churns on every rebuild
    $('url > lastmod').each((_, m) => {
      expect($(m).text()).to.match(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  it('should not list the feed, sitemap or 404 in the sitemap', function () {
    const $ = cheerio.load(read('sitemap.xml'), { xmlMode: true });
    const locs = $('url > loc').map((_, l) => $(l).text()).get().join(' ');
    expect(locs).to.not.contain('feed.xml');
    expect(locs).to.not.contain('sitemap.xml');
    expect(locs).to.not.contain('404');
  });

  it('should list every built page in the sitemap', function () {
    const $ = cheerio.load(read('sitemap.xml'), { xmlMode: true });
    const listed = new Set(
      $('url > loc').map((_, l) => $(l).text().replace('https://www.adrianparker.com', '')).get()
    );

    // Walk the built output and confirm nothing publishable is missing.
    const missing = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'dist') continue; // vendored artifact, see #45
          walk(full);
        } else if (entry.name === 'index.html') {
          // A redirect stub left at an old URL after a rename — deliberately
          // kept out of the sitemap (noindex, canonical points elsewhere).
          if (fs.readFileSync(full, 'utf8').includes('http-equiv="refresh"')) continue;
          const url = '/' + path.relative(SITE, path.dirname(full)).replace(/\\/g, '/');
          const normalised = url === '/.' ? '/' : url + '/';
          if (!listed.has(normalised === '//' ? '/' : normalised)) missing.push(normalised);
        }
      }
    };
    walk(SITE);

    expect(missing, `pages built but absent from sitemap:\n  ${missing.join('\n  ')}`).to.be.empty;
  });
});

describe('Smoke Tests - Renamed gig redirect stubs', function () {
  this.timeout(30000);

  // A gig post renamed to the date-headline-venue-city convention, leaving
  // a redirect stub at its old URL so existing bookmarks keep working.
  const OLD_URL = ['posts', 'gigs', '20260523-Teen-Jesus-and-the-Jean-Teasers', 'index.html'];
  const NEW_URL = '/posts/gigs/20260523-Teen-Jesus-and-the-Jean-Teasers-San-Fran-Wellington/';

  it('should send the old URL to the new one via meta refresh', function () {
    const $ = load(...OLD_URL);
    expect($('meta[http-equiv="refresh"]').attr('content')).to.equal(`0; url=${NEW_URL}`);
  });

  it('should point the canonical link at the new URL', function () {
    const $ = load(...OLD_URL);
    expect($('link[rel="canonical"]').attr('href')).to.equal(NEW_URL);
  });

  // #251: no noindex. The instant refresh already reads as a redirect;
  // noindex beside it is a mixed signal. The sitemap test keeps it unlisted.
  it('should not mark the redirect stub noindex', function () {
    const $ = load(...OLD_URL);
    expect($('meta[name="robots"]')).to.have.lengthOf(0);
  });

  it('should give a no-JS reader a working link to follow', function () {
    const $ = load(...OLD_URL);
    expect($(`a[href="${NEW_URL}"]`)).to.have.lengthOf(1);
  });
});

describe('Smoke Tests - Renamed app redirect stubs', function () {
  this.timeout(30000);

  // The Gig History app's address was once guessed as /GigTracker/, which
  // 404ed in the analytics. The stub sends those visitors to the real page.
  it('should send /GigTracker/ to /Gig-History/ via meta refresh', function () {
    const $ = load('GigTracker', 'index.html');
    expect($('meta[http-equiv="refresh"]').attr('content')).to.equal('0; url=/Gig-History/');
    expect($('link[rel="canonical"]').attr('href')).to.equal('/Gig-History/');
    expect($('meta[name="robots"]')).to.have.lengthOf(0);
    expect($('a[href="/Gig-History/"]')).to.have.lengthOf(1);
  });

  it('should send /ExifCmdLine/ to /exif-viewer/ and keep it out of the sitemap', function () {
    const $ = load('ExifCmdLine', 'index.html');
    expect($('meta[http-equiv="refresh"]').attr('content')).to.equal('0; url=/exif-viewer/');
    expect($('link[rel="canonical"]').attr('href')).to.equal('/exif-viewer/');
    expect(read('sitemap.xml')).to.not.contain('/ExifCmdLine/');
  });

  it('should explain EXIF data and answer common questions as static HTML', function () {
    const $ = load('exif-viewer', 'index.html');
    expect($('.app-copy h3').length).to.be.within(3, 4);
    expect($('.app-copy').text()).to.contain('What is EXIF data?');
  });

  it('should send /contact/ to the About page contact section', function () {
    const $ = load('contact', 'index.html');
    expect($('meta[http-equiv="refresh"]').attr('content')).to.equal('0; url=/about/#contact');
    expect($('link[rel="canonical"]').attr('href'), 'canonical drops the fragment').to.equal('/about/');
    expect(read('sitemap.xml')).to.not.contain('/contact/');
  });
});

describe('Smoke Tests - About page and author identity (#251)', function () {
  this.timeout(30000);

  it('should build /about/ with a #contact section and one H1', function () {
    const $ = load('about', 'index.html');
    expect($('h1')).to.have.lengthOf(1);
    expect($('#contact')).to.have.lengthOf(1);
    expect(read('sitemap.xml')).to.contain('https://www.adrianparker.com/about/');
  });

  it('should emit Person JSON-LD with the stable @id other pages reference', function () {
    const $ = load('about', 'index.html');
    const blocks = $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get();
    const person = blocks.find((b) => b['@type'] === 'Person');
    expect(person, 'Person node').to.exist;
    expect(person['@id']).to.equal('https://www.adrianparker.com/#person');
    expect(person.name).to.equal('Adrian Parker');
    expect(person.sameAs).to.include.members([
      'https://www.linkedin.com/in/adrianparker',
      'https://github.com/adrianparker'
    ]);
  });

  it('should credit the portrait photographer in the source, not on the page', function () {
    const credit = '<!-- Portrait of Adrian Parker by John Cranney, 26 November 2026 -->';
    for (const parts of [['index.html'], ['about', 'index.html'], ['Gig-History', 'index.html']]) {
      const html = read(...parts);
      const portraits = html.match(/<img[^>]+src="\/img\/adrian-parker[^>]*>/g);
      expect(portraits, parts.join('/')).to.not.be.null;
      for (const img of portraits) {
        const before = html.slice(0, html.indexOf(img)).trimEnd();
        expect(before.endsWith(credit), `${parts.join('/')}: comment before ${img}`).to.be.true;
      }
      const $ = load(...parts);
      $('script').remove();
      expect($('body').text(), `${parts.join('/')}: not visible`).to.not.contain('Cranney');
    }

    const $ = load('about', 'index.html');
    const person = $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get()
      .find((b) => b['@type'] === 'Person');
    const shown = $('img[src^="/img/adrian-parker"]').map((_, el) => `https://www.adrianparker.com${$(el).attr('src')}`).get();
    expect(person.image.map((i) => i.contentUrl)).to.have.members(shown);
    for (const image of person.image) {
      expect(image['@type']).to.equal('ImageObject');
      expect(image.creator).to.deep.equal({ '@type': 'Person', name: 'John Cranney' });
      expect(image.creditText).to.equal('John Cranney');
      expect(image.dateCreated).to.equal('2026-11-26');
    }
  });

  it('should link the About page from the sidebar and app nav, not the footer', function () {
    const $ = load('posts', 'Last-Ever-Last-Ever', 'index.html');
    expect($('.sidebar-sections a[href="/about/"]'), 'sidebar').to.have.lengthOf(1);
    expect($('.site-footer a[href="/about/"]'), 'no footer link').to.have.lengthOf(0);
    const app = load('Gig-History', 'index.html');
    expect(app('.app-nav a[href="/about/"]'), 'app nav').to.have.lengthOf(1);
  });

  it('should give the home page a descriptive title and one H1', function () {
    const $ = load('index.html');
    expect($('title').text()).to.equal('Adrian Parker: posts, gig reviews and apps, Wellington NZ');
    expect($('h1')).to.have.lengthOf(1);
  });

  it('should name the author on every page', function () {
    for (const parts of [['index.html'], ['about', 'index.html'], ['Gig-History', 'index.html']]) {
      expect(load(...parts)('meta[name="author"]').attr('content'), parts.join('/')).to.equal('Adrian Parker');
    }
  });
});

describe('Smoke Tests - Internal links', function () {
  this.timeout(30000);

  /**
   * Every .html file the site authors, excluding _site/dist/ — that is a
   * vendored Vite build artifact passthrough-copied from static/, not
   * something this repo writes. Its own links are broken (it points at
   * /assets/... rather than /dist/assets/...), which is tracked in #45.
   */
  function allPages(dir = SITE, found = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'dist') continue;
        allPages(full, found);
      } else if (entry.name.endsWith('.html')) {
        found.push(full);
      }
    }
    return found;
  }

  /**
   * Resolves a site-absolute href to the file that should serve it.
   * Directory-style URLs (/posts/Foo/) map to their index.html.
   */
  function resolveTarget(href) {
    const clean = href.split('#')[0].split('?')[0];
    if (clean === '' || clean === '/') return path.join(SITE, 'index.html');
    const asFile = path.join(SITE, clean);
    if (fs.existsSync(asFile) && fs.statSync(asFile).isFile()) return asFile;
    return path.join(asFile, 'index.html');
  }

  it('should not link to anything it did not build', function () {
    const pages = allPages();
    expect(pages.length, 'built pages').to.be.greaterThan(10);

    const broken = [];

    for (const page of pages) {
      const $ = cheerio.load(fs.readFileSync(page, 'utf8'));
      const from = path.relative(SITE, page);

      $('a[href], link[href], img[src], script[src], source[src]').each((_, el) => {
        const raw = $(el).attr('href') ?? $(el).attr('src');
        if (!raw) return;

        // Only site-absolute internal references. External, protocol-relative,
        // fragment-only, mailto: and data: are all out of scope here — external
        // link liveness is tracked separately in #45.
        if (!raw.startsWith('/') || raw.startsWith('//')) return;

        const target = resolveTarget(raw);
        if (!fs.existsSync(target)) {
          broken.push(`${from} -> ${raw}`);
        }
      });
    }

    expect(broken, `broken internal links:\n  ${broken.join('\n  ')}`).to.be.empty;
  });

  it('should have no internal link pointing outside _site', function () {
    const pages = allPages();
    const escaping = [];

    for (const page of pages) {
      const $ = cheerio.load(fs.readFileSync(page, 'utf8'));
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (href && href.startsWith('/') && !href.startsWith('//')) {
          const resolved = path.resolve(SITE, '.' + href);
          if (!resolved.startsWith(SITE)) escaping.push(`${path.relative(SITE, page)} -> ${href}`);
        }
      });
    }

    expect(escaping, `links escaping the site root:\n  ${escaping.join('\n  ')}`).to.be.empty;
  });

  it('should load nothing from Flickr anywhere on the site', function () {
    // Photos and video moved to the media bucket; the only Flickr reference
    // left is the plain link to Adrian's albums in the Elsewhere list.
    const offenders = [];
    for (const page of allPages()) {
      const html = fs.readFileSync(page, 'utf8');
      const $ = cheerio.load(html);
      if ($('[data-flickr-embed]').length) offenders.push(`${page}: embed anchor`);
      if (/staticflickr\.com|embedr\.flickr\.com/.test(html)) offenders.push(`${page}: flickr asset host`);
      const csp = $('meta[http-equiv="Content-Security-Policy"]').attr('content') || '';
      if (/flickr/.test(csp)) offenders.push(`${page}: flickr in CSP`);
    }
    expect(offenders, offenders.join('\n')).to.be.empty;
  });

});

/*
  Site Stats is drawn from whatever snapshot the build had (live, committed or
  the test fixture), so these check structure, not numbers.
*/
describe('Smoke Tests - Site Stats', function () {
  const SITE_STATS = ['Site-Stats', 'index.html'];
  const ANCHORS = ['real', 'audiences', 'time', 'read', 'arrivals', 'signals'];

  it('should build the page with its own h1', function () {
    const $ = load(...SITE_STATS);
    expect($('h1').text().trim()).to.equal('Site Stats');
  });

  it('should have every section anchor, each linked from the section nav', function () {
    const $ = load(...SITE_STATS);
    for (const id of ANCHORS) {
      expect($(`#${id}`).length, `#${id}`).to.equal(1);
      expect($(`.ss-nav a[href="#${id}"]`).length, `nav link to #${id}`).to.equal(1);
    }
  });

  it('should say when the data was fetched and what it covers', function () {
    const meta = load(...SITE_STATS)('.app-meta').text().replace(/\s+/g, ' ');
    expect(meta).to.match(/Data as of \w{3} \d{1,2} \w{3,4} \d{4}, \d{1,2}:\d{2} [ap]m NZ[DS]T/);
    expect(meta).to.match(/Covers .+ \(\d+ days\)/);
  });

  it('should show the AI assistants group, even at zero, and explain internal visits', function () {
    const arrivals = load(...SITE_STATS)('#arrivals');
    expect(arrivals.find('.ss-referrer-list li').text()).to.contain('AI assistants');
    expect(arrivals.text()).to.contain('?internal=1');
  });

  it('should be listed as an app', function () {
    const $ = load('apps', 'index.html');
    expect($('a[href="/Site-Stats/"]').length).to.be.greaterThan(0);
  });

  it('should keep a strict style-src: no style attributes, no unsafe-inline', function () {
    const html = read(...SITE_STATS);
    const $ = cheerio.load(html);
    expect($('[style]').length, 'elements with a style attribute').to.equal(0);
    const csp = $('meta[http-equiv="Content-Security-Policy"]').attr('content');
    expect(csp).to.match(/style-src 'self'(;| 'sha256)/);
    expect(csp.split(';').find((d) => d.trim().startsWith('style-src'))).to.not.include('unsafe-inline');
  });

  it('should run no script beyond the site\'s own', function () {
    const scripts = ($) => $('script').map((_, el) => $(el).attr('src') || $(el).html()).get();
    const own = new Set(scripts(load('exif-viewer', 'index.html')));
    for (const script of scripts(load(...SITE_STATS))) {
      const isJsonLd = script.startsWith('{"@context"'); // data, never run (#253)
      expect(isJsonLd || own.has(script), `unexpected script: ${script.slice(0, 80)}`).to.be.true;
    }
  });

  it('should render both slope charts behind the gig-review toggle', function () {
    const $ = load(...SITE_STATS);
    expect($('#ss-include-gigs[type="checkbox"]').length).to.equal(1);
    expect($('.ss-read .ss-without-gigs').length).to.equal(2);
    expect($('.ss-read .ss-with-gigs').length).to.equal(2);
  });

  it('should not publish the committed snapshot as a page', function () {
    expect(fs.existsSync(sitePath('Site-Stats', 'snapshot.json'))).to.be.false;
    expect(fs.existsSync(sitePath('SiteStats'))).to.be.false;
  });
});

describe('Smoke Tests - Social and search head metadata (#252)', function () {
  this.timeout(30000);

  const PAGES = {
    home: ['index.html'],
    post: ['posts', 'Wine-Cork-Notice-Board-How-To', 'index.html'],
    gig: ['posts', 'gigs', '20250316-Shihad-Meow-Nui-Wellington', 'index.html'],
    app: ['Gig-History', 'index.html']
  };
  const prop = ($, name) => $(`meta[property="${name}"]`).attr('content');
  const named = ($, name) => $(`meta[name="${name}"]`).attr('content');

  for (const [kind, parts] of Object.entries(PAGES)) {
    it(`should carry the full Open Graph and Twitter set with absolute URLs on the ${kind} page`, function () {
      const $ = load(...parts);
      for (const p of ['og:title', 'og:description', 'og:url', 'og:site_name', 'og:image', 'og:image:alt']) {
        expect(prop($, p), p).to.be.a('string').and.not.empty;
      }
      expect(prop($, 'og:locale')).to.equal('en_NZ');
      expect(prop($, 'og:url')).to.match(/^https:\/\//);
      expect(prop($, 'og:image')).to.match(/^https:\/\//);
      for (const n of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
        expect(named($, n), n).to.be.a('string').and.not.empty;
      }
      expect(named($, 'description')).to.equal(prop($, 'og:description'));
    });
  }

  it('should mark posts and gigs as articles, and other pages as websites', function () {
    for (const kind of ['post', 'gig']) {
      const $ = load(...PAGES[kind]);
      expect(prop($, 'og:type'), kind).to.equal('article');
      expect(prop($, 'article:published_time'), kind).to.match(/^\d{4}-\d{2}-\d{2}T00:00:00\+1[23]:00$/);
      expect(prop($, 'article:author'), kind).to.equal('https://www.adrianparker.com/about/');
    }
    for (const kind of ['home', 'app']) {
      const $ = load(...PAGES[kind]);
      expect(prop($, 'og:type'), kind).to.equal('website');
      expect(prop($, 'article:published_time'), kind).to.be.undefined;
    }
  });

  it('should use a content image for a large card, and the portrait for a small one', function () {
    const post = load(...PAGES.post);
    expect(prop(post, 'og:image')).to.contain(MEDIA_URL);
    expect(named(post, 'twitter:card')).to.equal('summary_large_image');
    const app = load(...PAGES.app);
    expect(prop(app, 'og:image')).to.equal(DEFAULT_IMAGE);
    expect(named(app, 'twitter:card')).to.equal('summary');
  });

  it('should publish the default image, and keep it on About despite its own portrait', function () {
    expect(fs.existsSync(sitePath(new URL(DEFAULT_IMAGE).pathname))).to.be.true;
    expect(prop(load('about', 'index.html'), 'og:image')).to.equal(DEFAULT_IMAGE);
  });

  it('should not reference the old portrait anywhere', function () {
    const stale = fs.readdirSync(SITE, { recursive: true })
      .filter((f) => f.endsWith('.html') && read(f).includes('Adrian-170x158'));
    expect(stale).to.deep.equal([]);
  });

  it('should lead every gig description with its summary, not the templated sentence', function () {
    const dir = path.join('content', 'posts', 'gigs');
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
      const { data } = matter(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (!data.summary) continue;
      const description = named(load('posts', 'gigs', file.replace(/\.md$/, ''), 'index.html'), 'description');
      expect(description, file).to.not.match(/^Concert review of/);
    }
  });

  it('should spell Wellington correctly on the Shihad gig', function () {
    expect(named(load(...PAGES.gig), 'description')).to.contain('Meow Nui, Wellington,');
  });
});

describe('Smoke Tests - Structured data (#253)', function () {
  this.timeout(30000);

  // Every node on a page, whether in an @graph or a script of its own.
  const nodesOf = ($) => $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get()
    .flatMap((block) => block['@graph'] ?? [block]);
  const find = ($, type) => nodesOf($).find((n) => n['@type'] === type);
  const built = (...dir) => fs.readdirSync(sitePath(...dir), { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(sitePath(...dir, e.name, 'index.html')))
    .map((e) => load(...dir, e.name, 'index.html'))
    .filter(($) => $('meta[http-equiv="refresh"]').length === 0);

  it('should parse on every built page', function () {
    const pages = fs.readdirSync(SITE, { recursive: true }).filter((f) => f.endsWith('.html'));
    for (const file of pages) {
      expect(() => nodesOf(load(file)), file).to.not.throw();
    }
  });

  it('should describe every post in full', function () {
    const posts = built('posts').filter(($) => $('meta[property="og:type"]').attr('content') === 'article');
    expect(posts.length).to.be.greaterThan(5);
    for (const $ of posts) {
      const n = find($, 'BlogPosting');
      const title = $('title').text();
      for (const key of ['headline', 'description', 'datePublished', 'dateModified', 'author', 'image', 'wordCount']) {
        expect(n?.[key], `${title}: ${key}`).to.be.ok;
      }
      expect(n.datePublished, title).to.equal($('meta[property="article:published_time"]').attr('content'));
      expect(n.dateModified, title).to.equal($('meta[property="article:modified_time"]').attr('content') ?? n.datePublished);
      expect(n.mainEntityOfPage).to.equal($('link[rel="canonical"]').attr('href'));
      expect(find($, 'BreadcrumbList'), title).to.exist;
    }
  });

  it('should describe every gig review and its event in full', function () {
    const gigs = built('posts', 'gigs');
    expect(gigs.length).to.be.greaterThan(20);
    for (const $ of gigs) {
      const n = find($, 'Review');
      const title = $('title').text();
      expect(n.datePublished, title).to.equal($('meta[property="article:published_time"]').attr('content'));
      expect(n.itemReviewed.startDate, `${title}: startDate`).to.equal(n.datePublished.slice(0, 10));
      for (const key of ['reviewBody', 'datePublished', 'author']) expect(n?.[key], `${title}: ${key}`).to.be.ok;
      expect(n.itemReviewed.performer.length, `${title}: performers`).to.be.greaterThan(0);
      expect(n.itemReviewed.description, `${title}: event description`).to.match(/ at .+, \d{1,2} \w+ \d{4}$/);
      const ownPhoto = $('meta[name="twitter:card"]').attr('content') === 'summary_large_image';
      expect(n.itemReviewed.image, `${title}: event image`)
        .to.equal(ownPhoto ? $('meta[property="og:image"]').attr('content') : undefined);
      for (const venue of [n.itemReviewed.location].flat()) {
        expect(venue.name && venue.address.addressLocality && venue.address.addressCountry, `${title}: venue`).to.be.ok;
      }
    }
  });

  it('should describe the site, the apps and the Gig History dataset', function () {
    expect(find(load('index.html'), 'WebSite')).to.exist;
    for (const app of ['Gig-History', 'Site-Stats']) {
      expect(find(load(app, 'index.html'), 'WebApplication'), app).to.exist;
    }
    expect(find(load('Gig-History', 'index.html'), 'Dataset')).to.exist;
  });
});

describe('Smoke Tests - Template semantics (#254)', function () {
  this.timeout(30000);

  /** Every authored, non-redirect HTML page in _site, as [relative path, html]. */
  const pages = () => {
    const out = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (entry.name !== 'dist') walk(full); continue; }
        if (!entry.name.endsWith('.html')) continue;
        const html = fs.readFileSync(full, 'utf8');
        if (!html.includes('http-equiv="refresh"')) out.push([path.relative(SITE, full), html]);
      }
    };
    walk(SITE);
    return out;
  };

  it('should put <main> before the sidebar nav in source order on content pages', function () {
    for (const parts of [['posts', 'Last-Ever-Last-Ever', 'index.html'], ['index.html']]) {
      const html = read(...parts);
      expect(html.indexOf('<main id="main">'), parts.join('/')).to.be.lessThan(html.indexOf('id="sidebar"'));
    }
  });

  // App pages are big enough to be painted part-loaded. With the sidebar after
  // the app, the app showed at full width and then jumped aside for it (#255).
  it('should put the sidebar nav before <main> on app pages', function () {
    for (const app of ['Gig-History', 'Site-Stats']) {
      const html = read(app, 'index.html');
      expect(html.indexOf('id="sidebar"'), app).to.be.within(0, html.indexOf('<main id="main">'));
    }
  });

  it('should keep the skip link pointing at <main>', function () {
    const $ = load('posts', 'Last-Ever-Last-Ever', 'index.html');
    expect($('a.skip-link').attr('href')).to.equal('#main');
    expect($('main#main')).to.have.lengthOf(1);
  });

  it('should give content pages a banner, and app pages exactly one', function () {
    // A <header> inside these is that section's heading, not a banner landmark.
    const $ = load('posts', 'Last-Ever-Last-Ever', 'index.html');
    const banners = $('header').filter((_, el) => $(el).parents('article, aside, main, nav, section').length === 0);
    expect(banners, 'one banner').to.have.lengthOf(1);
    const app = load('Gig-History', 'index.html');
    expect(app('#sidebar header'), 'no second banner in the app sidebar').to.have.lengthOf(0);
  });

  it('should have exactly one H1 and no skipped heading levels on every page', function () {
    for (const [file, html] of pages()) {
      const $ = cheerio.load(html);
      const levels = $('h1, h2, h3, h4, h5, h6').map((_, el) => Number(el.tagName[1])).get();
      expect(levels.filter((l) => l === 1), `${file}: H1 count`).to.have.lengthOf(1);
      levels.forEach((level, i) => {
        if (i > 0) expect(level, `${file}: heading ${i} jumps from h${levels[i - 1]}`).to.be.at.most(levels[i - 1] + 1);
      });
      const h1 = $('h1').text().trim().toLowerCase();
      expect($('h2').first().text().trim().toLowerCase(), `${file}: first H2 repeats the H1`).to.not.equal(h1);
    }
  });

  it('should show no excerpt headings on the index pages', function () {
    for (const parts of [['index.html'], ['posts', 'index.html'], ['gigs', 'index.html']]) {
      const $ = load(...parts);
      expect($('.entries .entry').length, parts.join('/')).to.be.greaterThan(0);
      expect($('.entries :header:not(.entry-title)'), parts.join('/')).to.have.lengthOf(0);
    }
  });

  it('should offer exactly one way to subscribe on every page', function () {
    // Posts and gigs by source file; excluded ones are redirect stubs.
    const entries = ['posts', path.join('posts', 'gigs')].flatMap((dir) =>
      fs.readdirSync(path.join('content', dir))
        .filter((f) => f.endsWith('.md'))
        .filter((f) => !matter.read(path.join('content', dir, f)).data.eleventyExcludeFromCollections)
        .map((f) => path.join(dir, f.replace(/\.md$/, ''), 'index.html')));
    const withForm = [];

    for (const [file, html] of pages()) {
      const $ = cheerio.load(html);
      const forms = $('#mc-embedded-subscribe-form').length;
      const links = [
        $('#sidebar a[href="/email-updates/"]').length,
        $('footer.site-footer a[href="/email-updates/"]').length
      ];
      expect([0, 1], `${file}: form count`).to.include(forms);
      expect(links, `${file}: sidebar and footer links`).to.deep.equal(forms ? [0, 0] : [1, 1]);
      if (!forms) continue;

      withForm.push(file);
      const label = $('#mc-embedded-subscribe-form label');
      expect(label.attr('for'), `${file}: label`).to.equal('mce-EMAIL');
      expect($('input#mce-EMAIL[type="email"]'), `${file}: labelled input`).to.have.lengthOf(1);
    }

    expect(withForm.sort()).to.deep.equal([...entries, path.join('email-updates', 'index.html')].sort());
  });

  it('should have an Email updates page with the signup form and the feed', function () {
    const $ = load('email-updates', 'index.html');
    expect($('title').text()).to.contain('Email updates');
    expect($('h1').text()).to.equal('Email updates');
    expect($('main label[for="mce-EMAIL"]').text()).to.equal('I write posts and gig reviews. Leave your email address and I\'ll reach out when something is new, which isn\'t often.');
    expect($('main a[href="/feed.xml"]').text()).to.equal('Use the RSS feed');
    expect(read('sitemap.xml')).to.contain('<loc>https://www.adrianparker.com/email-updates/</loc>');

    // Mailchimp's side of the contract.
    const form = $('#mc-embedded-subscribe-form');
    expect(form.attr('action')).to.equal('https://adrianparker.us6.list-manage.com/subscribe/post?u=03ecfd735d95e029717463a19&id=0a7baede86');
    expect(form.find('input#mce-EMAIL').attr('name')).to.equal('EMAIL');
    expect(form.find('.subscribe-honeypot input').attr('name')).to.equal('b_03ecfd735d95e029717463a19_0a7baede86');
  });

  it('should head posts and gigs with a tag, date and reading time, and no byline', function () {
    const cases = [
      ['Post', '2026-01-11', ['posts', 'Last-Ever-Last-Ever', 'index.html']],
      ['Gig', '2025-03-16', ['posts', 'gigs', '20250316-Shihad-Meow-Nui-Wellington', 'index.html']]
    ];
    for (const [tag, date, parts] of cases) {
      const $ = load(...parts);
      const where = parts.join('/');
      expect($('.article .byline, .article a[rel="author"]'), where).to.have.lengthOf(0);
      expect($('.article').text().replace(/\s+/g, ' '), where).to.not.contain('By Adrian Parker');

      // The author is still named for machines.
      expect($('meta[name="author"]').attr('content'), where).to.equal('Adrian Parker');
      const nodes = $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get()
        .flatMap((block) => block['@graph'] ?? [block]);
      const entry = nodes.find((n) => ['BlogPosting', 'Review'].includes(n['@type']));
      expect(JSON.stringify(entry?.author), where).to.match(/Adrian Parker|#person/);

      const meta = $('.article .entry-meta');
      expect(meta.find('.entry-tag').text().trim(), where).to.equal(tag);
      expect(meta.find('time').first().attr('datetime'), where).to.equal(date);
      expect(meta.text(), where).to.match(/\b\d+ min\b/);
    }
  });

  it('should head a gig with the act and its place, keeping the full title in <title>', function () {
    const $ = load('posts', 'gigs', '20261029-Mudhoney-Meow-Nui-Wellington', 'index.html');
    expect($('h1').text()).to.equal('Mudhoney');
    expect($('.article-place').text()).to.equal('Meow Nui, Wellington');
    expect($('title').text()).to.contain('Mudhoney @ Meow Nui, Wellington');
  });

  it('should head a gig not named "Act @ Venue" with its whole title', function () {
    const $ = load('posts', 'gigs', '20260904-The-Night-Before-Newtown-Community-Centre-and-Moon-Wellington', 'index.html');
    expect($('h1').text()).to.equal('The Night Before (Great Sounds Great) 2026');
    expect($('.article-place').text()).to.equal('Newtown Community Centre & Moon, Wellington');
  });

  it('should note under the summary where an entry was originally published', function () {
    const note = load('posts', 'Brighton-Weekend', 'index.html')('.article .blog-post-summary + .originally-published');
    expect(note).to.have.lengthOf(1);
    expect(note.find('a').attr('href')).to.equal('https://iceknife.blogspot.com/2007/07/brighton-weekend.html');
  });

  it('should show a reading time on every entry on the home page', function () {
    const $ = load('index.html');
    const lines = $('.entries .entry .entry-meta');
    expect(lines.length).to.be.greaterThan(0);
    expect(lines.length).to.equal($('.entries .entry').length);
    lines.each((_, el) => expect($(el).text()).to.match(/\b\d+ min\b/));
  });
});

describe('Smoke Tests - Search basics on every page (#261)', function () {
  this.timeout(30000);

  // Every real page: not a redirect stub, and not the 404, which has no
  // address of its own to be canonical about.
  const pages = () => fs.readdirSync(SITE, { recursive: true })
    .filter((file) => file.endsWith('.html') && file !== '404.html')
    .map((file) => ({ file, $: load(file) }))
    .filter(({ $ }) => $('meta[http-equiv="refresh"]').length === 0);

  it('should give every page one absolute canonical URL, its own', function () {
    for (const { file, $ } of pages()) {
      const canonical = $('link[rel="canonical"]');
      expect(canonical.length, file).to.equal(1);
      const own = `https://www.adrianparker.com/${file.split(path.sep).join('/').replace(/index\.html$/, '')}`;
      expect(canonical.attr('href'), file).to.equal(own);
    }
  });

  it('should give every page its own title and description', function () {
    for (const read of [($) => $('title').text().trim(), ($) => $('meta[name="description"]').attr('content')?.trim()]) {
      const seen = new Map();
      for (const { file, $ } of pages()) {
        const value = read($);
        expect(value, `${file} has one`).to.be.ok;
        expect(seen.get(value), `${file} repeats "${value}"`).to.equal(undefined);
        seen.set(value, file);
      }
    }
  });
});

describe('Smoke Tests - Image alt text (#258)', function () {
  this.timeout(30000);

  const gigsDir = path.join('content', 'posts', 'gigs');
  const gigFiles = fs.readdirSync(gigsDir).filter((f) => f.endsWith('.md'));
  const postFiles = fs.readdirSync(path.join('content', 'posts')).filter((f) => f.endsWith('.md'));
  const builtPages = [
    ...postFiles.map((f) => ['posts', f.replace(/\.md$/, ''), 'index.html']),
    ...gigFiles.map((f) => ['posts', 'gigs', f.replace(/\.md$/, ''), 'index.html'])
  ];
  // The setlist modal's hidden placeholder gets its alt when it opens.
  const contentImages = ($) => $('main img').not('#setlist-modal-img');

  it('should give every content image non-empty alt text, unique on its page', function () {
    for (const parts of builtPages) {
      const $ = load(...parts);
      const alts = contentImages($).map((_, el) => $(el).attr('alt') ?? '').get();
      alts.forEach((alt) => expect(alt.trim(), `${parts[parts.length - 2]}: empty alt`).to.not.equal(''));
      const dupes = alts.filter((alt, i) => alts.indexOf(alt) !== i);
      expect(dupes, `${parts[parts.length - 2]}: duplicate alt text`).to.be.empty;
    }
  });

  it('should never name another gig\'s venue in a gig\'s alt text', function () {
    const venues = gigFiles.map((f) => matter(fs.readFileSync(path.join(gigsDir, f), 'utf8')).data.venue).filter(Boolean);
    for (const file of gigFiles) {
      const { venue } = matter(fs.readFileSync(path.join(gigsDir, file), 'utf8')).data;
      if (!venue) continue;
      const others = [...new Set(venues)].filter((v) => v !== venue && !venue.includes(v) && !v.includes(venue));
      const $ = load('posts', 'gigs', file.replace(/\.md$/, ''), 'index.html');
      contentImages($).each((_, el) => {
        const alt = $(el).attr('alt');
        others.forEach((other) => expect(alt, `${file}: alt names ${other}`).to.not.contain(other));
      });
    }
  });

  it('should label recording downloads with what they are', function () {
    for (const file of gigFiles) {
      const $ = load('posts', 'gigs', file.replace(/\.md$/, ''), 'index.html');
      $('main a[href$=".mp3"]').each((_, el) => {
        expect($(el).text(), file).to.match(/recording of .+\(MP3\)/);
      });
    }
  });
});

describe('Smoke Tests - Internal linking (#256)', function () {
  this.timeout(30000);

  const gigsDir = path.join('content', 'posts', 'gigs');
  // Renamed gigs leave redirect stubs behind in the same directory.
  const isStub = (file) => 'redirectTo' in matter(fs.readFileSync(file, 'utf8')).data;
  const gigFiles = fs.readdirSync(gigsDir).filter((f) => f.endsWith('.md') && !isStub(path.join(gigsDir, f)));
  const postFiles = fs.readdirSync(path.join('content', 'posts')).filter((f) => f.endsWith('.md'));
  const entries = [
    ...postFiles.map((f) => ({ url: `/posts/${f.replace(/\.md$/, '')}/`, parts: ['posts', f.replace(/\.md$/, ''), 'index.html'] })),
    ...gigFiles.map((f) => ({ url: `/posts/gigs/${f.replace(/\.md$/, '')}/`, parts: ['posts', 'gigs', f.replace(/\.md$/, ''), 'index.html'] }))
  ];

  it('should not show a Related block on posts or gigs', function () {
    for (const { url, parts } of entries) {
      expect(load(...parts)('.related-entries'), url).to.have.lengthOf(0);
    }
  });

  it('should offer more to read on every entry: gigs lead to gigs, posts to posts', function () {
    const isGig = (url) => url.startsWith('/posts/gigs/');
    const known = new Set(entries.map((e) => e.url));
    for (const { url, parts } of entries) {
      const $ = load(...parts);
      expect($('nav.read-next[aria-label]'), url).to.have.lengthOf(1);
      const links = $('.read-next a').map((_, a) => $(a).attr('href')).get();
      expect(links, url).to.not.be.empty;
      expect(links, `${url}: lists itself`).to.not.include(url);
      expect(new Set(links).size, `${url}: repeats a link`).to.equal(links.length);
      for (const link of links) {
        expect(known.has(link), `${url} -> ${link}: an entry`).to.be.true;
        expect(fs.existsSync(sitePath(link, 'index.html')), `${url} -> ${link}: built`).to.be.true;
        expect(isGig(link), `${url} -> ${link}: same collection`).to.equal(isGig(url));
      }
    }
  });

  it('should build hubs for The Datsuns and Meow Nui listing every matching review', function () {
    const datsuns = load('gigs', 'artists', 'the-datsuns', 'index.html');
    expect(datsuns('h1').text()).to.equal('Gigs I have seen by The Datsuns');
    expect(datsuns('.hub-reviews a').map((_, el) => datsuns(el).attr('href')).get()).to.have.members([
      '/posts/gigs/20090218-Datsuns-Underworld-London/',
      '/posts/gigs/20260320-The-Datsuns-San-Fran-Wellington/'
    ]);
    expect(datsuns('.hub-history tbody tr').length, 'Gig History rows').to.be.greaterThan(0);

    const meowNui = load('gigs', 'venues', 'meow-nui', 'index.html');
    const meowReviews = gigFiles.filter((f) => matter(fs.readFileSync(path.join(gigsDir, f), 'utf8')).data.venue === 'Meow Nui');
    expect(meowNui('.hub-reviews li')).to.have.lengthOf(meowReviews.length);
  });

  it('should list hubs in the sitemap and link them from the review page', function () {
    const sitemap = read('sitemap.xml');
    expect(sitemap).to.contain('https://www.adrianparker.com/gigs/artists/the-datsuns/');
    expect(sitemap).to.contain('https://www.adrianparker.com/gigs/venues/meow-nui/');
    const $ = load('posts', 'gigs', '20260320-The-Datsuns-San-Fran-Wellington', 'index.html');
    expect($('.gig-facts a[href="/gigs/artists/the-datsuns/"]').text()).to.equal('The Datsuns');
    expect($('.gig-facts a[href="/gigs/venues/san-fran/"]').text()).to.equal('San Fran');
    // Warm Leather has one review, so no hub, and must not borrow the headliner's.
    expect($('.gig-facts a[href="/gigs/artists/the-datsuns/"]')).to.have.lengthOf(1);
  });
});

describe('Smoke Tests - Wine Cork content and gig dates (#259)', function () {
  this.timeout(30000);

  // No Date row in the facts: it was dropped as a duplicate on
  // 2026-11-01, and the line above the title carries it in a <time> (#254).
  it('should carry the Shihad gig date machine-readably above the title', function () {
    const $ = load('posts', 'gigs', '20250316-Shihad-Meow-Nui-Wellington', 'index.html');
    expect($('.article .entry-meta time').first().attr('datetime')).to.equal('2025-03-16');
  });

  it('should give the Wine Cork post a quick answer and common questions', function () {
    const $ = load(...PHOTO_POST);
    expect($('.quick-answer').text()).to.contain('9 cm');
    expect($('h2').map((_, el) => $(el).text()).get()).to.include('Common questions');
    expect($('h3').length).to.be.at.least(4);
  });

  it('should show and advertise the Wine Cork post\'s modified date', function () {
    const $ = load(...PHOTO_POST);
    expect($('.article .entry-meta').text()).to.contain('Updated');
    expect($('.article .entry-meta time').last().attr('datetime')).to.equal('2026-11-15');
    expect($('meta[property="article:modified_time"]').attr('content')).to.equal('2026-11-15T00:00:00+13:00');
    const $sitemap = cheerio.load(read('sitemap.xml'), { xmlMode: true });
    const entry = $sitemap('url').filter((_, el) => $sitemap(el).find('loc').text().endsWith('/Wine-Cork-Notice-Board-How-To/'));
    expect(entry.find('lastmod').text()).to.equal('2026-11-15');
  });
});
