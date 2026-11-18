# Blueprint Teknis Aplikasi Simulasi VSM
Operasi Konstruksi Berulang (Kolom In-Situ & Plant Precast)

**Versi:** 18 November 2026  
**Sumber:** Google Drive — `Blueprint_Teknis_Aplikasi_VSM_Simulasi_rev18Nov2026.docx`  
**Catatan:** Salinan berversi untuk repo. Semua angka bersifat ilustrasi sampai diganti data lapangan.

## Ringkasan

Aplikasi web static (client-side only) untuk mahasiswa:

1. Simulasi current state (kolom in-situ & plant precast)
2. Identifikasi bottleneck dan waste
3. Pilih skenario future state
4. Bandingkan produktivitas, lead time, utilisasi, biaya, investasi, unit price

## Tech Stack

- HTML + CSS + Vanilla JS
- Chart.js
- Discrete-event simulation (gaya CYCLONE)
- Tanpa backend / API / database

## Struktur Folder

```
/
├── index.html
├── css/style.css
├── js/app.js, simulator.js, charts.js, data.js
├── data/scenarios.json
└── README.md
```

## Kasus

### Kolom In-Situ

- Unit: 1 kolom; zona contoh: 4 kolom
- Current: 4 set bekisting, CT rakit 3 / setel 4 / inspeksi 0.5 / cor 1 / bongkar 2 jam
- Skenario A–D: tambah bekisting, inspeksi terjadwal, kombinasi pull, truck mixer+pompa

### Plant Precast (Halpin 14.3)

- Variabel: kru 2–5, form 2–8
- Current contoh: 2 kru + 2 form → ~7.98 elemen/jam
- Tabel respons Halpin untuk produktivitas, idle kru, delay form, curing, crane
