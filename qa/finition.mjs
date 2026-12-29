// Régression ciblée de la finition : à exécuter contre _site après npm run build.
// BASE_URL=http://localhost:8092 PLAYWRIGHT_EXECUTABLE_PATH=... node qa/finition.mjs
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = process.env.BASE_URL || 'http://localhost:8092';
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
const checks = [];
const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log('✓ ' + name); };
// Hermetic tests: keep the production S2 favicons but avoid dependence on Google's availability.
const icon = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0PYAAAAASUVORK5CYII=', 'base64');
const newContext = async (options) => {
  const context = await browser.newContext(options);
  await context.route(/^https:\/\/www\.google\.com\/s2\/favicons\?/, r =>
    r.fulfill({ contentType: 'image/png', body: icon }));
  return context;
};
try {
  const context = await newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference', acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  check('16 éléments explicitement animés', await page.locator('[data-motion]').count() === 16);
  check('aucune animation ajoutée au H1', await page.locator('h1').evaluate(e => e.getAnimations().length === 0));
  const css = await page.locator('link[rel="stylesheet"]').getAttribute('href');
  const js = await page.locator('script[src]').getAttribute('src');
  check('assets avec empreintes', /^\/dist\/styles\.[a-f0-9]{12}\.css$/.test(css) && /^\/dist\/script\.[a-f0-9]{12}\.js$/.test(js));
  const contrast = await page.locator('.btn-primary:visible').first().evaluate(el => {
    const lum = value => {
      const channels = value.match(/[\d.]+/g).slice(0,3).map(Number).map(v => v/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
      return channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
    };
    const style = getComputedStyle(el);
    const [a,b] = [lum(style.color),lum(style.backgroundColor)].sort((x,y)=>x-y);
    return (b+.05)/(a+.05);
  });
  check('contraste texte des CTA ≥ 4,5:1', contrast >= 4.5);

  const card = page.locator('#approche [data-motion]').first();
  await card.scrollIntoViewIfNeeded();
  await card.waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#approche [data-motion]').classList.contains('motion-entered'));
  check('la carte est animée à sa première entrée', await card.evaluate(e => e.classList.contains('motion-entered')));
  await page.waitForTimeout(500);
  check('animation terminée, contenu lisible', await card.evaluate(e => getComputedStyle(e).opacity === '1' && e.getAnimations().length === 0));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior:'instant' }));
  await card.scrollIntoViewIfNeeded();
  check('pas de seconde animation', await card.evaluate(e => e.getAnimations().length === 0));

  const links = page.locator('#nav-menu-home a[href^="#"]');
  const navBefore = await links.evaluateAll(xs => xs.map(x => x.getBoundingClientRect().width));
  await page.locator('#offres').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#nav-menu-home a[href="#offres"]').getAttribute('aria-current') === 'location');
  const navAfter = await links.evaluateAll(xs => xs.map(x => x.getBoundingClientRect().width));
  check('repère de navigation sans déplacement', navBefore.every((n,i) => Math.abs(n-navAfter[i]) < .1));
  check('un seul repère aria-current', await page.locator('#nav-menu-home [aria-current="location"]').count() === 1);

  const ebook = page.locator('[data-ebook-download]');
  const epubUrl = await ebook.getAttribute('href');
  check('EPUB directement adressable', /archipel\.[a-f0-9]{12}\.epub$/.test(epubUrl));
  const download = page.waitForEvent('download');
  await ebook.click();
  const file = await download;
  const bytes = readFileSync(await file.path());
  check('nom et intégrité minimale EPUB', file.suggestedFilename() === 'Le_livre_des_archipels_Fabrice_Liut.epub' && bytes.subarray(0,4).toString('hex') === '504b0304' && bytes.length > 1000);
  check('aucun fragment texte chargé par le navigateur', !requests.some(u => /archipel-ebook\/\d+\.txt/.test(u)));
  check('source PDF/EPUB Notion toujours accessible', await page.locator('.book-card--archipel .book-card-meta[href^="https://app.notion.com/"]').count() === 1);
  await page.goto(base + '/comment-ca-se-passe/', { waitUntil:'networkidle' });
  check('même version CSS/JS sur la page 45 min', await page.locator('link[rel="stylesheet"]').getAttribute('href') === css && await page.locator('script[src]').getAttribute('src') === js);
  check('pas d’erreur JavaScript ni console (favicons isolés)', errors.length === 0);

  const reduce = await newContext({ viewport: { width: 390, height: 844 }, reducedMotion:'reduce' });
  const reducedPage = await reduce.newPage();
  await reducedPage.goto(base + '/', { waitUntil:'networkidle' });
  await reducedPage.locator('#approche [data-motion]').first().scrollIntoViewIfNeeded();
  check('mouvement réduit : aucun reveal déclenché', await reducedPage.locator('.motion-entered').count() === 0);
  for (const width of [320,390,768,1280]) {
    await reducedPage.setViewportSize({width,height:844});
    check(`pas de débordement horizontal ${width}px`, await reducedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  const nojs = await newContext({ javaScriptEnabled:false, viewport:{ width:390, height:844 } });
  const nojsPage = await nojs.newPage();
  await nojsPage.goto(base + '/', { waitUntil:'load' });
  check('sans JS : cartes et lien de téléchargement accessibles', await nojsPage.locator('[data-motion]').first().isVisible() && await nojsPage.locator('[data-ebook-download]').isVisible());
  console.log(`=== FINITION : ${checks.length}/${checks.length} OK ===`);
  await context.close(); await reduce.close(); await nojs.close();
} finally { await browser.close(); }
