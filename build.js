const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

const OUT = '_site';
const FILES = [
  'index.html',
  '404.html',
  'script.js',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'manifest.webmanifest',
  '_headers',
  'logo-liut.webp',
  'logo-liut-192.svg',
  'logo-liut-512.svg',
  'profile-avatar-2027.jpg',
  'og-image.jpg',
];

// Clean & create output dir
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'dist'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });

// Copy static files
for (const f of FILES) {
  fs.copyFileSync(f, path.join(OUT, f));
}

// Copy folders (book visuals, ebook, meeting page)
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}
copyDir(path.join('assets', 'books'), path.join(OUT, 'assets', 'books'));
copyDir('comment-ca-se-passe', path.join(OUT, 'comment-ca-se-passe'));

// Asset fingerprints: both public pages and 404 always reference identical bytes.
// Keep the two legacy paths for HTML cached by visitors before this deploy.
fs.copyFileSync('dist/styles.css', path.join(OUT, 'dist', 'styles.css'));
function fingerprint(bytes) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}
function copyHashed(src, base, extension) {
  const bytes = fs.readFileSync(src);
  const rel = `dist/${base}.${fingerprint(bytes)}.${extension}`;
  fs.writeFileSync(path.join(OUT, rel), bytes);
  return '/' + rel;
}
const cssUrl = copyHashed('dist/styles.css', 'styles', 'css');
const jsUrl = copyHashed('script.js', 'script', 'js');

// Reconstitute the validated EPUB at build time instead of making 45 browser
// requests and decoding base64 on a visitor's device. Keep the existing source
// fragments and deployed backwards-compatible URLs, so older open tabs work.
const ebookDir = 'assets/books/archipel-ebook';
const manifest = JSON.parse(fs.readFileSync(path.join(ebookDir, 'manifest.json'), 'utf8'));
if (!Number.isSafeInteger(manifest.chunks) || manifest.chunks < 1 ||
    !/^[a-zA-Z0-9_-]*$/.test(manifest.prefix ?? '') ||
    !/^[a-zA-Z0-9_-]+\.epub$/.test(manifest.filename ?? '') ||
    manifest.type !== 'application/epub+zip') {
  throw new Error('Invalid ebook manifest');
}
const base64 = Array.from({ length: manifest.chunks }, (_, i) =>
  fs.readFileSync(path.join(ebookDir, `${manifest.prefix ?? ''}${String(i).padStart(2, '0')}.txt`), 'utf8').trim()
).join('');
const epub = Buffer.from(base64, 'base64');
if (epub.toString('base64') !== base64 || epub.subarray(0, 4).toString('hex') !== '504b0304') {
  throw new Error('Invalid ebook source');
}
const epubUrl = `/${ebookDir}/archipel.${fingerprint(epub)}.epub`;
fs.writeFileSync(path.join(OUT, epubUrl.slice(1)), epub);

// Rewrite generated HTML only. The source remains usable in local dev mode.
for (const relativePath of ['index.html', 'comment-ca-se-passe/index.html', '404.html']) {
  const outputPath = path.join(OUT, relativePath);
  let html = fs.readFileSync(outputPath, 'utf8');
  html = html.replace(/(["'])\/dist\/styles\.css(?:\?v=[^"']*)?\1/g, (_, quote) => quote + cssUrl + quote);
  html = html.replace(/(["'])\/script\.js(?:\?v=[^"']*)?\1/g, (_, quote) => quote + jsUrl + quote);
  if (relativePath === 'index.html') {
    const marker = /(<a href=")[^"]+(" class="book-card-cta" data-ebook-download)(?= title=)/g;
    if ([...html.matchAll(marker)].length !== 1) throw new Error('Expected exactly one ebook download link');
    html = html.replace(marker, (_, prefix, suffix) => prefix + epubUrl + suffix + ` download="${manifest.filename}"`);
  }
  fs.writeFileSync(outputPath, html);
}

// Copy fonts
const fontFiles = fs.readdirSync('fonts').filter(f => f.endsWith('.woff2'));
for (const f of fontFiles) {
  fs.copyFileSync(path.join('fonts', f), path.join(OUT, 'fonts', f));
}

console.log(`Built ${OUT}/ (${FILES.length} files, ${fontFiles.length} fonts, assets & pages)`);
