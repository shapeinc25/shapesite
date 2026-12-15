import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { legalDocument } from './legal.mjs';

const directory = process.argv[2];
if (!directory) throw Error('Supply the path to the Unity Resources/ShapeV21 directory');
for (const language of ['en','ru','uk']) {
  for (const route of ['privacy','terms']) {
    const doc = legalDocument(route,language);
    doc.paragraphs = doc.paragraphs.map(({heading,text}) => ({heading,text}));
    const file = route + 'Published' + (language === 'en' ? '' : '-' + language) + '.json';
    writeFileSync(join(directory, file), JSON.stringify(doc,null,2) + '\n');
  }
}
