(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SpendWise = api;
})(globalThis, function () {
  'use strict';
  const categories = {
    food: 'Makanan', transport: 'Transportasi', education: 'Pendidikan',
    housing: 'Tempat tinggal', personal: 'Kebutuhan pribadi', entertainment: 'Hiburan',
    technology: 'Teknologi', health: 'Kesehatan', other: 'Lainnya', savings: 'Tabungan'
  };
  const sources = { allowance: 'Uang saku', work: 'Pekerjaan', scholarship: 'Beasiswa', other: 'Lainnya' };
  const formatter = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
  const maxAmount = 999999999999;
  const maxRows = 5000;
  const money = (value) => formatter.format(value).replace(/\s/g, '');
  const percentFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  // Persentase tampilan dalam kelipatan 0,1. Di bawah atau tepat di batas dibulatkan ke bawah,
  // di atas batas dibulatkan ke atas, sehingga 99,96% tampil 99,9% dan 100,04% tampil 100,1%.
  function budgetPercent(used, limit) {
    const scaled = used * 1000;
    let tenths = Math.floor(scaled / limit);
    if (tenths * limit > scaled) tenths -= 1;
    else if ((tenths + 1) * limit <= scaled) tenths += 1;
    if (used > limit && tenths * limit < scaled) tenths += 1;
    return tenths / 10;
  }
  const percentText = (value) => percentFormatter.format(value) + '%';
  const validMonth = (value) => typeof value === 'string' && /^(19\d\d|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(value);
  const validDate = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && validMonth(date.slice(0, 7)) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  const periodOf = (date) => date.slice(0, 7);
  function shiftMonth(month, offset) {
    const [year, index] = month.split('-').map(Number);
    return new Date(Date.UTC(year, index - 1 + offset, 1)).toISOString().slice(0, 7);
  }
  function amount(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value.trim()))) {
      throw new Error('Masukkan nominal dalam rupiah bulat.');
    }
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 1 || number > maxAmount) {
      throw new Error('Nominal harus antara Rp1 dan ' + money(maxAmount) + '.');
    }
    return number;
  }
  function text(value, max, required = false) {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error('Periksa nama atau catatan transaksi.');
    return value.trim();
  }
  function transaction(value) {
    const groups = value?.type === 'income' ? sources : categories;
    if (!['income', 'expense'].includes(value?.type) || !Object.hasOwn(groups, value.category) ||
        !validDate(value.date) || typeof value.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value.id)) {
      throw new Error('Periksa jenis, kategori, dan tanggal transaksi.');
    }
    return { id: value.id, type: value.type, category: value.category, date: value.date,
      name: text(value.name, 90, true), note: text(value.note ?? '', 250), amount: amount(value.amount) };
  }
  function empty() { return { version: 1, transactions: [], budgets: {} }; }
  function normalize(value) {
    if (value?.version !== 1 || !Array.isArray(value.transactions) || value.transactions.length > maxRows ||
        !value.budgets || typeof value.budgets !== 'object' || Array.isArray(value.budgets)) {
      throw new Error('Format data SpendWise tidak valid.');
    }
    const transactions = value.transactions.map(transaction);
    if (new Set(transactions.map((item) => item.id)).size !== transactions.length) throw new Error('ID transaksi ganda.');
    const budgets = {};
    for (const [period, entries] of Object.entries(value.budgets)) {
      if (!validMonth(period) || !entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('Periode anggaran tidak valid.');
      budgets[period] = {};
      for (const [category, limit] of Object.entries(entries)) {
        if (!Object.hasOwn(categories, category)) throw new Error('Kategori anggaran tidak valid.');
        budgets[period][category] = amount(limit);
      }
    }
    return { version: 1, transactions, budgets };
  }
  function summarize(data, period) {
    const transactions = data.transactions.filter((item) => periodOf(item.date) === period)
      .sort((a, b) => b.date.localeCompare(a.date));
    const byCategory = Object.fromEntries(Object.keys(categories).map((key) => [key, 0]));
    let income = 0;
    let spending = 0;
    for (const item of transactions) {
      if (item.type === 'income') income += item.amount;
      else if (item.category === 'savings') byCategory.savings += item.amount;
      else { byCategory[item.category] += item.amount; spending += item.amount; }
    }
    const savings = byCategory.savings;
    const allocated = data.budgets[period] ?? {};
    const budgets = Object.entries(allocated).map(([category, limit]) => {
      const used = byCategory[category];
      const percent = used * 100 / limit;
      const status = category === 'savings' ? 'safe' : used >= limit ? 'danger' : used * 5 >= limit * 4 ? 'warning' : 'safe';
      return { category, limit, used, remaining: limit - used, percent, displayPercent: budgetPercent(used, limit), status };
    });
    const budget = budgets.reduce((total, item) => total + item.limit, 0);
    const budgetUsed = budgets.reduce((total, item) => total + item.used, 0);
    const ranked = Object.entries(byCategory).filter(([key, value]) => key !== 'savings' && value > 0)
      .sort((a, b) => b[1] - a[1]);
    return { transactions, income, spending, savings, balance: income - spending - savings,
      byCategory, budgets, budget, budgetUsed, ranked };
  }
  function recommendations(current, previous) {
    const notices = [];
    for (const budget of current.budgets.filter((item) => item.status !== 'safe').sort((a, b) => b.percent - a.percent)) {
      const category = categories[budget.category];
      const label = 'Anggaran ' + category.toLowerCase();
      const message = budget.used > budget.limit ? 'melampaui batas sebesar ' + money(-budget.remaining)
        : budget.used === budget.limit ? 'sudah mencapai batas' : 'sudah digunakan ' + percentText(budget.displayPercent);
      notices.push({ status: budget.status, title: label, message: label + ' ' + message + '.' });
    }
    if (current.balance < 0) notices.push({ status: 'danger', title: 'Saldo bulan ini negatif', message: 'Pengeluaran dan tabungan melebihi pemasukan sebesar ' + money(-current.balance) + '.' });
    if (current.budget > current.income && current.income > 0) notices.push({ status: 'warning', title: 'Anggaran di atas pemasukan', message: 'Selisih antara anggaran dan pemasukan tercatat sebesar ' + money(current.budget - current.income) + '.' });
    if (previous.spending > 0 && current.spending >= previous.spending * 1.2) {
      notices.push({ status: 'warning', title: 'Pengeluaran meningkat', message: 'Pengeluaran tercatat naik ' + Math.round((current.spending / previous.spending - 1) * 100) + '% dibanding bulan sebelumnya.' });
    }
    if (current.balance > 0 && current.spending > 0 && current.savings === 0) notices.push({ status: 'safe', title: 'Alokasikan sisa uang', message: 'Jika kebutuhan bulan ini sudah terpenuhi, pertimbangkan menyisihkan sebagian saldo ' + money(current.balance) + ' ke tabungan.' });
    return notices;
  }
  function inferProfile(current, model) {
    if (!model || current.transactions.filter((item) => item.type === 'expense' && item.category !== 'savings').length < 5 || !current.spending) return null;
    const vector = model.features.map((key) => current.byCategory[key] / current.spending);
    const distance = (centroid) => centroid.reduce((sum, value, i) => sum + (value - vector[i]) ** 2, 0);
    const closest = model.clusters.map((cluster) => ({ ...cluster, distance: distance(cluster.centroid) })).sort((a, b) => a.distance - b.distance)[0];
    return closest.distance <= model.distanceLimit ? closest : null;
  }
  function demo(period) {
    const data = empty();
    const templates = [
      ['income', 'allowance', 'Uang saku bulanan', 2000000, '01'],
      ['income', 'work', 'Proyek desain', 750000, '04'],
      ['income', 'scholarship', 'Bantuan pendidikan', 500000, '05'],
      ['expense', 'housing', 'Sewa kos', 900000, '01'],
      ['expense', 'food', 'Belanja bahan makanan', 225000, '02'],
      ['expense', 'transport', 'Isi bensin', 90000, '03'],
      ['expense', 'education', 'Buku kuliah', 125000, '05'],
      ['expense', 'entertainment', 'Nonton bersama teman', 90000, '06'],
      ['expense', 'personal', 'Kebutuhan mandi', 110000, '06'],
      ['expense', 'food', 'Makan dan belanja mingguan', 350000, '07'],
      ['expense', 'transport', 'Transport ke kampus', 120000, '08'],
      ['expense', 'savings', 'Transfer ke tabungan', 300000, '08']
    ];
    for (let offset = -5; offset <= 0; offset++) {
      const month = shiftMonth(period, offset);
      if (!validMonth(month)) continue;
      templates.forEach(([type, category, name, value, day], i) => data.transactions.push({
        id: 'demo-' + month + '-' + i, type, category, name, amount: value + offset * (type === 'income' ? 20000 : 5000), date: month + '-' + day, note: ''
      }));
    }
    data.budgets[period] = { housing: 950000, food: 700000, transport: 200000,
      education: 250000, personal: 200000, entertainment: 150000, savings: 350000 };
    return data;
  }
  function exportCsv(items) {
    const rows = [['Tanggal', 'Jenis', 'Kategori', 'Nama', 'Nominal (IDR)', 'Catatan']];
    for (const item of items) rows.push([item.date, item.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      (item.type === 'income' ? sources : categories)[item.category], item.name, item.amount, item.note]);
    return '\ufeff' + rows.map((row) => row.map((item) => {
      const raw = String(item);
      const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
      return '"' + safe.replace(/"/g, '""') + '"';
    }).join(',')).join('\r\n');
  }
  return { categories, sources, money, budgetPercent, percentText, validMonth, validDate, shiftMonth, amount, transaction, empty, normalize,
    summarize, recommendations, inferProfile, demo, exportCsv };
});
