'use strict';
const F = window.SpendWise;
const $ = (id) => document.getElementById(id);
const storageKey = 'spendwise-finance-v1';
const personalModeKey = 'spendwise-personal-started';
const localDate = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
const today = localDate();
let period = today.slice(0, 7);
let personal = F.empty();
let bootError = '';
let personalStarted = false;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) personal = F.normalize(JSON.parse(saved));
  personalStarted = localStorage.getItem(personalModeKey) === 'yes';
} catch {
  bootError = 'Data tersimpan gagal dibaca. Pulihkan cadangan sebelum menyimpan perubahan.';
}
let inDemo = !bootError && !personalStarted && !personal.transactions.length && !Object.keys(personal.budgets).length;
let sample = F.demo(period);
let filters = { type: 'all', category: 'all', query: '', date: '' };
let editorState = null;
let feedbackTimer;
const pages = {
  ringkasan: ['Ringkasan', 'Lihat kondisi keuanganmu dalam satu bulan.', 'home'],
  transaksi: ['Transaksi', 'Catat dan periksa uang masuk maupun uang keluar.', 'transactions'],
  anggaran: ['Anggaran', 'Tentukan batas setiap kategori dan pantau pemakaiannya.', 'target'],
  analisis: ['Analisis', 'Pahami kategori dan perubahan pengeluaranmu.', 'chart'],
  laporan: ['Laporan', 'Tinjau hasil pencatatan keuangan bulananmu.', 'report'],
  pengaturan: ['Pengaturan', 'Kelola data yang tersimpan di perangkat ini.', 'settings']
};
const icons = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  transactions: '<path d="M4 7h15m-3-3 3 3-3 3M20 17H5m3-3-3 3 3 3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chart: '<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  report: '<path d="M7 3h7l5 5v13H5V3zm7 0v6h5M8 13h8m-8 4h8"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>',
  down: '<path d="M12 4v15m-5-5 5 5 5-5"/>',
  up: '<path d="M12 20V5m-5 5 5-5 5 5"/>',
  balance: '<path d="M3 6h16a2 2 0 0 1 2 2v11H3zm0 0 14-3v3m4 6h-6v4h6"/>'
};
const colorList = ['#6b4ee6', '#17a08d', '#ee795f', '#4474e8', '#a450b6', '#a86416', '#3685a1', '#914f6b', '#68728a'];
const categoryColors = Object.fromEntries(Object.keys(F.categories).map((key, i) => [key, colorList[i] || '#8585a5']));
const idr = F.money;
const h = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
const monthName = (month, short = false) => new Intl.DateTimeFormat('id-ID', { month: short ? 'short' : 'long', ...(short ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(month + '-01T12:00:00Z'));
const dateName = (date) => new Intl.DateTimeFormat('id-ID', { day:'numeric', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(date + 'T12:00:00Z'));
const percentage = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value) + '%';
const data = () => inDemo ? sample : personal;
const route = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'ringkasan';
const action = (label, name, extra = '', variant = 'secondary') => '<button type="button" class="' + variant + '" data-action="' + name + '"' + (extra ? ' data-key="' + h(extra) + '"' : '') + '>' + label + '</button>';
const empty = (text) => '<p class="empty-state">' + h(text) + '</p>';
const card = (title, body, end = '') => '<section class="card"><div class="card-header"><h2>' + title + '</h2>' + end + '</div>' + body + '</section>';
const options = (items, chosen) => Object.entries(items).map(([key, label]) => '<option value="' + h(key) + '"' + (key === chosen ? ' selected' : '') + '>' + h(label) + '</option>').join('');
const statCard = (label, value, color, symbol, subtitle) => '<article class="stat ' + color + '"><span class="stat-icon">' + icon(symbol) + '</span><div><p>' + label + '</p><strong>' + idr(value) + '</strong><small>' + subtitle + '</small></div></article>';

function stats(summary) {
  return '<div class="stats">' +
    statCard('Pemasukan', summary.income, 'mint', 'down', 'Uang masuk bulan ini') +
    statCard('Pengeluaran', summary.spending, 'rose', 'up', 'Belanja dan kebutuhan') +
    statCard('Saldo tersedia', summary.balance, 'violet', 'balance', 'Setelah pengeluaran dan tabungan') +
    statCard('Anggaran', summary.budget, 'blue', 'target', summary.budget ? idr(summary.budgetUsed) + ' dialokasikan atau terpakai' : 'Belum ada batas anggaran') + '</div>';
}
function breakdown(summary) {
  if (!summary.ranked.length) return empty('Catat pengeluaran untuk melihat komposisi kategori.');
  let start = 0;
  const stops = summary.ranked.map(([key, value]) => {
    const end = start + value / summary.spending * 100;
    const stop = categoryColors[key] + ' ' + start + '% ' + end + '%';
    start = end;
    return stop;
  });
  return '<div class="breakdown"><div class="donut" aria-hidden="true" style="--segments:' + stops.join(',') + '"><div><strong>' + idr(summary.spending) + '</strong><span>Total</span></div></div><ul class="legend">' +
    summary.ranked.map(([key, value]) => '<li><span class="swatch" style="--color:' + categoryColors[key] + '"></span><span>' + F.categories[key] + '</span><strong>' + percentage(value * 100 / summary.spending) + '</strong></li>').join('') + '</ul></div>';
}
function trend() {
  const months = Array.from({ length: 6 }, (_, i) => F.shiftMonth(period, i - 5)).filter(F.validMonth);
  const points = months.map((month) => ({ month, ...F.summarize(data(), month) }));
  if (!points.some((item) => item.income || item.spending)) return empty('Grafik muncul saat ada transaksi dalam enam bulan terakhir.');
  const max = Math.max(...points.flatMap((item) => [item.income, item.spending]), 1);
  return '<div class="chart-legend"><span><i class="swatch" style="--color:#bab0fa"></i> Pemasukan</span><span><i class="swatch" style="--color:#6549dc"></i> Pengeluaran</span></div><div class="trend" role="group" aria-label="Grafik pemasukan dan pengeluaran per bulan">' +
    points.map((item) => {
      const label = monthName(item.month) + ', pemasukan ' + idr(item.income) + ', pengeluaran ' + idr(item.spending);
      return '<div class="column" tabindex="0" aria-label="' + h(label) + '"><span class="chart-tooltip" aria-hidden="true">' + h(label) + '</span><div class="bars" aria-hidden="true"><i style="--height:' + item.income / max * 100 + '%"></i><i style="--height:' + item.spending / max * 100 + '%"></i></div><small aria-hidden="true">' + h(monthName(item.month, true)) + '</small></div>';
    }).join('') + '</div>';
}
function categoryLabel(item) {
  return (item.type === 'income' ? F.sources : F.categories)[item.category];
}
function table(items, editable = false) {
  if (!items.length) return empty(editable ? 'Belum ada transaksi yang cocok dengan filter.' : 'Belum ada transaksi pada periode ini.');
  return '<div class="table-scroll"><table><thead><tr><th>Transaksi</th><th>Tanggal</th><th class="numeric">Nominal</th>' +
    (editable ? '<th>Aksi</th>' : '') + '</tr></thead><tbody>' + items.map((item) =>
      '<tr><td><strong>' + h(item.name) + '</strong><small class="subline">' + h(categoryLabel(item)) +
      (editable && item.note ? ' · ' + h(item.note) : '') + '</small></td><td>' + h(dateName(item.date)) +
      '</td><td class="numeric amount ' + (item.type === 'income' ? 'positive' : 'negative') + '">' +
      (item.type === 'income' ? '+' : '−') + idr(item.amount) + '</td>' +
      (editable ? '<td><div class="row-actions">' + action('Ubah', 'edit-tx', item.id, 'text-button') +
        action('Hapus', 'delete-tx', item.id, 'text-button destructive') + '</div></td>' : '') + '</tr>'
    ).join('') + '</tbody></table></div>';
}
function noticeList(items) {
  return items.length ? '<div class="notices">' + items.map((item) =>
    '<div class="notice ' + item.status + '"><strong>' + h(item.title) + '</strong><p>' + h(item.message) + '</p></div>'
  ).join('') + '</div>' : empty('Rekomendasi akan muncul saat transaksi dan anggaran memberi cukup informasi.');
}
function dashboard(summary, previous) {
  const recommendations = F.recommendations(summary, previous);
  return stats(summary) + '<div class="grid-two">' +
    card('Pengeluaran per kategori', breakdown(summary)) + card('Tren enam bulan', trend()) +
    card('Transaksi terbaru', table(summary.transactions.slice(0, 5)), '<a href="#transaksi">Lihat semua</a>') +
    card('Rekomendasi otomatis', noticeList(recommendations.slice(0, 3)), '<a href="#analisis">Lihat analisis</a>') + '</div>';
}
function filterTransactions(summary) {
  const query = filters.query.trim().toLocaleLowerCase('id-ID');
  return summary.transactions.filter((item) =>
    (filters.type === 'all' || item.type === filters.type) &&
    (filters.category === 'all' || item.type + ':' + item.category === filters.category) &&
    (!filters.date || item.date === filters.date) &&
    (!query || [item.name, item.note, categoryLabel(item)].join(' ').toLocaleLowerCase('id-ID').includes(query))
  );
}
function transactionPage(summary) {
  const categoryOptions = Object.fromEntries([
    ...Object.entries(F.sources).map(([key, value]) => ['income:' + key, value + ' (masuk)']),
    ...Object.entries(F.categories).map(([key, value]) => ['expense:' + key, value])
  ].filter(([key]) => filters.type === 'all' || key.startsWith(filters.type + ':')));
  return card('Riwayat transaksi', '<div class="filters"><label>Cari transaksi<input id="search-tx" type="search" value="' + h(filters.query) + '" placeholder="Cari nama atau catatan"></label><label>Jenis<select id="filter-type">' +
    options({ all:'Semua jenis', income:'Pemasukan', expense:'Pengeluaran' }, filters.type) + '</select></label><label>Kategori<select id="filter-category">' +
    options({ all:'Semua kategori', ...categoryOptions }, filters.category) + '</select></label><label>Tanggal<input id="filter-date" type="date" value="' + h(filters.date) +
    '"></label></div><div id="transaction-results">' + table(filterTransactions(summary), true) + '</div>', action('Unduh CSV', 'export-csv'));
}
function statusLabel(budget) {
  if (budget.category === 'savings') return budget.used > budget.limit ? 'Melebihi target' : budget.used === budget.limit ? 'Target tercapai' : 'Dalam proses';
  return budget.used > budget.limit ? 'Melebihi batas' : budget.used === budget.limit ? 'Mencapai batas' : budget.status === 'warning' ? 'Mendekati batas' : 'Aman';
}
function budgetList(summary, editable = true) {
  if (!summary.budgets.length) return empty('Belum ada anggaran pada periode ini.');
  return '<div class="budget-list">' + summary.budgets.map((item) =>
    '<div class="budget-row"><div class="budget-top"><strong>' + F.categories[item.category] + '</strong><span class="badge ' + item.status + '">' +
    statusLabel(item) + '</span></div><div class="budget-numbers"><span>' + idr(item.used) + ' dari ' + idr(item.limit) +
    '</span><strong>' + F.percentText(item.displayPercent) + '</strong></div><progress class="' + item.status + '" max="100" value="' +
    Math.min(item.percent, 100) + '" aria-label="Pemakaian anggaran ' + h(F.categories[item.category]) + '"></progress><div class="budget-bottom"><span>' +
    (item.remaining < 0 ? 'Selisih ' : 'Sisa ') + idr(Math.abs(item.remaining)) + '</span>' +
    (editable ? '<div class="row-actions">' + action('Ubah', 'edit-budget', item.category, 'text-button') +
      action('Hapus', 'delete-budget', item.category, 'text-button destructive') + '</div>' : '') + '</div></div>'
  ).join('') + '</div>';
}
function budgetPage(summary) {
  return stats(summary) + card('Anggaran per kategori', budgetList(summary), action('Atur anggaran', 'new-budget', '', 'primary')) +
    card('Peringatan anggaran', noticeList(F.recommendations(summary, { spending: 0 }).filter((item) => item.status !== 'safe')));
}
function analysisPage(summary, previous) {
  const model = window.SpendWiseModel;
  const profile = F.inferProfile(summary, model);
  const modelDetails = model ? '<p class="muted">K-means mempelajari komposisi pengeluaran dari ' + model.samples + ' profil pada dataset referensi mahasiswa. Hasil eksplorasi ini tidak mewakili tolok ukur mahasiswa Indonesia.</p>' : '';
  const modelBody = profile ? '<p><strong>Kategori dominan pada kelompok terdekat</strong></p><p>' +
    h(profile.dominant.map((key) => F.categories[key]).join(' dan ')) + '.</p>' + modelDetails :
    empty('Profil tampil setelah ada minimal lima pengeluaran dan pola yang cukup dekat dengan dataset referensi.') + modelDetails;
  const extremes = summary.ranked.length ? '<dl class="facts"><div><dt>Pengeluaran terbesar</dt><dd>' +
    F.categories[summary.ranked[0][0]] + ' · ' + idr(summary.ranked[0][1]) + '</dd></div><div><dt>Pengeluaran terkecil yang tercatat</dt><dd>' +
    F.categories[summary.ranked.at(-1)[0]] + ' · ' + idr(summary.ranked.at(-1)[1]) + '</dd></div><div><dt>Pengeluaran bulan lalu</dt><dd>' +
    idr(previous.spending) + '</dd></div></dl>' : '';
  return '<div class="grid-two">' + card('Pengeluaran per kategori', breakdown(summary) + extremes) + card('Tren enam bulan', trend()) +
    card('Rekomendasi otomatis', noticeList(F.recommendations(summary, previous))) + card('Profil belanja ML', modelBody) + '</div>';
}
function reportPage(summary, previous) {
  return (inDemo ? '<p class="print-note">Laporan ini menggunakan data simulasi.</p>' : '') +
    stats(summary) + '<div class="report-actions">' + action('Cetak atau simpan PDF', 'print', '', 'primary') + action('Unduh transaksi CSV', 'export-csv') +
    '</div><div class="grid-two">' + card('Rangkuman periode', '<dl class="facts"><div><dt>Bulan</dt><dd>' + h(monthName(period)) +
    '</dd></div><div><dt>Tabungan dialokasikan</dt><dd>' + idr(summary.savings) +
    '</dd></div><div><dt>Anggaran terpakai</dt><dd>' + (summary.budget ? F.percentText(F.budgetPercent(summary.budgetUsed, summary.budget)) : 'Belum diatur') +
    '</dd></div><div><dt>Pengeluaran terbesar</dt><dd>' + (summary.ranked.length ? F.categories[summary.ranked[0][0]] + ' · ' + idr(summary.ranked[0][1]) : 'Belum ada') +
    '</dd></div></dl>') + card('Rekomendasi otomatis', noticeList(F.recommendations(summary, previous))) +
    '</div>' + card('Anggaran dan realisasi', budgetList(summary, false)) + card('Transaksi periode ini', table(summary.transactions));
}
function settingsPage() {
  const retail = window.SpendWiseModel?.retail ?? [];
  return card('Data perangkat', '<p>Transaksi dan anggaran pribadi tersimpan di browser ini. Unduh cadangan untuk memindahkannya ke perangkat lain.</p><div class="actions">' +
    action('Unduh cadangan JSON', 'backup') + action('Pulihkan cadangan', 'restore') +
    action(inDemo ? 'Buka data pribadi' : 'Lihat data contoh', 'switch-mode') +
    action('Hapus data pribadi', 'reset', '', 'secondary destructive') + '</div>') +
    card('Tentang data referensi', '<p>Dataset mahasiswa digunakan untuk mengelompokkan pola komposisi pengeluaran. Dua dataset ritel dipakai untuk audit cakupan data dan tidak masuk ke model mahasiswa.</p>' +
    '<ul class="reference-list">' + retail.map((item) => '<li><code>' + h(item.name) + '</code> · ' + item.rows.toLocaleString('id-ID') +
    ' baris · ' + item.missingAmounts.toLocaleString('id-ID') + ' nominal kosong</li>').join('') + '</ul>' +
    '<p>Kurs dataset <strong>USD 1 = Rp18.380</strong> pada 8 Desember 2026. Transaksi pengguna dicatat langsung dalam rupiah. <a href="https://www.bi.go.id/id/statistik/informasi-kurs/jisdor/Default.aspx">Bank Indonesia JISDOR</a></p>');
}

function render() {
  const name = route();
  $('navigation').innerHTML = Object.entries(pages).map(([key, [label, , symbol]]) =>
    '<a href="#' + key + '"' + (key === name ? ' aria-current="page"' : '') + '>' + icon(symbol) + '<span>' + label + '</span></a>'
  ).join('');
  $('page-title').textContent = pages[name][0];
  $('page-description').textContent = pages[name][1];
  document.title = pages[name][0] + ' · SpendWise';
  $('period').value = period;
  $('demo-banner').hidden = !inDemo && !bootError;
  $('demo-banner').innerHTML = bootError ? '<strong>' + h(bootError) + '</strong>' :
    '<div><strong>Mode contoh</strong><span>Jelajahi pencatatan dengan data simulasi.</span></div>' + action('Mulai catatan pribadi', 'switch-mode');
  const current = F.summarize(data(), period);
  const previous = F.summarize(data(), F.shiftMonth(period, -1));
  const pageContent = { ringkasan: dashboard, transaksi: transactionPage, anggaran: budgetPage,
    analisis: analysisPage, laporan: reportPage, pengaturan: settingsPage };
  $('view').innerHTML = pageContent[name](current, previous);
}
function notify(message) {
  window.clearTimeout(feedbackTimer);
  $('feedback').textContent = message;
  feedbackTimer = window.setTimeout(() => { $('feedback').textContent = ''; }, 4500);
}
function commit(next, recover = false) {
  const verified = F.normalize(next);
  if (inDemo && !recover) { sample = verified; return; }
  if (bootError && !recover) throw new Error('Pulihkan cadangan atau hapus data lama terlebih dahulu.');
  try { localStorage.setItem(storageKey, JSON.stringify(verified)); }
  catch { throw new Error('Browser gagal menyimpan data. Periksa apakah penyimpanan tersedia.'); }
  personal = verified;
  bootError = '';
}
function showEditor(kind, key) {
  const current = data();
  const editing = key !== '';
  if (kind === 'transaction') {
    const item = current.transactions.find((entry) => entry.id === key) ??
      { type: 'expense', category: 'food', date: today.startsWith(period) ? today : period + '-01' };
    $('editor-title').textContent = editing ? 'Ubah transaksi' : 'Catat transaksi';
    $('editor-fields').innerHTML = '<div class="form-grid"><label>Jenis<select name="type" id="tx-type">' +
      options({ expense:'Pengeluaran', income:'Pemasukan' }, item.type) +
      '</select></label><label id="category-field"><span id="category-caption">' + (item.type === 'income' ? 'Sumber' : 'Kategori') +
      '</span><select name="category" id="tx-category">' +
      options(item.type === 'income' ? F.sources : F.categories, item.category) +
      '</select></label><label class="full">Nama transaksi<input name="name" required maxlength="90" value="' + h(item.name) +
      '" placeholder="Misalnya makan siang"></label><label>Nominal (Rp)<input name="amount" required inputmode="numeric" pattern="[0-9]+" maxlength="12" value="' + h(item.amount) +
      '" placeholder="50000"></label><label>Tanggal<input name="date" type="date" required min="1900-01-01" max="9999-12-31" value="' + h(item.date) +
      '"></label><label class="full">Catatan (opsional)<textarea name="note" maxlength="250">' + h(item.note) + '</textarea></label></div>';
  } else {
    const limits = current.budgets[period] ?? {};
    const available = editing ? { [key]: F.categories[key] } : Object.fromEntries(Object.entries(F.categories).filter(([category]) => !Object.hasOwn(limits, category)));
    if (!Object.keys(available).length) { notify('Semua kategori sudah punya anggaran. Gunakan tombol Ubah untuk menyesuaikan nominal.'); return; }
    $('editor-title').textContent = editing ? 'Ubah anggaran' : 'Atur anggaran';
    $('editor-fields').innerHTML = '<div class="form-grid"><label>Kategori<select name="category">' +
      options(available, key) + '</select></label><label>Batas anggaran (Rp)<input name="amount" required inputmode="numeric" pattern="[0-9]+" maxlength="12" value="' +
      h(limits[key]) + '" placeholder="500000"></label></div><p class="muted">Periode ' + h(monthName(period)) + '</p>';
  }
  editorState = { kind, key };
  $('editor-error').textContent = '';
  $('editor').showModal();
}
function download(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function switchMode() {
  if (!inDemo) sample = F.demo(period);
  inDemo = !inDemo;
  if (!inDemo) {
    try { localStorage.setItem(personalModeKey, 'yes'); }
    catch { /* Saving a transaction will report an unavailable storage area. */ }
  }
  filters = { type: 'all', category: 'all', query: '', date: '' };
  render();
  notify(inDemo ? 'Mode contoh aktif.' : 'Mode catatan pribadi aktif.');
}
function handleAction(name, key) {
  switch (name) {
    case 'new-tx': return showEditor('transaction', '');
    case 'edit-tx': return showEditor('transaction', key);
    case 'new-budget': return showEditor('budget', '');
    case 'edit-budget': return showEditor('budget', key);
    case 'close': return $('editor').close();
    case 'switch-mode': return switchMode();
    case 'print': return window.print();
    case 'export-csv': {
      const summary = F.summarize(data(), period);
      download('spendwise-' + period + '.csv', F.exportCsv(route() === 'transaksi' ? filterTransactions(summary) : summary.transactions), 'text/csv;charset=utf-8');
      return;
    }
    case 'backup': return download('spendwise-cadangan-' + localDate() + '.json', JSON.stringify(personal, null, 2), 'application/json');
    case 'restore': return $('backup-file').click();
    case 'delete-tx':
    case 'delete-budget': {
      if (!window.confirm(name === 'delete-tx' ? 'Hapus transaksi ini?' : 'Hapus anggaran kategori ini?')) return;
      const next = structuredClone(data());
      if (name === 'delete-tx') next.transactions = next.transactions.filter((item) => item.id !== key);
      else if (next.budgets[period]) {
        delete next.budgets[period][key];
        if (!Object.keys(next.budgets[period]).length) delete next.budgets[period];
      }
      commit(next);
      render();
      notify('Data dihapus.');
      return;
    }
    case 'reset':
      if (window.confirm('Hapus seluruh transaksi dan anggaran pribadi di browser ini?')) {
        commit(F.empty(), true);
        inDemo = false;
        render();
        notify('Data pribadi dihapus.');
      }
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  try { handleAction(button.dataset.action, button.dataset.key ?? ''); }
  catch (error) { notify(error.message); }
});
$('add-transaction').addEventListener('click', () => showEditor('transaction', ''));
$('period').addEventListener('change', (event) => {
  if (!F.validMonth(event.target.value)) { event.target.value = period; return; }
  period = event.target.value;
  filters.date = '';
  render();
});
$('view').addEventListener('input', (event) => {
  if (event.target.id !== 'search-tx') return;
  filters.query = event.target.value;
  $('transaction-results').innerHTML = table(filterTransactions(F.summarize(data(), period)), true);
});
$('view').addEventListener('change', (event) => {
  const key = ({ 'filter-type':'type', 'filter-category':'category', 'filter-date':'date' })[event.target.id];
  if (!key) return;
  filters[key] = event.target.value;
  if (key === 'type') filters.category = 'all';
  const focus = event.target.id;
  render();
  $(focus)?.focus();
});
$('editor-form').addEventListener('change', (event) => {
  if (event.target.id !== 'tx-type') return;
  const income = event.target.value === 'income';
  $('category-caption').textContent = income ? 'Sumber' : 'Kategori';
  $('tx-category').innerHTML = options(income ? F.sources : F.categories);
});
$('editor-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!editorState) return;
  const fields = Object.fromEntries(new FormData(event.currentTarget));
  const next = structuredClone(data());
  const { kind, key } = editorState;
  try {
    let targetPeriod = period;
    if (kind === 'transaction') {
      const id = key || (globalThis.crypto?.randomUUID?.() ?? 'tx-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      const item = F.transaction({ ...fields, id });
      const index = next.transactions.findIndex((entry) => entry.id === key);
      if (index === -1) next.transactions.push(item);
      else next.transactions[index] = item;
      targetPeriod = item.date.slice(0, 7);
    } else {
      if (!Object.hasOwn(F.categories, fields.category)) throw new Error('Pilih kategori anggaran.');
      (next.budgets[period] ??= {})[fields.category] = F.amount(fields.amount);
    }
    commit(next);
    if (targetPeriod !== period) filters.date = '';
    period = targetPeriod;
    $('editor').close();
    render();
    notify(inDemo ? 'Tersimpan untuk sesi data contoh.' : 'Data tersimpan.');
  } catch (error) { $('editor-error').textContent = error.message; }
});
$('backup-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 10_000_000) throw new Error('Ukuran cadangan melebihi 10 MB.');
    const restored = F.normalize(JSON.parse(await file.text()));
    if (!window.confirm('Ganti data pribadi saat ini dengan isi cadangan?')) return;
    commit(restored, true);
    inDemo = false;
    render();
    notify('Cadangan berhasil dipulihkan.');
  } catch (error) { notify('Cadangan gagal dipulihkan. ' + error.message); }
});
window.addEventListener('hashchange', () => {
  render();
  $('main').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
render();
