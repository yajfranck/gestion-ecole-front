const fs = require('node:fs');
const path = require('node:path');
const docs = process.env.GESTION_ECOLE_DOCS_DIR || '/Users/franckyaj/developpement/gestion-ecole';
const missing = ['README.md', 'swagger.yaml', 'doc-api.md'].filter(file => !fs.existsSync(path.join(docs, file)));
console.log('Gestion École front : Angular 20, Tailwind 4. Lire CLAUDE.md et les sections pertinentes des trois documents backend. Préserver le travail existant et le périmètre établissement/année.');
console.log(`Documentation backend : ${docs}`);
if (missing.length) console.log(`Documents absents : ${missing.join(', ')}. Signaler la limite et ne pas inventer le contrat.`);
