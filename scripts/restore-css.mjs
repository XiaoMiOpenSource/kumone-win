import fs from 'node:fs';

const src = 'dist/assets/index-u5dq5-bV.css';
const out = 'src/styles.css';

let css = fs.readFileSync(src, 'utf8');
// expand minified css into readable lines
css = css.replace(/\}/g, '}\n').replace(/\{\n?/g, ' {\n');
// drop prefixed backdrop-filter declarations (lightningcss would drop the standard one otherwise)
css = css.replace(/-webkit-backdrop-filter:[^;}]*;?/g, '');
css = css.replace(/\n{3,}/g, '\n\n');
css = css.trimEnd() + '\n';

css += `
/* text fields must support selection & clipboard */
input,
textarea {
  user-select: text;
  -webkit-user-select: text;
  cursor: text;
}
.search-field input {
  min-width: 0;
}
`;

fs.writeFileSync(out, css);
console.log('lines', css.split('\n').length, 'bytes', Buffer.byteLength(css));
console.log('backdrop-filter', (css.match(/(?<!-webkit-)backdrop-filter:/g) || []).length);
