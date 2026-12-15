import { readFileSync } from 'node:fs';

const updated = {
  en: 'Last updated on 15 December 2026',
  ru: 'Обновлено 15 декабря 2026 года',
  uk: 'Оновлено 15 грудня 2026 року'
};
const urls = {
  delete: '/delete-account', support: '/support', terms: '/terms', privacy: '/privacy',
  mail: 'mailto:support@vickand.com', alt: 'mailto:shapeinc25@gmail.com',
  unity: 'https://unity.com/legal/privacy-policy', firebase: 'https://firebase.google.com/support/privacy',
  google: 'https://policies.google.com/privacy', apple: 'https://www.apple.com/legal/privacy/',
  vercel: 'https://vercel.com/legal/privacy-policy', resend: 'https://resend.com/legal/privacy-policy',
  appleSub: 'https://apps.apple.com/account/subscriptions', googleSub: 'https://play.google.com/store/account/subscriptions',
  appleRefund: 'https://support.apple.com/118223', googleRefund: 'https://support.google.com/googleplay/answer/2479637'
};
const link = /\[([^\[\]]+)\]\(([a-zA-Z]+)\)/g;
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function legalDocument(route, language) {
  const file = new URL('./legal/' + route + '.' + language + '.txt', import.meta.url);
  const [title, ...lines] = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  if (!title.startsWith('# ') || !updated[language]) throw Error('Invalid document ' + file);
  const paragraphs = lines.map(line => {
    const heading = line.startsWith('## ');
    const source = line.replace(/^## /, '');
    const text = source.replace(link, '$1');
    if (/[\[\]<>]/.test(text)) throw Error('Invalid markup ' + source);
    const html = escape(source).replace(link, (_, label, key) => {
      if (!Object.hasOwn(urls,key)) throw Error('Unknown link ' + key);
      return '<a href="' + urls[key] + '">' + label + '</a>';
    });
    return {heading, text, html};
  });
  return {title: title.slice(2), updated: updated[language], paragraphs};
}

export function renderLegal(route, language) {
  const doc = legalDocument(route, language);
  return ['<article id="p-' + route + '">', '<h1>' + escape(doc.title) + '</h1>',
    '<p class="meta">' + doc.updated + '</p>',
    ...doc.paragraphs.map(({heading,html}, i) => heading ? '<h2>' + html + '</h2>' :
      (i ? '<p>' : '<p class="lead">') + html + '</p>'), '</article>'].join('\n');
}
