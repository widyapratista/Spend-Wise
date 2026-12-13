'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const sources = ['index.html', 'styles.css', 'model.js', 'finance.js', 'app.js'];
fs.mkdirSync(dist, { recursive: true });
for (const name of sources) fs.copyFileSync(path.join(root, name), path.join(dist, name));
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
let html = read('index.html').replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + read('styles.css') + '\n</style>');
for (const name of ['model.js', 'finance.js', 'app.js']) {
  const body = read(name).replace(/<\/script/gi, '<\\/script');
  html = html.replace('  <script defer src="' + name + '"></script>\n', '');
  html = html.replace('</body>', () => '<script>\n' + body + '\n</script>\n</body>');
}
fs.writeFileSync(path.join(root, 'SpendWise_Demo.html'), html);
console.log('Build tersedia di dist/ dan SpendWise_Demo.html.');
