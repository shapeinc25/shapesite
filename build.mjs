import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseFragment, serialize } from 'parse5';
import { renderLegal } from './legal.mjs';
import { translations } from './translations.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.argv[2] ?? join(root, 'dist'));
const site = 'https://shapemania.vickand.com';
const languages = {
  en: { code: 'EN', locale: 'en_US', lang_aria: 'Language: English', menu_open: 'Open menu', menu_close: 'Close menu' },
  uk: { code: 'UA', locale: 'uk_UA', ...translations.uk },
  ru: { code: 'RU', locale: 'ru_RU', ...translations.ru }
};
const pages = {
  '': {
    en: ['Shape Mania | Falling-Shape Puzzle & Online 1v1 Duels', 'Sort falling shapes, rescue mascots and take on friends in live 1v1 duels. Play Shape Mania free on iPhone or Android.'],
    uk: ['Shape Mania | Аркадна головоломка та онлайн-дуелі 1 на 1', translations.uk.desc],
    ru: ['Shape Mania | Аркадная головоломка и онлайн-дуэли 1 на 1', translations.ru.desc]
  },
  faqs: {
    en: ['Shape Mania FAQs | Boosters, Rewards & Online Duels', 'Answers about boosters, keys, diamonds, mascots, saving progress and how to play online duels in Shape Mania.'],
    uk: ['Запитання про Shape Mania | Бустери, нагороди й дуелі', 'Як працюють бустери, ключі та діаманти, як зберегти прогрес і зіграти в онлайн-дуель у Shape Mania.'],
    ru: ['Вопросы о Shape Mania | Бустеры, награды и дуэли', 'Как работают бустеры, ключи и алмазы, как сохранить прогресс и сыграть онлайн-дуэль в Shape Mania.']
  },
  support: {
    en: ['Shape Mania Support | Purchases, Progress & Account Help', 'Restore a purchase, report a progress or duel issue, manage subscriptions or contact the Shape Mania support team.'],
    uk: ['Підтримка Shape Mania | Покупки, прогрес і акаунт', 'Як відновити покупку, повідомити про проблеми з прогресом чи дуелями, керувати підпискою та звернутися в підтримку Shape Mania.'],
    ru: ['Поддержка Shape Mania | Покупки, прогресс и аккаунт', 'Как восстановить покупку, сообщить о проблеме с прогрессом или дуэлью, управлять подпиской и связаться с поддержкой Shape Mania.']
  },
  'delete-account': {
    en: ['Delete Your Shape Mania Account', 'Request deletion of your Shape Mania account and associated data, even if you have uninstalled the game.'],
    uk: ['Видалення акаунта Shape Mania', translations.uk.delete_lead],
    ru: ['Удаление аккаунта Shape Mania', translations.ru.delete_lead]
  },
  privacy: {
    ru: ['Политика конфиденциальности | Shape Mania', 'Какие данные использует Shape Mania и как управлять своими данными.'],
    uk: ['Політика конфіденційності | Shape Mania', 'Які дані використовує Shape Mania та як керувати своїми даними.'],
    en: ['Privacy Policy | Shape Mania', 'How Shape Mania handles your information on iPhone, Android and the website, and how to exercise your privacy rights.'] },
  terms: {
    ru: ['Условия использования | Shape Mania', 'Правила Shape Mania, дуэлей, покупок, подписок и наград.'],
    uk: ['Умови використання | Shape Mania', 'Правила Shape Mania, дуелей, покупок, підписок і винагород.'],
    en: ['Terms of Use | Shape Mania', 'Terms for the Shape Mania game, the store, purchases and online play.'] },
  'request-received': { en: ['Request received | Shape Mania', 'Your Shape Mania request was received.'] },
  '404': { en: ['Page not found | Shape Mania', 'This Shape Mania page could not be found.'] }
};
const messages = {
  'request-received': '<h1>Request received</h1><p class="lead">We’ll reply to the address you provided.</p><a class="cta" href="/support">Back to support</a>',
  '404': '<h1>Page not found</h1><p class="lead">This page may have moved.</p><a class="cta" href="/">Back to Shape Mania</a>'
};
const articlePattern = /<article id="p-([a-z-]+)"[^>]*>.*?<\/article>/gs;
const responsiveDirectories = ['screens', 'mascots', 'brand'];
const availableImages = new Set((await Promise.all(responsiveDirectories.map(async (directory) =>
  (await readdir(join(root, 'assets', directory))).map((file) => '/assets/' + directory + '/' + file)
))).flat());

