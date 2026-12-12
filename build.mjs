import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.argv[2] ?? join(root, 'dist'));
const site = 'https://shapemania.vickand.com';
const articles = {
  faqs: ['FAQs', 'Answers about playing Shape Mania, earning rewards and online duels.'],
  support: ['Support & purchase restoration', 'Contact Shape Mania support about gameplay, purchases and your data.'],
  privacy: ['Privacy Policy', 'How Shape Mania handles your information and how to exercise your privacy rights.'],
  terms: ['Terms of Use', 'Terms for the Shape Mania game, the store, purchases and online play.'],
  'delete-account': ['Delete your Shape Mania account', 'Request deletion of your Shape Mania account and associated data.'],
  'request-received': ['Request received', 'Your Shape Mania request was received.'],
  '404': ['Page not found', 'This Shape Mania page could not be found.']
};
const messages = {
  'request-received': '<h1>Request received</h1><p class="lead">We’ll reply to the address you provided.</p><a class="cta" href="/support">Back to support</a>',
  '404': '<h1>Page not found</h1><p class="lead">This page may have moved.</p><a class="cta" href="/">Back to Shape Mania</a>'
};
const articlePattern = /<article id="p-([a-z-]+)"[^>]*>.*?<\/article>/gs;
const escapeHtml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

let source = await readFile(join(root, 'index.html'), 'utf8');
for (const file of ['css/styles.css', 'js/main.js', 'js/requests.js']) {
  const digest = createHash('sha256').update(await readFile(join(root, file))).digest('hex').slice(0, 12);
  source = source.replace('/' + file + '"', '/' + file + '?v=' + digest + '"');
}
const parts = new Map(Array.from(source.matchAll(articlePattern), (match) => [match[1], match[0]]));
const shell = source
  .replace(articlePattern, '')
  .replace(/<main id="main">.*?<\/main>/s, '')
  .replace('<body>', '<body class="is-page" data-document="true">')
  .replace('id="page" class="page" tabindex="-1" hidden', 'id="page" class="page" tabindex="-1"')
  .replace('href="#main"', 'href="#page"')
  .replace(/href="#(top|about|collection|challenge|online)"/g, 'href="/#$1"')
  .replace(/href="#\/(faqs|support|privacy|terms)"/g, 'href="/$1"');
if (!shell.includes('<body class="is-page"') || shell.includes('<main id="main"')) {
  throw new Error('Unable to build the document shell');
}

await mkdir(output, { recursive: true });
await Promise.all(['assets', 'css', 'js', 'app-ads.txt', 'og-image.jpg', 'robots.txt', 'site.webmanifest']
  .map((file) => cp(join(root, file), join(output, file), { recursive: true })));
await writeFile(join(output, 'index.html'), source);
for (const [route, [title, description]] of Object.entries(articles)) {
  const part = parts.get(route);
  if (!part && !messages[route]) throw new Error('Missing content for ' + route);
  const article = part?.replace(/(<article[^>]+) hidden/, '$1') ?? '<article>' + messages[route] + '</article>';
  const pageTitle = escapeHtml(title + ' · Shape Mania');
  let document = shell
    .replace('</div></div></main>', article + '\n</div></div></main>')
    .replace(/href="#\/(faqs|support|privacy|terms)"/g, 'href="/$1"')
    .replace(/<title>.*?<\/title>/, '<title>' + pageTitle + '</title>')
    .replace(/(<meta [^>]+id="(?:mDesc|mOgDesc)" content=")[^"]*/g, '$1' + escapeHtml(description))
    .replace(/(<meta [^>]+id="mOgTitle" content=")[^"]*/, '$1' + pageTitle)
    .replace('content="' + site + '/"', 'content="' + site + '/' + route + '"')
    .replace('href="' + site + '/"', 'href="' + site + '/' + route + '"');
  if (messages[route]) document = document.replace('</head>', '<meta name="robots" content="noindex">\n</head>');
  await writeFile(join(output, route + '.html'), document);
}

const urls = ['', ...Object.keys(articles).filter((route) => !messages[route])]
  .map((route) => '  <url><loc>' + site + '/' + route + '</loc></url>')
  .join('\n');
await writeFile(join(output, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '\n</urlset>\n');
