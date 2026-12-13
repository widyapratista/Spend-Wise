'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../finance');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../model.js'), 'utf8'), sandbox);
const model = sandbox.window.SpendWiseModel;

const buildTx = (id, type, category, amount, date = '2026-12-02') =>
  F.transaction({ id, type, category, amount, date, name: 'Transaksi ' + id });

test('saldo bulanan, kategori, dan transfer tabungan dihitung konsisten', () => {
  const data = F.empty();
  data.transactions.push(
    buildTx('a', 'income', 'allowance', 3676000),
    buildTx('b', 'expense', 'food', 2940800),
    buildTx('c', 'expense', 'savings', 300000),
    buildTx('d', 'expense', 'food', 90000, '2026-11-03')
  );
  data.budgets['2026-12'] = { food: 3000000, savings: 500000 };
  const month = F.summarize(data, '2026-12');
  assert.equal(month.balance, 435200);
  assert.equal(month.spending, 2940800);
  assert.equal(month.savings, 300000);
  assert.equal(month.budgetUsed, 3240800);
  assert.deepEqual(month.ranked, [['food', 2940800]]);
  assert.equal(month.transactions.length, 3);
});

test('peringatan kategori tepat di batas 80% dan 100%', () => {
  const data = F.empty();
  data.transactions.push(
    buildTx('a', 'expense', 'food', 79),
    buildTx('b', 'expense', 'health', 80),
    buildTx('c', 'expense', 'transport', 100),
    buildTx('d', 'expense', 'housing', 101),
    buildTx('e', 'expense', 'savings', 120)
  );
  data.budgets['2026-12'] = { food: 100, health: 100, transport: 100, housing: 100, savings: 100 };
  const summary = F.summarize(data, '2026-12');
  assert.deepEqual(summary.budgets.map((budget) => budget.status), ['safe','warning','danger','danger','safe']);
  assert.ok(F.recommendations(summary, { spending: 0 }).some((entry) => entry.message.includes('sudah mencapai batas')));
});

test('validasi mendeteksi tanggal, kategori, nominal, dan cadangan rusak', () => {
  assert.equal(F.validDate('2024-02-29'), true);
  assert.equal(F.validDate('2026-02-29'), false);
  assert.equal(F.validDate('2026-04-31'), false);
  assert.equal(F.shiftMonth('2026-01', -1), '2025-12');
  for (const value of ['1e3','12.50',0,-1,'1234567891000',null,undefined]) assert.throws(() => F.amount(value));
  assert.throws(() => buildTx('a', 'income', 'food', 1000));
  assert.throws(() => F.normalize({ version: 1, budgets: { '2026-12': { __defineGetter__: 10 } }, transactions: [] }));
  const item = buildTx('a','income','allowance',1000);
  assert.throws(() => F.normalize({ version: 1, budgets: {}, transactions: [item,item] }));
  assert.deepEqual(F.normalize(JSON.parse(JSON.stringify(F.demo('2026-12')))), F.demo('2026-12'));
});

test('ekspor CSV mempertahankan kutipan dan menetralkan formula teks', () => {
  const item = { ...buildTx('a','income','work',2000), name: '  =WEBSERVICE("x")', note: 'uji,"teks"' };
  const output = F.exportCsv([item]);
  assert.ok(output.startsWith('\ufeff"Tanggal"'));
  assert.ok(output.includes('"\'  =WEBSERVICE(""x"")"'));
  assert.ok(output.includes('"uji,""teks"""'));
});

test('model menolak data kurang dan mengenali komposisi centroid yang didukung', () => {
  const current = F.summarize(F.empty(), '2026-12');
  assert.equal(F.inferProfile(current, model), null);
  current.transactions = Array.from({ length: 5 }, () => ({ type: 'expense', category: 'food' }));
  current.spending = 100000;
  current.byCategory = Object.fromEntries(model.features.map((key, i) => [key, model.clusters[0].centroid[i] * current.spending]));
  assert.ok(F.inferProfile(current, model).distance < 1e-12);
  current.byCategory = Object.fromEntries(model.features.map((key) => [key, key === 'education' ? 100000 : 0]));
  assert.equal(F.inferProfile(current, model), null);
  assert.equal(model.retailSharedIds, 3900);
  assert.equal(model.samples + model.evaluation.holdout, 1000);
});

test('persentase anggaran memakai format yang sama dan tidak tampak mencapai ambang sebelum waktunya', () => {
  const cases = [
    // [terpakai, batas, teks persentase, status, potongan pesan peringatan atau null]
    [575000, 700000, '82,1%', 'warning', 'sudah digunakan 82,1%'],
    [45000, 50000, '90%', 'warning', 'sudah digunakan 90%'],
    [79999, 100000, '79,9%', 'safe', null],
    [79960, 100000, '79,9%', 'safe', null],
    [80000, 100000, '80%', 'warning', 'sudah digunakan 80%'],
    [80001, 100000, '80%', 'warning', 'sudah digunakan 80%'],
    [99999, 100000, '99,9%', 'warning', 'sudah digunakan 99,9%'],
    [99960, 100000, '99,9%', 'warning', 'sudah digunakan 99,9%'],
    [100000, 100000, '100%', 'danger', 'sudah mencapai batas'],
    [100001, 100000, '100,1%', 'danger', 'melampaui batas sebesar Rp1'],
    [100040, 100000, '100,1%', 'danger', 'melampaui batas sebesar Rp40'],
    [999999999999, 3, '33.333.333.333.300%', 'danger', 'melampaui batas']
  ];
  for (const [used, limit, text, status, message] of cases) {
    const data = F.empty();
    data.transactions.push(buildTx('a', 'expense', 'food', used));
    data.budgets['2026-12'] = { food: limit };
    const summary = F.summarize(data, '2026-12');
    const [budget] = summary.budgets;
    assert.equal(F.percentText(budget.displayPercent), text, used + '/' + limit);
    assert.equal(budget.status, status, used + '/' + limit);
    const notice = F.recommendations(summary, { spending: 0 }).find((entry) => entry.title === 'Anggaran makanan');
    if (message) assert.ok(notice.message.includes(message), notice.message);
    else assert.equal(notice, undefined);
  }
});
