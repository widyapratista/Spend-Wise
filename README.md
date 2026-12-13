# SpendWise

SpendWise membantu mahasiswa Indonesia mencatat pemasukan, pengeluaran, dan tabungan, mengatur anggaran per kategori, serta membaca laporan bulanan. Aplikasi ini berjalan di browser dan dapat dicoba tanpa akun atau API berbayar.

## Jalankan

Cara tercepat adalah membuka **SpendWise_Demo.html** di browser. Mode contoh berisi transaksi simulasi. Pilih **Mulai catatan pribadi** untuk pencatatan sendiri. Untuk pencatatan pribadi, gunakan server lokal agar asal penyimpanan browser konsisten.

```powershell
npm start
```

Buka `http://127.0.0.1:4177`. Gunakan URL dan browser yang sama untuk membuka kembali catatan. Untuk memindahkannya, gunakan Pengaturan → Unduh cadangan JSON dan Pulihkan cadangan.

```powershell
npm test
npm run build
```

Build menghasilkan `dist/` yang bisa diunggah sebagai website statis dan `SpendWise_Demo.html` yang mandiri. Tidak perlu `npm install`. Verifikasi pada Node.js 24.21.0 dan Python 3.9.13. Server bawaan ditujukan untuk penggunaan lokal.

## Fitur dan perhitungan

- **Ringkasan** menampilkan pemasukan, pengeluaran, saldo tersedia, anggaran, transaksi terkini, grafik kategori, dan tren enam bulan.
- **Transaksi** mendukung tambah, ubah, hapus, pencarian, filter jenis/kategori/tanggal, dan ekspor CSV hasil filter.
- **Anggaran** disimpan per bulan dan kategori. Pengeluaran di bawah 80% berstatus Aman, 80% sampai di bawah 100% Mendekati batas, 100% Mencapai batas, dan lebih dari 100% Melebihi batas. Tabungan diperlakukan sebagai target alokasi.
- **Analisis** menampilkan kategori terbesar dan terkecil yang benar-benar tercatat, tren, rekomendasi berbasis aturan, dan profil pola belanja dari model yang berjalan lokal.
- **Laporan** menghitung pemasukan, pengeluaran, tabungan, saldo, penggunaan anggaran, dan realisasi per kategori dari data periode yang sama. Browser dapat mencetak atau menyimpan laporan sebagai PDF.
- **Pengaturan** mendukung cadangan/pemulihan JSON, mode contoh, audit dataset, dan penghapusan catatan pribadi dengan konfirmasi.

Saldo tersedia adalah pemasukan dikurangi pengeluaran dan transfer tabungan dalam bulan terpilih. Transfer tabungan mengurangi saldo tersedia satu kali dan dicatat terpisah dari pengeluaran konsumsi. Anggaran terpakai hanya menjumlahkan realisasi kategori yang diberi anggaran. Nominal dicatat sebagai rupiah bulat dan tampil dalam format Indonesia. Mode contoh bersifat sementara. Catatan pribadi tersimpan di browser dan origin yang sama. Aplikasi belum memiliki akun, sinkronisasi perangkat, atau database bersama.

## Dataset dan model

Kurs konversi dataset USD ke IDR adalah **Rp18.380 per USD**, [JISDOR Bank Indonesia, 8 Desember 2026](https://www.bi.go.id/id/statistik/informasi-kurs/jisdor/Default.aspx). Kurs ini adalah snapshot konversi. Data contoh aplikasi ditulis dalam rupiah dan transaksi pengguna dicatat langsung dalam rupiah.

| Dataset yang disediakan tim | Peran |
|---|---|
| `archive/student_spending (1).csv` | Data referensi model K-means, 1.000 profil. |
| `archive 2/customer_shopping_behavior.csv` | Audit data ritel, 5.050 baris, 5.000 ID unik, 556 nominal kosong. |
| `archive 3/shopping_trends.csv` | Audit data ritel, 3.900 baris, tanpa nominal kosong. Semua 3.900 ID tumpang tindih dengan file sebelumnya. |

Skrip menggunakan proporsi sembilan kategori. Kolom `tuition` dikeluarkan agar tidak diasumsikan satu periode dengan pengeluaran rutin. Kategori Pendidikan pada model menggunakan `books_supplies`. Pembagian latih/uji memakai seed 42 dan menghasilkan 800/200 profil. Nilai silhouette holdout 0,161 menunjukkan pemisahan klaster lemah. Rata-rata jarak kuadrat holdout 0,008337, dibanding 0,013646 untuk rata-rata seluruh data latih sebagai satu pusat. Hasil bersifat eksploratif dan belum divalidasi pada mahasiswa Indonesia. Profil personal muncul setelah minimal lima pengeluaran yang relevan dan dapat ditahan bila jaraknya terlalu jauh. Rekomendasi anggaran menggunakan aturan terpisah.

Untuk mereproduksi model dari folder proyek asli:

```powershell
python scripts/train_model.py --student '..\archive\student_spending (1).csv' --behavior '..\archive 2\customer_shopping_behavior.csv' --trends '..\archive 3\shopping_trends.csv'
npm test
npm run build
```

CSV asli dan CSV hasil konversi tersedia terpisah. Model beku `model.js` sudah disertakan sehingga build/demo tetap berjalan tanpa CSV atau Python.

## Struktur

- `finance.js` memuat validasi, perhitungan, aturan rekomendasi, inferensi profil, data contoh, dan ekspor CSV.
- `app.js` menangani navigasi, tampilan, formulir, cadangan, dan penyimpanan perangkat.
- `index.html` dan `styles.css` memuat struktur antarmuka, gaya responsif, serta tampilan cetak.
- `scripts/` berisi server lokal, build, dan pelatihan ulang. `tests/` berisi tes perhitungan serta handler UI melalui DOM simulasi.

**Handoff:** baca `MASTER_PROMPT_CLAUDE_SPENDWISE.md` sebelum melakukan revisi.