function pagePath(route, language) {
  return '/' + [language === 'en' ? '' : language, route].filter(Boolean).join('/');
}

function getAttr(node, name) {
  return node.attrs?.find((attr) => attr.name === name)?.value;
}

function setAttr(node, name, value) {
  const attr = node.attrs.find((attribute) => attribute.name === name);
  if (attr) attr.value = value;
  else node.attrs.push({ name, value });
}

function removeAttr(node, name) {
  node.attrs = node.attrs.filter((attr) => attr.name !== name);
}

function setContent(node, html) {
  node.childNodes = parseFragment(node, html).childNodes;
  for (const child of node.childNodes) child.parentNode = node;
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function localizeLink(href, route, language) {
  const legacy = href.match(/^#\/(faqs|support|privacy|terms|delete-account)$/);
  if (legacy) href = '/' + legacy[1];
  if (/^#(top|about|collection|challenge|online)$/.test(href)) return route ? pagePath('', language) + href : href;
  const internal = href.match(/^\/(faqs|support|delete-account|privacy|terms)?(#[\w-]+)?$/);
  if (internal) return pagePath(internal[1] ?? '', pages[internal[1] ?? ''][language] ? language : 'en') + (internal[2] ?? '');
  return href;
}

function setResponsiveImage(img) {
  const src = getAttr(img, 'src');
  if (!src) return;
  if (getAttr(img, 'loading') === 'lazy') setAttr(img, 'fetchpriority', 'low');
  const screen = src.startsWith('/assets/screens/');
  const logo = src === '/assets/brand/logo.webp';
  const mascot = src.startsWith('/assets/mascots/');
  if (!screen && !logo && !mascot) return;
  if (logo) setAttr(img, 'fetchpriority', 'low');
  const widths = screen ? [240, 480] : logo ? [96, 192] : [192];
  const variants = widths.map((width) => [src.replace('.webp', '-' + width + '.webp'), width]);
  if (variants.some(([url]) => !availableImages.has(url))) throw new Error('Missing responsive image for ' + src);
  const large = Number(getAttr(img, 'width'));
  const parentClass = getAttr(img.parentNode, 'class') ?? '';
  const srcset = [...variants, [src, large]].map(([url, width]) => url + ' ' + width + 'w').join(', ');
  setAttr(img, 'src', variants[0][0]);
  setAttr(img, 'srcset', srcset);
  const sizes = logo ? '(max-width: 960px) 68px, 80px'
    : mascot ? 'clamp(58px, 7.2vw, 92px)'
    : parentClass.includes('hp-front') ? 'min(240px, 58vw)'
    : parentClass.includes('hp-back') ? 'min(206px, 50vw)'
    : '(max-width: 860px) min(210px, 42vw), (max-width: 1200px) 19.5vw, 250px';
  setAttr(img, 'sizes', sizes);

  if (parentClass.includes('hp-front') || parentClass.includes('hp-back')) {
    const sourceSet = [240, 480, 750].map((width) => {
      const file = src.replace('.webp', '-' + width + '.avif');
      if (!availableImages.has(file)) throw new Error('Missing responsive image ' + file);
      return file + ' ' + width + 'w';
    }).join(', ');
    const [picture] = parseFragment('<picture><source type="image/avif"></picture>').childNodes;
    setAttr(picture.childNodes[0], 'srcset', sourceSet);
    setAttr(picture.childNodes[0], 'sizes', sizes);
    const phone = img.parentNode;
    phone.childNodes[phone.childNodes.indexOf(img)] = picture;
    picture.parentNode = phone;
    picture.childNodes.push(img);
    img.parentNode = picture;
    if (parentClass.includes('hp-front')) return { sourceSet, sizes };
  }
}

function render(source, route, language) {
  const document = parse(source);
  const dict = languages[language];
  const [title, description] = pages[route][language];
  const canonical = site + pagePath(route, language);
  const urls = Object.keys(pages[route]).map((lang) => [lang, site + pagePath(route, lang)]);
  let head;
  let languageFlag;
  let currentFlag;
  let heroImage;
  function walk(node) {
    if (node.tagName) {
      if (node.tagName === 'html') setAttr(node, 'lang', language);
      if (node.tagName === 'head') head = node;
      if (node.tagName === 'title') setContent(node, escapeHtml(title));
      for (const [marker, target] of [['data-i18n', null], ['data-i18n-alt', 'alt'], ['data-i18n-aria', 'aria-label']]) {
        const key = getAttr(node, marker);
        if (!key) continue;
        if (language !== 'en' && dict[key] === undefined) throw new Error('Missing ' + language + ' text: ' + key);
        if (dict[key] !== undefined) {
          if (target) setAttr(node, target, dict[key]);
          else setContent(node, dict[key]);
        }
        removeAttr(node, marker);
      }
      const id = getAttr(node, 'id');
      if (id === 'langFlag') languageFlag = node;
      if (id === 'langCur') setContent(node, dict.code);
      if (id === 'langBtn') setAttr(node, 'aria-label', dict.lang_aria);
      if (id === 'menuBtn') {
        setAttr(node, 'aria-label', dict.menu_open);
        setAttr(node, 'data-open', dict.menu_open);
        setAttr(node, 'data-close', dict.menu_close);
      }
      const option = getAttr(node, 'data-lang');
      if (option) {
        node.tagName = node.nodeName = 'a';
        removeAttr(node, 'type');
        removeAttr(node, 'data-lang');
        removeAttr(node, 'aria-current');
        if (language === option) {
          setAttr(node, 'aria-current', 'page');
          currentFlag = serialize(node.childNodes.find((child) => getAttr(child, 'class') === 'flag'));
        }
        setAttr(node, 'href', pagePath(pages[route][option] ? route : '', option));
      } else {
        const href = getAttr(node, 'href');
        if (href && node.tagName === 'a') setAttr(node, 'href', localizeLink(href, route, language));
      }
      if (node.tagName === 'img') heroImage = setResponsiveImage(node) ?? heroImage;
      const classes = (getAttr(node, 'class') ?? '').split(/\s+/);
      if (classes.some((name) => ['hero', 'trio', 'gang', 'duel-cta'].includes(name))) setAttr(node, 'data-motion', '');
      if (getAttr(node, 'rel') === 'canonical') setAttr(node, 'href', canonical);
      const property = getAttr(node, 'property');
      if (property === 'og:url') setAttr(node, 'content', canonical);
      if (property === 'og:title') setAttr(node, 'content', title);
      if (property === 'og:description' || getAttr(node, 'name') === 'description') setAttr(node, 'content', description);
    }
    for (const child of node.childNodes ?? []) walk(child);
  }
  walk(document);
  setContent(languageFlag, currentFlag);

  const indexable = !messages[route];
  if (heroImage) {
    const [preload] = parseFragment(head, '<link rel="preload" as="image" type="image/avif" fetchpriority="high">').childNodes;
    setAttr(preload, 'imagesrcset', heroImage.sourceSet);
    setAttr(preload, 'imagesizes', heroImage.sizes);
    preload.parentNode = head;
    const stylesheetIndex = head.childNodes.findIndex((node) => getAttr(node, 'rel') === 'stylesheet');
    head.childNodes.splice(stylesheetIndex, 0, preload);
  }
  const metadata = [
    '<meta property="og:locale" content="' + dict.locale + '">',
    '<meta name="twitter:title" content="' + escapeHtml(title) + '">',
    '<meta name="twitter:description" content="' + escapeHtml(description) + '">'
  ];
  if (!indexable) metadata.push('<meta name="robots" content="noindex">');
  if (urls.length > 1) {
    for (const [lang, url] of [...urls, ['x-default', site + pagePath(route, 'en')]]) {
      metadata.push('<link rel="alternate" hreflang="' + lang + '" href="' + url + '">');
      if (lang !== 'x-default' && lang !== language) {
        metadata.push('<meta property="og:locale:alternate" content="' + languages[lang].locale + '">');
      }
    }
  }
  if (!route) {
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': ['MobileApplication', 'VideoGame'],
      name: 'Shape Mania',
      url: canonical,
      description,
      inLanguage: language,
      image: site + '/og-image.jpg',
      applicationCategory: 'GameApplication',
      genre: ['Arcade', 'Puzzle'],
      operatingSystem: ['iOS', 'Android'],
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      publisher: { '@type': 'Organization', name: 'VICKAND', url: 'https://vickand.com/' },
      sameAs: ['https://apps.apple.com/app/id6761739715', 'https://play.google.com/store/apps/details?id=com.vickand.shapemania']
    };
    metadata.push('<script type="application/ld+json">' + JSON.stringify(structuredData).replaceAll('<', '\\u003c') + '</script>');
  }
  for (const node of parseFragment(head, metadata.join('\n')).childNodes) {
    node.parentNode = head;
    head.childNodes.push(node);
  }
  return serialize(document);
}

let source = await readFile(join(root, 'index.html'), 'utf8');
await mkdir(join(output, 'static'), { recursive: true });
for (const file of ['css/styles.css', 'js/main.js', 'js/requests.js']) {
  const data = await readFile(join(root, file));
  const digest = createHash('sha256').update(data).digest('hex').slice(0, 12);
  const [name, ext] = file.split('/')[1].split('.');
  const asset = 'static/' + name + '.' + digest + '.' + ext;
  source = source.replace('/' + file + '"', '/' + asset + '"');
  await writeFile(join(output, asset), data);
}
const parts = new Map(Array.from(source.matchAll(articlePattern), (match) => [match[1], match[0]]));
const shell = source
  .replace(articlePattern, '')
  .replace(/<main id="main"[^>]*>.*?<\/main>/s, '')
  .replace(/<div class="float-dl".*?<\/div>/s, '')
  .replace('<body>', '<body class="is-page">')
  .replace('id="page" class="page" tabindex="-1" hidden', 'id="page" class="page" tabindex="-1"')
  .replace('href="#main"', 'href="#page"');
const landing = source.replace(/<main id="page".*?<\/main>/s, '');
if (!shell.includes('<body class="is-page"') || shell.includes('<main id="main"') || landing.includes('id="page"')) {
  throw new Error('Unable to build the document shells');
}

const withoutForms = (html) => html.replace(/<script src="\/static\/requests\.[a-f0-9]+\.js" defer><\/script>/, '');
await Promise.all(['assets', 'app-ads.txt', 'og-image.jpg', 'favicon.ico', 'robots.txt', 'site.webmanifest']
  .map((file) => cp(join(root, file), join(output, file), { recursive: true })));
const urls = [];
for (const [route, localizedPages] of Object.entries(pages)) {
  const part = parts.get(route);
  if (route && !part && !messages[route]) throw new Error('Missing content for ' + route);
  const article = part?.replace(/(<article[^>]+) hidden/, '$1') ?? '<article>' + messages[route] + '</article>';
  const content = route ? shell.replace('</div></div></main>', article + '\n</div></div></main>') : landing;
  for (const language of Object.keys(localizedPages)) {
    const path = pagePath(route, language);
    const file = join(output, path === '/' ? 'index.html' : path.slice(1) + '.html');
    if (!messages[route]) urls.push(site + path);
    await mkdir(dirname(file), { recursive: true });
    const page = route === 'privacy' || route === 'terms'
      ? content.replace(article, () => renderLegal(route, language)) : content;
    const markup = page.includes('class="request-form"') ? page : withoutForms(page);
    await writeFile(file, render(markup, route, language));
  }
}
await writeFile(join(output, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => '  <url><loc>' + url + '</loc></url>').join('\n') + '\n</urlset>\n');
