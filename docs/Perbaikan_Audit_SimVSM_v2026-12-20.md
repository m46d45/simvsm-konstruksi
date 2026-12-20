# Perbaikan audit SimVSM Konstruksi — 20 Desember 2026

Salinan berversi untuk disalin ke Google Drive (folder bidang) dan dicatat di tab INDEKS Pelacak Abduh.

## Sumber

- Audit: `audit-simvsm-v1` (20 Desember 2026)
- Blueprint VSM kolom beton rev 18 Nov 2026
- Bahan ajar VSM operasi berulang rev 18 Nov 2026
- Blueprint teknis aplikasi rev 18 Nov 2026
- Data lapangan in-situ 18 Nov 2026
- Halpin & Riggs Ch. 14.3 Tabel 14.3–14.8
- Glosarium terkunci: **pengungkit** (bukan “tuas”)
- Resep `5.4` / Lampiran `A.7`: `sprint2c-resep-eksperimen-simulasi-v2.md`

## Parameter baku

| Item | Nilai |
|---|---|
| Seed in-situ | 42 |
| Seed precast | 7 |
| Warm-up in-situ | 80 jam |
| Horizon in-situ | 800 jam |
| Horizon precast | 40 jam |
| Kalibrasi residual CS | 15 jam (agar TH CS = 0,80 kolom/hari) |
| Takt in-situ (bahan ajar) | 4 jam/kolom (16 jam / 4 kolom) |
| Amortisasi investasi | 60 hari (in-situ dan precast) |
| Satuan WIP precast | elemen (`WIP = TH × LT`) |
| Satuan WIP in-situ | kolom |

Unsur acak in-situ hanya gesekan crane `W.crane × 0,2 × rng(seed)`.

## Tabel keluaran terverifikasi (bahan A.7)

### In-situ (seed 42, warm-up 80 jam, horizon 800 jam)

| Skenario | TH (kolom/hari) | LT (jam) | WIP (kolom) | PT (jam) | VA | Bottleneck |
|---|---|---|---|---|---|---|
| CS | 0,80 | 40,29 | 4,00 | 10,10 | 25,1% | Bekisting |
| A (+1 bekisting) | 1,00 | 40,32 | 5,00 | 10,10 | 25,0% | Bekisting |
| B (inspeksi terjadwal + cor kelompok) | 1,07 | 30,24 | 4,00 | 10,10 | 33,4% | Bekisting |
| C (A + pull) | 1,39 | 29,14 | 5,00 | 9,70 | 33,3% | Bekisting |
| D (truck mixer + pompa) | 0,93 | 34,45 | 4,00 | 9,90 | 28,7% | Bekisting |
| Wizard bekisting 6 | 1,20 | 40,89 | 6,00 | 10,10 | 24,7% | Bekisting |
| Wizard bekisting 6 + pull | 1,20 | 40,89 | 6,00 | 10,10 | 24,7% | Bekisting |

Output aktual lapangan CS tetap 0,8 kolom/hari dan hanya tampil pada Current State.

### Precast (tabel Halpin; WIP elemen)

| Kru/form | TH (el/jam) | LT (jam) | WIP = TH×LT | PT (jam) | VA | Bottleneck |
|---|---|---|---|---|---|---|
| 2/2 | 7,98 | 9,53 | 76,03 | 4,58 | 48,1% | Form |
| 2/4 | 12,01 | 12,38 | 148,68 | 4,58 | 37,0% | Kru |
| 3/6 | 17,02 | 14,37 | 244,55 | 4,58 | 31,9% | Kru |
| 4/8 | 18,56 | 16,05 | 297,86 | 4,58 | 28,6% | Crane |
| 5/8 | 18,01 | 16,45 | 296,26 | 4,58 | 27,9% | Crane |
| CS + ringkas siklus | 7,98 | 9,06 | 72,26 | 4,13 | 45,6% | Form |
| CS + prioritas pull | 7,98 | 9,53 | 76,03 | 4,58 | 48,1% | Form |

Laju precast tidak dikali 1,04/1,02. Preset proses hanya mengubah CT (asumsi non-Halpin).

## Catatan kalibrasi K2

DES tanpa kalibrasi menghasilkan ~1,25 kolom/hari pada horizon tunak, karena LT model ~25 jam dengan WIP = 4 set. Output lapangan 0,8 kolom/hari menyiratkan LT ≈ 40 jam. Selisih itu dimasukkan sebagai tunggu residual kalibrasi 15 jam, dicantumkan di aplikasi, dan dipakai juga pada future state agar perbaikan tetap dibandingkan terhadap baseline yang sama.

## Uji

`npm test` → `tests/audit.test.js` (K1–K5, P1–P10, Halpin, Little, seed, peta vs kartu, ekspor).
