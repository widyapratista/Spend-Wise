'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(storage = new Map()) {
  const elements = new Map();
  const docEvents = {};
  const windowEvents = {};
  const location = { hash: '' };
  const element = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, value: '', fields: {}, listeners: {}, innerHTML: '', textContent: '',
        addEventListener(event, callback) { this.listeners[event] = callback; },
        showModal() { this.open = true; },
        close() { this.open = false; },
        focus() {}
      });
    }
    return elements.get(id);
  };
  const context = {
    document: { getElementById: element, addEventListener: (name, fn) => { docEvents[name] = fn; } },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    location, structuredClone, console, setTimeout: () => 1, clearTimeout() {},
    FormData: class { constructor(form) { return Object.entries(form.fields); } },
    addEventListener: (name, fn) => { windowEvents[name] = fn; },
    scrollTo() {}, confirm: () => true,
  };
  context.window = context;
  vm.createContext(context);
  for (const file of ['model.js', 'finance.js', 'app.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  return {
    element,
    page(name) { location.hash = '#' + name; windowEvents.hashchange(); },
    action(action, key) { docEvents.click({ target: { closest: () => ({ dataset: { action, key } }) } }); },
    submit(fields) {
      const form = element('editor-form');
      form.fields = fields;
      form.listeners.submit({ preventDefault() {}, currentTarget: form });
    }
  };
}

test('halaman menjalankan alur demo, transaksi pribadi, anggaran, laporan, dan muat ulang', () => {
  const storage = new Map();
  const app = load(storage);
  assert.match(app.element('demo-banner').innerHTML, /Mode contoh/);
  assert.match(app.element('view').innerHTML, /Transfer ke tabungan/);
  app.action('new-tx');
  app.submit({ type:'expense', category:'food', name:'Demo sementara', amount:'500', date:'2026-12-08' });
  assert.equal(storage.size, 0);
  app.action('switch-mode');
  assert.equal(app.element('demo-banner').hidden, true);
  assert.doesNotMatch(app.element('view').innerHTML, /Transfer ke tabungan/);
  app.action('new-tx');
  app.submit({ type:'income', category:'allowance', name:'Uang saku uji', amount:'500000', date:'2026-12-01' });
  app.action('new-tx');
  app.submit({ type:'expense', category:'food', name:'Makan <uji>', amount:'45000', date:'2026-12-08' });
  app.page('anggaran');
  app.action('new-budget');
  app.submit({ category:'food', amount:'50000' });
  assert.match(app.element('view').innerHTML, /Mendekati batas/);
  assert.match(app.element('view').innerHTML, /90%/);
  app.page('transaksi');
  assert.match(app.element('view').innerHTML, /Makan &lt;uji&gt;/);
  app.element('view').listeners.input({ target: { id:'search-tx', value:'makan' } });
  assert.doesNotMatch(app.element('transaction-results').innerHTML, /Uang saku uji/);
  app.page('laporan');
  assert.match(app.element('view').innerHTML, /Rp455\.000/);
  for (const name of ['analisis', 'pengaturan']) app.page(name);
  const refreshed = load(storage);
  refreshed.element('period').listeners.change({ target: { value: '2026-12' } });
  assert.match(refreshed.element('view').innerHTML, /Rp455\.000/);
  const backup = JSON.parse(storage.get('spendwise-finance-v1'));
  assert.equal(backup.transactions.length, 2);
  const expense = backup.transactions.find((entry) => entry.type === 'expense');
  refreshed.action('edit-tx', expense.id);
  refreshed.submit({ type:'expense', category:'food', name:'Makan direvisi', amount:'10000', date:'2026-12-08' });
  assert.match(refreshed.element('view').innerHTML, /Rp490\.000/);
  refreshed.action('delete-tx', expense.id);
  assert.match(refreshed.element('view').innerHTML, /Rp500\.000/);
});
