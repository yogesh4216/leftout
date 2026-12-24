/**
 * Packs the page into dist/: one HTML file, with the list of schemes beside it.
 * This is for an artifact inside Claude. The website does not need it.
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const PUBLIC = new URL('../public/', import.meta.url);
const DIST = new URL('../dist/', import.meta.url);
const IMPORT = /^import \{([^}]*)\} from '\.\/([\w-]+\.js)';\n/gm;
const EXPORT = /^export (?:async )?(?:const|function|class) (\w+)/gm;

const source = (name) => readFile(new URL(name, PUBLIC), 'utf8');

/** Each file becomes a function that returns its exports, in the order they are needed. */
async function pack(name, packed = new Map()) {
  if (packed.has(name)) return packed;
  const code = await source(name);
  for (const [, , file] of code.matchAll(IMPORT)) await pack(file, packed);
  const names = [...code.matchAll(EXPORT)].map((found) => found[1]);
  const body = code
    .replace(IMPORT, (_, list, file) => `const {${list.replace(/ as /g, ': ')}} = files['${file}'];\n`)
    .replace(/^export /gm, '');
  packed.set(
    name,
    `// ---- ${name}\nfiles['${name}'] = (() => {\n${body}return { ${names.join(', ')} };\n})();`,
  );
  return packed;
}

const SEARCH =
  'A checker for messages about who can apply for a scheme, scholarship or service. A person puts the official rules beside the message people will read, presses Check, and sees which made-up people get the wrong answer, the exact rule the message dropped, and a line to add. A search over more than 500 Indian central government schemes fills in the rules. Comes with three examples. Looks like a painted blue notice board with a queue of small figures. Also known as an eligibility message checker or notice checker.';

// One file cannot carry the font files, so this version loads the same fonts from Google.
const GOOGLE_FONTS = `    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind:wght@400;600&family=Khand:wght@600;700&display=swap" />
`;

const script = `{\nconst files = {};\n${[...(await pack('app.js')).values()].join('\n')}\n}`;
if (/<\/script/i.test(script)) throw new Error('the script would end too early');

const page = (await source('index.html'))
  .replace(/ *<link rel="icon"[^>]*>\n/, `    <meta name="claude:search" content="${SEARCH}" />\n`)
  .replace(/ *<link rel="stylesheet" href="style.css" \/>\n/, () => '')
  .replace(/ *<link rel="stylesheet" href="fonts\/fonts.css" \/>\n/, () => GOOGLE_FONTS)
  .replace('</head>', () => '')
  .replace('<body>', () => '');
const css = await source('style.css');
const finished = page
  .replace(/( *<svg width="0")/, (start) => `<style>\n${css}</style>\n  </head>\n  <body>\n${start}`)
  .replace(/<script type="module" src="app.js"><\/script>/, () => `<script>\n${script}\n</script>`);

for (const left of ['style.css"', 'fonts.css"', 'src="app.js"', 'icon.svg']) {
  if (finished.includes(left)) throw new Error(`${left} was not packed`);
}
await mkdir(DIST, { recursive: true });
await writeFile(new URL('index.html', DIST), finished);
for (const file of ['schemes.json', 'schemes-license.txt'])
  await copyFile(new URL(file, PUBLIC), new URL(file, DIST));
console.log(`dist/index.html, ${Math.round(finished.length / 1024)} KB`);
