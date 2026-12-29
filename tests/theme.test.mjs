/**
 * Behavioural tests for the light/dark theme.
 *
 * The toggle's script is inline in <head> by necessity — it has to run before
 * the stylesheet to avoid a flash of the wrong theme — so it cannot be unit
 * tested. These cover it instead.
 */

import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { startServer, stopServer } from './utils/http-server.mjs';

// Its own port: the visual suite holds 3000 and both run under `npm test`.
const PORT = 3001;
const BASE = `http://localhost:${PORT}`;

const DARK_BG = 'rgb(43, 43, 43)';
const LIGHT_BG = 'rgb(238, 232, 216)';

describe('Theme', function () {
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

  async function open({ colorScheme = 'dark', stored = null, nav = null, javaScriptEnabled = true } = {}) {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 800 },
      colorScheme,
      javaScriptEnabled
    });
    if (stored) {
      await context.addInitScript((value) => {
        try { localStorage.setItem('theme', value); } catch (e) { /* ignore */ }
      }, stored);
    }
    if (nav) await context.addInitScript((value) => localStorage.setItem('appNav', value), nav);
    const page = await context.newPage();
    await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle' });
    return { context, page };
  }

  const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  describe('operating system preference', function () {
    it('follows a dark OS preference when nothing is stored', async function () {
      const { context, page } = await open({ colorScheme: 'dark' });
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).to.be.undefined;
      expect(await bg(page)).to.equal(DARK_BG);
      await context.close();
    });

    it('follows a light OS preference when nothing is stored', async function () {
      const { context, page } = await open({ colorScheme: 'light' });
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).to.be.undefined;
      expect(await bg(page)).to.equal(LIGHT_BG);
      await context.close();
    });
  });

  describe('toggling', function () {
    it('switches from dark to light and back', async function () {
      const { context, page } = await open({ colorScheme: 'dark' });

      expect(await bg(page), 'starts dark').to.equal(DARK_BG);
      await page.click('#theme-toggle');
      expect(await bg(page), 'switched to light').to.equal(LIGHT_BG);
      await page.click('#theme-toggle');
      expect(await bg(page), 'switched back to dark').to.equal(DARK_BG);

      await context.close();
    });

    it('overrides the OS preference in both directions', async function () {
      const { context, page } = await open({ colorScheme: 'light' });
      await page.click('#theme-toggle');
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).to.equal('dark');
      expect(await bg(page)).to.equal(DARK_BG);
      await context.close();
    });

    it('describes the theme you will get, not the one you are in', async function () {
      const { context, page } = await open({ colorScheme: 'dark' });
      const read = () => page.evaluate(() => ({
        label: document.querySelector('.theme-toggle-label').textContent.trim(),
        aria: document.getElementById('theme-toggle').getAttribute('aria-label')
      }));

      expect(await read()).to.deep.equal({ label: 'Light', aria: 'Switch to light theme' });
      await page.click('#theme-toggle');
      expect(await read()).to.deep.equal({ label: 'Dark', aria: 'Switch to dark theme' });

      await context.close();
    });
  });

  describe('persistence', function () {
    it('survives a reload', async function () {
      const { context, page } = await open({ colorScheme: 'dark' });
      await page.click('#theme-toggle');
      await page.reload({ waitUntil: 'networkidle' });
      expect(await bg(page)).to.equal(LIGHT_BG);
      await context.close();
    });

    it('applies a stored preference over the OS preference', async function () {
      const { context, page } = await open({ colorScheme: 'dark', stored: 'light' });
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).to.equal('light');
      expect(await bg(page)).to.equal(LIGHT_BG);
      await context.close();
    });
  });

  describe('no flash of the wrong theme', function () {
    it('runs the theme script before the stylesheet', async function () {
      // Structural guarantee: if the stylesheet were parsed first the page
      // would paint in the OS theme and then snap to the stored one.
      const html = fs.readFileSync(
        path.join(process.cwd(), '_site', 'index.html'),
        'utf8'
      );
      const script = html.indexOf('localStorage.getItem(\'theme\')');
      const stylesheet = html.indexOf('/index.css');

      expect(script, 'inline theme script present').to.be.greaterThan(-1);
      expect(stylesheet, 'stylesheet link present').to.be.greaterThan(-1);
      expect(script, 'theme script precedes the stylesheet').to.be.lessThan(stylesheet);
    });

    it('has the theme applied before the first paint', async function () {
      const context = await browser.newContext({
        viewport: { width: 1200, height: 800 },
        colorScheme: 'dark'
      });
      await context.addInitScript(() => {
        try { localStorage.setItem('theme', 'light'); } catch (e) { /* ignore */ }
      });
      const page = await context.newPage();

      // Sample as early as the document is available, well before load.
      await page.goto(`${BASE}/index.html`, { waitUntil: 'commit' });
      const early = await page.evaluate(() => ({
        readyState: document.readyState,
        theme: document.documentElement.dataset.theme
      }));

      expect(early.theme, `theme already set at readyState=${early.readyState}`).to.equal('light');
      await context.close();
    });
  });

  describe('without JavaScript', function () {
    it('hides the toggle rather than offering a dead control', async function () {
      const { context, page } = await open({ javaScriptEnabled: false });
      const display = await page.$eval('#theme-toggle', (el) => getComputedStyle(el).display);
      expect(display).to.equal('none');
      await context.close();
    });

    it('still renders a usable site', async function () {
      const { context, page } = await open({ javaScriptEnabled: false });
      expect(await bg(page), 'falls back to the OS preference').to.equal(DARK_BG);
      const sections = await page.$$eval('.sidebar-section',
        (links) => links.filter((a) => a.getClientRects().length > 0).length);
      expect(sections, 'sections offered').to.equal(5);
      await context.close();
    });
  });

  describe('icons follow the theme', function () {
    it('draws the sidebar icons in their link\'s colour in both themes', async function () {
      for (const [scheme, expected] of [['dark', 'rgb(204, 204, 204)'], ['light', 'rgb(30, 42, 58)']]) {
        // Collapsed, which is where the icons are shown.
        const { context, page } = await open({ colorScheme: scheme, nav: 'collapsed' });
        const colours = await page.evaluate(() => ({
          icons: [...document.querySelectorAll('.sidebar-icon')].map((svg) => ({
            stroke: getComputedStyle(svg).stroke,
            link: getComputedStyle(svg.closest('a')).color,
            current: svg.closest('a').hasAttribute('aria-current')
          })),
          toggle: getComputedStyle(document.querySelector('.theme-toggle-icon')).backgroundColor
        }));
        expect(colours.icons.length, `${scheme}: icons`).to.be.at.least(5);
        colours.icons.forEach(({ stroke, link, current }) => {
          expect(stroke, `${scheme}: currentColor`).to.equal(link);
          if (!current) expect(stroke, `${scheme}: text token`).to.equal(expected);
        });
        expect(colours.toggle, `${scheme} theme icon`).to.equal(expected);
        await context.close();
      }
    });

    it('masks the theme icon rather than relying on baked-in colour', async function () {
      const { context, page } = await open();
      const mask = await page.$eval('.theme-toggle-icon', (el) => getComputedStyle(el).maskImage);
      expect(mask).to.not.equal('none');
      await context.close();
    });
  });

  /*
    The sidebar's sections, links, counts and buttons. Expanded they are text,
    so 4.5:1; collapsed they are icons alone, so 3:1, the WCAG minimum for UI
    components. Measured against the body's top colour, which is what sits
    behind the sidebar at the top of the page. About has the Email updates
    link, and a section of its own marked current.
  */
  describe('sidebar controls and rail', function () {
    it('keeps the sidebar readable in both themes', async function () {
      for (const scheme of ['dark', 'light']) {
        for (const [nav, minimum, selector] of [
          ['expanded', 4.5, '.sidebar-name, .sidebar-label, .sidebar-count, .sidebar-links a, .sidebar .theme-toggle'],
          ['collapsed', 3, '.sidebar-icon, .sidebar .theme-toggle, .sidebar-collapse-chevron']
        ]) {
          const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, colorScheme: scheme });
          await context.addInitScript((value) => localStorage.setItem('appNav', value), nav);
          const page = await context.newPage();
          await page.goto(`${BASE}/about/index.html`, { waitUntil: 'networkidle' });
          const result = await page.evaluate((list) => {
            const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
            const lum = (c) => {
              const [r, g, b] = rgb(c).map((v) => {
                const s = v / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const ratio = (a, b) => {
              const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
              return (hi + 0.05) / (lo + 0.05);
            };
            const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg-top').trim();
            const probe = document.createElement('div');
            probe.style.color = bg;
            document.body.appendChild(probe);
            const bgRgb = getComputedStyle(probe).color;
            probe.remove();
            const shown = (el) => el.getClientRects().length > 0;
            return [...document.querySelectorAll(list)]
              .filter(shown)
              .map((el) => ({ el: el.getAttribute('class') || el.textContent.trim(), ratio: ratio(getComputedStyle(el).color, bgRgb) }));
          }, selector);
          expect(result.length, `${scheme} ${nav}: controls shown`).to.be.greaterThan(5);
          result.forEach(({ el, ratio }) => {
            expect(ratio, `${scheme} ${nav}: ${el}`).to.be.at.least(minimum);
          });
          await context.close();
        }
      }
    });
  });

  /*
    The palette's own promise: 4.5:1 for everything a reader reads, measured
    on real elements against what is painted behind them, in both themes.
  */
  describe('contrast', function () {
    const measure = (page, selectors) => page.evaluate((list) => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const lum = (channels) => {
        const [r, g, b] = channels.slice(0, 3).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      // The nearest opaque background, with any translucent ones in front of
      // it blended in: the light theme's --color-rule is translucent.
      const behind = (el) => {
        const [r, g, b, alpha = 1] = rgb(getComputedStyle(el).backgroundColor);
        if (alpha === 1) return [r, g, b];
        const under = behind(el.parentElement);
        return [r, g, b].map((v, i) => v * alpha + under[i] * (1 - alpha));
      };
      return Object.fromEntries(list.map((selector) => {
        const el = document.querySelector(selector);
        const [hi, lo] = [lum(rgb(getComputedStyle(el).color)), lum(behind(el))].sort((a, b) => b - a);
        return [selector, (hi + 0.05) / (lo + 0.05)];
      }));
    }, selectors);

    const PAGES = {
      'index.html': ['.entry-meta', '.entry-place', '.entry-summary', '.entry-tag', '.pager-range', '.pager a[aria-current]'],
      'posts/gigs/20261029-Mudhoney-Meow-Nui-Wellington/index.html': [
        '.prose > p:not([class])', '.article h1', '.entry-meta', '.slideshow-caption',
        '.entry-tag', '.gig-facts dt', '.setlist-chip', '.read-next time',
        '.privacy-notice-text', '.subscribe_button', '.gig-setlist-modal .setlist-modal-label'
      ],
      'Gig-History/index.html': [
        '.gig-history-app .count', '.gig-history-app tbody td', '.gig-history-app thead th',
        // The pills, on a plain row and on a striped one.
        '#tbody tr:nth-child(odd) .cat-tag', '#tbody tr:nth-child(even) .cat-tag',
        '#tbody tr:nth-child(odd) .setlist-chip', '#tbody tr:nth-child(even) .setlist-chip'
      ],
      'exif-viewer/index.html': ['.shell .drop-zone', '.shell .control-group']
    };

    for (const scheme of ['dark', 'light']) {
      for (const [url, selectors] of Object.entries(PAGES)) {
        it(`keeps text readable on ${url.split('/index')[0]} in ${scheme}`, async function () {
          const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, colorScheme: scheme });
          const page = await context.newPage();
          await page.goto(`${BASE}/${url}`, { waitUntil: 'networkidle' });
          for (const [selector, ratio] of Object.entries(await measure(page, selectors))) {
            expect(ratio, selector).to.be.at.least(4.5);
          }
          await context.close();
        });
      }
    }
  });

  /*
    Site Stats brings its own tokens (--color-strong, --color-subtle,
    --color-surface). Small text has to stay at 4.5:1 against the surface it
    actually sits on, in both themes.
  */
  describe('Site Stats', function () {
    it('keeps small text readable in both themes', async function () {
      for (const scheme of ['dark', 'light']) {
        const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, colorScheme: scheme });
        const page = await context.newPage();
        await page.goto(`${BASE}/Site-Stats/index.html`, { waitUntil: 'networkidle' });
        const ratios = await page.evaluate(() => {
          const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
          const lum = (c) => {
            const [r, g, b] = rgb(c).map((v) => {
              const s = v / 255;
              return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const ratio = (a, b) => {
            const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
            return (hi + 0.05) / (lo + 0.05);
          };
          const colour = (sel) => getComputedStyle(document.querySelector(sel)).color;
          const surface = getComputedStyle(document.querySelector('.site-stats .ss-card')).backgroundColor;
          const page = getComputedStyle(document.documentElement).getPropertyValue('--color-bg-bottom').trim();
          const probe = document.createElement('div');
          probe.style.color = page;
          document.body.append(probe);
          const pageBg = getComputedStyle(probe).color;
          return {
            'meta on page': ratio(colour('.app-meta'), pageBg),
            'text on page': ratio(colour('.ss-intro'), pageBg),
            'note on card': ratio(colour('.ss-card .ss-note'), surface),
            'tile note on card': ratio(colour('.ss-tile-note'), surface)
          };
        });
        Object.entries(ratios).forEach(([name, value]) => {
          expect(value, `${scheme}: ${name}`).to.be.at.least(4.5);
        });
        await context.close();
      }
    });
  });
});
