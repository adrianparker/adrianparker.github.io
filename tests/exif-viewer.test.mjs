/**
 * Behavioural test for the EXIF Viewer's photo preview (#291).
 *
 * The app shows the chosen photo from a blob: URL. Whether that displays
 * depends on the page's Content Security Policy, which only a real browser
 * applies.
 */

import { expect } from 'chai';
import { chromium } from 'playwright';
import { startServer, stopServer } from './utils/http-server.mjs';

// Its own port; see the list in tests/gig-post-setlist.test.mjs.
const PORT = 3011;
const BASE = `http://localhost:${PORT}`;

describe('EXIF Viewer photo preview', function () {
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

  it('displays the chosen photo once its EXIF rows are rendered', async function () {
    const context = await browser.newContext();
    await context.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(`${BASE}/ExifCmdLine/index.html`, { waitUntil: 'load' });

    await page.setInputFiles('#file-input', 'static/img/Adrian-low.jpg');
    await page.waitForFunction(() => /^Rendered \d+ EXIF rows/.test(document.getElementById('status').textContent));

    const img = page.locator('#selected-image-preview img');
    // decode() rejects for an image that was blocked or is broken.
    const width = await img.evaluate(async (el) => {
      await el.decode().catch(() => {});
      return el.naturalWidth;
    });
    expect(width, 'the photo loaded').to.be.above(0);
    await context.close();
  });
});
