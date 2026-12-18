# Tubes AKA: Client

Frontend untuk membandingkan running time Euclidean GCD **iteratif vs rekursif**
(best case, worst case/Lamé, data asli Uber NYC, dan data sendiri). Semua
perhitungan dilakukan backend FastAPI (`GET/POST /api/benchmark`); repo ini hanya UI.

## Halaman

- `/dashboard?scenario=real|best|worst|custom`: satu kasus, berisi grafik, tabel, dan contoh FPB
- `/compare`: tiga kasus sekaligus dengan ukuran data yang sama
- `/analisis`: teori dan pseudocode

## Menjalankan

```bash
npm install
echo "BASE_URL=http://localhost:8000" > .env   # alamat backend FastAPI
npm run dev                                    # http://localhost:5173
```

`BASE_URL` dimasukkan ke bundle saat build, jadi ubah `.env` lalu restart/build ulang.

## Perintah lain

```bash
npm test           # test parser CSV (app/lib/parse-csv.test.ts)
npm run typecheck
npm run build && npm start
```

## Docker

```bash
docker build --build-arg BASE_URL=http://alamat-backend:8000 -t tubes-aka-client .
docker run -p 3000:3000 tubes-aka-client
```
