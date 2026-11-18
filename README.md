# SimVSM Konstruksi

Aplikasi web **static (client-side only)** untuk bahan ajar Value Stream Mapping dan simulasi siklus sumber daya pada:

1. **Kolom beton in-situ** — produk diam, sumber daya bergerak (bekisting, crane, kru, pompa).
2. **Plant precast panel** — berdasarkan sensitivitas Halpin & Riggs Chapter 14.3 (jumlah kru dan form).

Semua angka bersifat **contoh / ilustrasi** sampai diganti data lapangan. Antarmuka berbahasa Indonesia.

## Cara menjalankan

Tidak perlu build. Cukup sajikan folder ini sebagai static site:

```bash
# Python
python3 -m http.server 8765 --bind 127.0.0.1

# atau Node
npx --yes serve -l 8765
```

Buka `http://127.0.0.1:8765` di browser.

## Alur penggunaan

1. Pilih kasus di beranda (In-Situ atau Precast).
2. Lihat **peta VSM standar** (process box, segitiga WIP, timeline VA/NVA, aliran info/material, return resource).
3. Jalankan **Current State** → lihat **indikator sistem** (throughput, WIP total, lead time, util bottleneck) dan **indikator resource** (utilisasi semua resource + WIP per stasiun), grafik, bottleneck & waste.
4. Pilih skenario **Future State** → jalankan (peta future state ikut ditampilkan).
5. Buka **Perbandingan** → tabel + empat grafik bar (produktivitas, lead time, utilisasi, unit price).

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
- Simulasi in-situ: discrete-event deterministik (seed tetap).
- Simulasi precast: memakai tabel respons Halpin (produktivitas, idle kru/crane, delay form/curing) plus deret waktu sintetis untuk grafik.
