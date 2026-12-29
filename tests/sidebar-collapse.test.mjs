/**
 * Behavioural tests for the site sidebar: the collapse to an icon rail, the
 * pinned position, and what each width shows of it.
 *
 * Every desktop page, content and app alike, uses the same sidebar, so the
 * collapse is checked on one of each. The state lives in localStorage.appNav
 * and is applied to <html data-app-nav> by the inline script in head.njk.
 */

import { expect } from 'chai';
import { chromium } from 'playwright';
import { startServer, stopServer } from './utils/http-server.mjs';

// Its own port: see the other suites' PORT constants for what is taken.
const PORT = 3012;
const BASE = `http://localhost:${PORT}`;

const POST = '/posts/gigs/20261029-Mudhoney-Meow-Nui-Wellington/index.html';
const APP = '/Gig-History/index.html';
const ABOUT = '/about/index.html';
const SECTIONS = ['All writing', 'Posts', 'Gigs', 'Apps', 'About'];
const EMAIL = '.sidebar a[href="/email-updates/"]';

describe('Sidebar', function () {
  this.timeout(60000);

  let browser;

  before(async function () {
    await startServer(PORT);
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  });

  after(async function () {
    if (browser) await browser.close();
    await stopServer();
  });

  async function open(path, { width = 1200, height = 800, stored = null, javaScriptEnabled = true } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled });
    if (stored) {
      // Only when nothing is stored yet, so a click survives a reload.
      await context.addInitScript((value) => {
        try {
          if (!localStorage.getItem('appNav')) localStorage.setItem('appNav', value);
        } catch (e) { /* ignore */ }
      }, stored);
    }
    const page = await context.newPage();
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    return { context, page };
  }

  /** Rendered boxes of every match; a hidden element is 0 by 0. */
  const boxes = (page, selector) => page.$$eval(selector, (els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { width: r.width, height: r.height, top: r.top, bottom: r.bottom };
  }));
  const shown = async (page, selector) => (await boxes(page, selector)).filter((b) => b.width > 0 && b.height > 0).length;

  const state = (page) => page.evaluate(() => ({
    attr: document.documentElement.dataset.appNav,
    stored: localStorage.getItem('appNav')
  }));

  const portraitWidth = async (page) => (await boxes(page, '.sidebar-portrait img'))[0].width;

  const current = (page) => page.$$eval('.sidebar-section[aria-current]',
    (links) => links.map((a) => [a.title, a.getAttribute('aria-current')]));

  [['a post page', POST], ['an app page', APP]].forEach(([label, path]) => {
    describe(`on ${label}`, function () {
      it('collapses to the rail, remembers it, and expands again', async function () {
        const { context, page } = await open(path);

        const expectExpanded = async () => {
          expect(await portraitWidth(page), 'expanded portrait').to.equal(192);
          const [name] = await boxes(page, '.sidebar-name');
          expect(name.width, 'name as wide as the portrait').to.be.closeTo(192, 1);
          expect(await shown(page, '.sidebar-label'), 'labels').to.be.at.least(SECTIONS.length + 1);
          expect(await shown(page, '.sidebar-icon'), 'icons').to.equal(0);
        };
        await expectExpanded();
        expect(await page.getAttribute('#sidebar-collapse', 'aria-expanded')).to.equal('true');

        await page.click('#sidebar-collapse');

        expect(await state(page)).to.deep.equal({ attr: 'collapsed', stored: 'collapsed' });
        expect(await portraitWidth(page), 'rail portrait').to.equal(48);
        expect(await shown(page, '.sidebar-name, .sidebar-count, .sidebar-label, .sidebar .theme-toggle-label'), 'text hidden').to.equal(0);
        expect(await shown(page, '.sidebar-links li:not(.sidebar-email)'), 'external links hidden').to.equal(0);
        expect(await shown(page, '.sidebar-section .sidebar-icon'), 'section icons').to.equal(SECTIONS.length);
        expect(await page.getAttribute('#sidebar-collapse', 'aria-expanded')).to.equal('false');
        expect(await page.getAttribute('#sidebar-collapse', 'aria-label')).to.equal('Expand navigation');

        await page.reload({ waitUntil: 'networkidle' });
        expect((await state(page)).attr, 'survives a reload').to.equal('collapsed');
        expect(await portraitWidth(page)).to.equal(48);

        await page.click('#sidebar-collapse');
        expect(await state(page)).to.deep.equal({ attr: 'expanded', stored: 'expanded' });
        await expectExpanded();
        await context.close();
      });
    });
  });

  it('follows the reader from a post page to an app page', async function () {
    const { context, page } = await open(POST);
    await page.click('#sidebar-collapse');
    await page.goto(`${BASE}${APP}`, { waitUntil: 'networkidle' });
    expect((await state(page)).attr).to.equal('collapsed');
    expect(await portraitWidth(page)).to.equal(48);
    await context.close();
  });

  it('names every section in the rail, on screen reader and hover alike', async function () {
    const { context, page } = await open(APP, { stored: 'collapsed' });
    const links = await page.$$eval('.sidebar-section',
      (els) => els.map((a) => [a.title, a.getAttribute('aria-label')]));
    expect(links.map(([title]) => title)).to.deep.equal(SECTIONS);
    links.forEach(([title, name]) => expect(name, title).to.match(new RegExp(`^${title}(, \\d+ \\w+)?$`)));
    await context.close();
  });

  it('gives every rail control a big enough target', async function () {
    const { context, page } = await open(ABOUT, { stored: 'collapsed' });
    const links = await boxes(page, '.sidebar-section, .sidebar-email a');
    expect(links).to.have.lengthOf(SECTIONS.length + 1);
    links.forEach(({ width, height }) => {
      expect(width).to.be.at.least(48);
      expect(height).to.be.at.least(42);
    });
    const buttons = await boxes(page, '.sidebar .theme-toggle, #sidebar-collapse');
    expect(buttons.map((b) => [b.width, b.height])).to.deep.equal([[48, 48], [48, 48]]);
    await context.close();
  });

  describe('current section', function () {
    [
      ['a gig page', POST, [['Gigs', 'true']]],
      ['a venue page', '/gigs/venues/meow-nui/', [['Gigs', 'true']]],
      ['the gigs index', '/gigs/', [['Gigs', 'page']]],
      ['page 2 of All writing', '/page/2/', [['All writing', 'true']]],
      ['page 2 of the gigs index', '/gigs/page/2/', [['Gigs', 'true']]],
      ['the 404 page', '/404.html', []]
    ].forEach(([label, path, expected]) => {
      it(`is right on ${label}`, async function () {
        const { context, page } = await open(path);
        expect(await current(page)).to.deep.equal(expected);
        await context.close();
      });
    });
  });

  describe('pinned', function () {
    const scrollTo = (page, fraction) => page.evaluate(async (f) => {
      window.scrollTo(0, (document.documentElement.scrollHeight - window.innerHeight) * f);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, fraction);

    async function portraitTops(page) {
      const tops = [];
      for (const fraction of [0, 0.5, 1]) {
        await scrollTo(page, fraction);
        tops.push((await boxes(page, '.sidebar-portrait img'))[0].top);
      }
      return tops;
    }

    [['/apps/', 'a short page'], ['/404.html', 'the 404'], [POST, 'a long page'], [APP, 'an app page']].forEach(([path, label]) => {
      it(`keeps the portrait still on ${label}, expanded and collapsed`, async function () {
        for (const stored of ['expanded', 'collapsed']) {
          const { context, page } = await open(path, { width: 1280, stored });
          const [start, ...rest] = await portraitTops(page);
          rest.forEach((top) => expect(top, `${path} ${stored}`).to.be.closeTo(start, 0.5));
          await context.close();
        }
      });
    });

    it('scrolls by itself in a window too short for all of it', async function () {
      const { context, page } = await open(POST, { width: 1280, height: 600 });
      const sizes = await page.$eval('.sidebar', (el) => [el.scrollHeight, el.clientHeight]);
      expect(sizes[0], 'sidebar overflows').to.be.greaterThan(sizes[1]);

      const [start, ...rest] = await portraitTops(page);
      rest.forEach((top) => expect(top).to.be.closeTo(start, 0.5));

      await scrollTo(page, 0);
      expect((await boxes(page, '#sidebar-collapse'))[0].bottom, 'Collapse below the fold').to.be.greaterThan(600);
      await page.$eval('.sidebar', (el) => { el.scrollTop = el.scrollHeight; });
      expect((await boxes(page, '#sidebar-collapse'))[0].bottom, 'Collapse scrolled into view').to.be.at.most(600);
      await context.close();
    });
  });

  it('never makes the page scroll sideways', async function () {
    const paths = [
      '/', POST, ABOUT, '/gigs/venues/meow-nui/', '/posts/Last-Ever-Last-Ever/', '/404.html',
      APP, '/exif-viewer/', '/Site-Stats/'
    ];
    for (const width of [320, 768, 1280]) {
      const { context, page } = await open('/', { width });
      for (const path of paths) {
        await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `${path} at ${width}px`).to.be.at.most(0);
      }
      await context.close();
    }
  });

  // The rail keeps one of the sidebar's links, as an envelope; phones have
  // the footer's copy instead.
  describe('Email updates link', function () {
    it('stays in the rail on a page without the form', async function () {
      for (const path of [ABOUT, APP]) {
        const { context, page } = await open(path, { stored: 'collapsed' });
        expect(await shown(page, EMAIL), path).to.equal(1);
        await context.close();
      }
    });

    it('is not offered on a gig page, which has the form', async function () {
      const { context, page } = await open(POST, { stored: 'collapsed' });
      expect(await page.$$(EMAIL)).to.have.lengthOf(0);
      await context.close();
    });

    it('leaves the footer links to phones, expanded and collapsed', async function () {
      for (const stored of ['expanded', 'collapsed']) {
        for (const path of [ABOUT, APP, POST]) {
          const { context, page } = await open(path, { stored });
          expect(await shown(page, '.site-footer-externals'), `${path} ${stored}`).to.equal(0);
          await context.close();
        }
      }
    });

    it('is in the footer on a phone, app pages included', async function () {
      for (const path of [ABOUT, APP]) {
        const { context, page } = await open(path, { width: 390 });
        expect(await shown(page, '.site-footer-list a[href="/email-updates/"]'), path).to.equal(1);
        await context.close();
      }
    });
  });

  describe('below the breakpoint', function () {
    it('ignores a stored collapse on a post page', async function () {
      const { context, page } = await open(POST, { width: 390, stored: 'collapsed' });
      expect(await shown(page, '#sidebar-collapse'), 'no collapse button').to.equal(0);
      expect(await shown(page, '.sidebar-icon'), 'no rail icons').to.equal(0);
      expect(await shown(page, '.sidebar-section .sidebar-label'), 'section names').to.equal(SECTIONS.length);
      expect(await shown(page, '.sidebar-name'), 'site name').to.equal(1);
      expect(await portraitWidth(page), 'header portrait').to.equal(44);
      const [header] = await boxes(page, '.sidebar');
      expect(header.width, 'full-width header').to.equal(350);
      await context.close();
    });

    it('hides the sidebar on an app page, leaving the app bar', async function () {
      const { context, page } = await open(APP, { width: 390, stored: 'collapsed' });
      expect(await shown(page, '.sidebar'), 'sidebar hidden').to.equal(0);
      expect(await shown(page, '.app-nav-bar'), 'app bar shown').to.equal(1);
      await context.close();
    });

    it('swaps the header portrait for About\'s own', async function () {
      for (const [width, own, header] of [[390, 1, 0], [1200, 0, 1]]) {
        const { context, page } = await open(ABOUT, { width });
        expect(await shown(page, '.about-portrait'), `About's portrait at ${width}px`).to.equal(own);
        expect(await shown(page, '.sidebar-portrait img'), `sidebar portrait at ${width}px`).to.equal(header);
        await context.close();
      }
    });
  });

  describe('without JavaScript', function () {
    it('offers no collapse or theme button', async function () {
      const { context, page } = await open(POST, { javaScriptEnabled: false });
      expect(await shown(page, '#sidebar-collapse, .sidebar .theme-toggle')).to.equal(0);
      expect(await shown(page, '.sidebar-section .sidebar-label'), 'expanded sections').to.equal(SECTIONS.length);
      expect(await portraitWidth(page)).to.equal(192);
      await context.close();
    });
  });
});
