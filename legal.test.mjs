import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legalDocument, renderLegal } from './legal.mjs';
for (const route of ['terms','privacy']) {
  const en = legalDocument(route,'en');
  const links = html => Array.from(html.matchAll(/href="([^"]+)"/g), m => m[1]).sort();
  for (const lang of ['en','ru','uk']) test(route + ' ' + lang, () => {
    const doc = legalDocument(route,lang);
    const html = renderLegal(route,lang);
    assert.deepEqual(doc.paragraphs.map(p=>p.heading), en.paragraphs.map(p=>p.heading));
    assert.deepEqual(links(html),links(renderLegal(route,'en')));
    assert.ok(links(html).includes('/delete-account'));
    assert.ok(links(html).includes('mailto:support@vickand.com'));
    assert.match(html,/Rivals/);
    assert.match(html,/30/);
    assert.doesNotMatch(html,/example\.com|\]\(|Player#1234/);
    if (lang !== 'en') assert.notEqual(doc.title, en.title);
  });
}
