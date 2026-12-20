# SimVSM Konstruksi

Aplikasi web **static (client-side only)** untuk bahan ajar Value Stream Mapping dan simulasi siklus sumber daya pada:

1. **Kolom beton in-situ** — produk diam, sumber daya bergerak (bekisting, crane, kru, pompa).
2. **Plant precast panel** — berdasarkan sensitivitas Halpin & Riggs Chapter 14.3 (jumlah kru dan form).

Status angka: **in-situ current state = data lapangan zona contoh** (dikalibrasi ke 0,8 kolom/hari); **precast = literatur Halpin**; **future state = asumsi skenario**. Antarmuka berbahasa Indonesia.

## Cara menjalankan

Tidak perlu build. Cukup sajikan folder ini sebagai static site:

```bash
# Python
python3 -m http.server 8765 --bind 127.0.0.1

# atau Node
npx --yes serve -l 8765
```

Uji otomatis (tanpa dependensi tambahan):

```bash
npm test
```

Buka `http://127.0.0.1:8765` di browser.

## Alur penggunaan

1. Dari **Beranda**, ikuti **Panduan langkah pertama** (atau tombol **Panduan** di header), lalu pilih operasi **In-Situ** atau **Precast**.
2. Di dalam operasi: **Current State** → baca narasi/resource & peta VSM → jalankan simulasi.
3. Baca **Interpretasi singkat** (bottleneck, lead time, WIP, saran langkah) sebelum mengulik grafik.
4. **Future State (wizard 3 fase):** (1) kapasitas → (2) kebijakan → (3) proses; banding otomatis vs Current State di bawah halaman.
5. **Ekspor:** unduh ringkasan `.txt`, metrik/banding `.csv`, atau PNG grafik untuk laporan.

### Sistem vs resource

- **Sistem:** throughput aliran, WIP total, lead time, utilisasi bottleneck.
- **Resource (in-situ):** utilisasi bekisting, crane, kru besi, kru bekisting; WIP rakit → setel → bekisting → inspeksi → cor → bongkar.
- **Resource (precast):** utilisasi form, kru, crane (Halpin); WIP pour/set, pull, curing, clean/return.

## Struktur

```
/
├── index.html
├── css/style.css
├── js/
│   ├── app.js          # navigasi & UI
│   ├── coach.js        # panduan, interpretasi hasil, ekspor
│   ├── simulator.js    # DES gaya CYCLONE + lookup Halpin
│   ├── vsm-map.js      # peta VSM simbol standar (SVG)
│   ├── charts.js       # Chart.js wrappers
│   └── data.js         # parameter skenario & tabel respons
├── data/scenarios.json
├── docs/               # salinan spesifikasi berversi
└── README.md
```

## Referensi spesifikasi

- Blueprint VSM Simulasi Kolom Beton (18 Nov 2026)
- Bahan Ajar VSM Simulasi Operasi Berulang (18 Nov 2026)
- Blueprint Teknis Aplikasi VSM Simulasi (18 Nov 2026)
- Halpin & Riggs — Planning and Analysis of Construction Operations, Ch. 14.3

## Catatan teknis

- Tanpa backend, API, autentikasi, atau database.
- Chart.js dimuat dari CDN.
- Simulasi in-situ: DES seed 42, warm-up 80 jam, horizon 800 jam, kalibrasi output lapangan.
- Simulasi precast: tabel Halpin 14.4–14.8; WIP = TH × LT (elemen); deret waktu deterministik.
- Amortisasi investasi: 60 hari untuk kedua kasus.
