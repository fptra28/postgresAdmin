# Postgres Admin Lite

Admin panel web ringan untuk PostgreSQL dengan alur kerja yang mirip phpMyAdmin:

- koneksi ke server PostgreSQL dari browser
- sidebar schema dan tabel
- browse isi tabel dengan pagination
- lihat struktur kolom, index, dan constraint
- SQL editor untuk query manual
- delete row berbasis primary key

## Stack

- Node.js
- Express
- `pg`
- HTML dan JavaScript vanilla
- Tailwind CSS via CDN

## Struktur

- [server.js](./server.js)
- [src/postgres-admin.js](./src/postgres-admin.js)
- [public/index.html](./public/index.html)
- [public/app.js](./public/app.js)

## Cara menjalankan

1. Install dependency:

   ```bash
   npm install
   ```

2. Jalankan server:

   ```bash
   npm run dev
   ```

3. Buka `http://localhost:3000`
4. Masukkan sendiri host server, port, database, user, dan password PostgreSQL pada dialog koneksi

## Catatan

- Session koneksi disimpan sementara di memory server. Ini cocok untuk local tool / internal tool, belum untuk deployment multi-user production.
- Endpoint query menerima satu statement SQL per request.
- Delete row hanya diaktifkan untuk tabel yang memiliki primary key.
- Saya belum menjalankan `npm install` atau `npm run dev`, jadi project ini belum diverifikasi runtime di environment ini.
