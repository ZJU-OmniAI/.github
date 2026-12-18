#!/usr/bin/env node
// Capture the top of each media article as a phone screenshot for the News cards.
//
//   node tools/capture_news_shots.cjs /path/to/node_modules/playwright [id ...]
//
// Saves profile/assets/news/shots/<id>.jpg (iPhone 13 viewport, 3x, cropped from
// the article title down). Pages that answer with a verification screen are
// skipped and reported; never script around a verification. Capture those by
// hand in a normal browser (top of the article, phone width) and save the image
// under the same name, at least 880 px wide. A `shot_url` in profile/news.json
// overrides the article URL (for example a WeChat copy of a page with pop-ups).
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require(process.argv[2]);

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'profile', 'assets', 'news', 'shots');
const only = new Set(process.argv.slice(3));
const media = JSON.parse(fs.readFileSync(path.join(root, 'profile', 'news.json'), 'utf8')).media;
const W = 390, H = Math.round(390 * 300 / 440);

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-CN' });
  for (const m of media) {
    if (only.size && !only.has(m.id)) continue;
    const page = await ctx.newPage();
    try {
      await page.goto(m.shot_url || m.url, { waitUntil: 'networkidle', timeout: 45000 });
    } catch (e) { /* slow trackers; the article is usually there */ }
    await page.waitForTimeout(2000);
    const body = await page.evaluate(() => document.body.innerText.slice(0, 400));
    if (/环境异常|完成验证|验证码|captcha/i.test(body)) {
      console.log(`${m.id}: verification page, skipped (capture by hand)`);
      await page.close();
      continue;
    }
    await page.evaluate(() => document.querySelectorAll('img[data-src]').forEach(i => {
      if (!i.src || i.src.startsWith('data:')) i.src = i.getAttribute('data-src');
    }));
    await page.waitForTimeout(2000);
    const top = await page.evaluate(() => {
      const t = document.querySelector('#activity-name, h1');
      return t ? t.getBoundingClientRect().top + window.scrollY : 0;
    });
    const y = Math.max(0, Math.round(top - 18));
    await page.screenshot({ path: path.join(outDir, `${m.id}.jpg`), type: 'jpeg', quality: 88, fullPage: true,
                            clip: { x: 0, y, width: W, height: H } });
    console.log(`${m.id}: saved (title at ${Math.round(top)} px)`);
    await page.close();
  }
  await browser.close();
})();
