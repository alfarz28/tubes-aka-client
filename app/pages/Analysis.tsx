import { Link } from "react-router"

import { buttonVariants } from "~/components/ui/button"

const ITERATIVE_PSEUDOCODE = `function gcd_iterative(a, b):
    while b != 0:
        r = a mod b
        a = b
        b = r
    return a`

const RECURSIVE_PSEUDOCODE = `function gcd_recursive(a, b):
    if b == 0:
        return a
    return gcd_recursive(b, a mod b)`

export const meta = () => [
  { title: "Analisis & Kompleksitas Algoritma | Tubes AKA" },
  {
    name: "description",
    content:
      "Studi kasus Uber NYC, pseudocode Euclidean Iteratif vs Rekursif, dan analisis kelas kompleksitas waktu serta ruang.",
  },
]

export default function Analysis() {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Analisis Kompleksitas: Euclidean GCD Iteratif vs Rekursif
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Ringkasan teori, pseudocode, dan kelas kompleksitas asimtotik untuk
            studi kasus penyederhanaan rasio jarak antar titik lokasi pada
            dataset Uber NYC.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
            <Link
              to="/dashboard?scenario=real"
              className={buttonVariants({ size: "sm" })}
            >
              Mulai Pengujian
            </Link>
          <Link
            to="/compare"
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Bandingkan 3 Skenario
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          1. Deskripsi Studi Kasus Permasalahan
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Dataset <code>uber-raw-data-apr14.csv</code> memuat koordinat lokasi
          penjemputan (latitude, longitude). Dari tiga titik berurutan dibentuk
          dua jarak dalam satuan meter menggunakan rumus{" "}
          <strong className="text-foreground">Haversine</strong> (dibulatkan
          minimal <code>1</code> meter) menjadi pasangan bilangan bulat positif{" "}
          <code>(a, b)</code> sebanyak 282.257 pasangan unik. Untuk
          menyederhanakan rasio jarak <code>a : b</code> menjadi bentuk paling
          sederhana <code>(a / gcd) : (b / gcd)</code>, dicari Faktor
          Persekutuan Terbesar (FPB/GCD) menggunakan Algoritma Euclidean versi{" "}
          <strong className="text-foreground">Iteratif</strong> dan{" "}
          <strong className="text-foreground">Rekursif</strong>, lalu waktu
          eksekusi murninya diukur dalam skala nanodetik.
        </p>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--chart-1)]">
              2A. Algoritma Euclidean Iteratif
            </h2>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Space: O(1)
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{ITERATIVE_PSEUDOCODE}</code>
          </pre>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Memperbarui pasangan <code>(a, b)</code> di tempat menggunakan
            perulangan <code>while</code> sampai <code>b == 0</code>. Tidak ada
            pembuatan stack frame baru sehingga overhead eksekusi per langkah
            sangat rendah dan penggunaan memori konstan.
          </p>
        </article>

        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--chart-2)]">
              2B. Algoritma Euclidean Rekursif
            </h2>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Space: O(log m)
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{RECURSIVE_PSEUDOCODE}</code>
          </pre>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Memanggil dirinya sendiri dengan argumen <code>(b, a mod b)</code>{" "}
            hingga mencapai base case <code>b == 0</code>. Meski jumlah operasi
            modulo sama persis dengan versi iteratif, setiap level rekursi
            menambah <em>call stack frame</em> dan biaya pemanggilan fungsi.
          </p>
        </article>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          3. Tabel Kelas Kompleksitas Asimtotik (untuk n Pasangan Jarak)
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                <th scope="col" className="py-2.5 pr-4">
                  Skenario Uji
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Karakteristik Input
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Waktu / Pasangan
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Waktu Total (n pasangan)
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Ruang Iteratif
                </th>
                <th scope="col" className="py-2.5">
                  Ruang Rekursif
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs sm:text-sm">
              <tr>
                <td className="py-3 pr-4 font-medium text-foreground">
                  Best Case (<code>best</code>)
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Kelipatan langsung (<code>a % b == 0</code>), 1 langkah modulo
                </td>
                <td className="py-3 pr-4 font-mono">Ω(1)</td>
                <td className="py-3 pr-4 font-mono">Θ(n)</td>
                <td className="py-3 pr-4 font-mono text-[var(--chart-1)]">
                  O(1)
                </td>
                <td className="py-3 font-mono text-[var(--chart-2)]">O(1)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-foreground">
                  Average / Real (<code>real</code>)
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Jarak asli dataset Uber NYC (Haversine)
                </td>
                <td className="py-3 pr-4 font-mono">Θ(log(min(a, b)))</td>
                <td className="py-3 pr-4 font-mono">Θ(n log m)</td>
                <td className="py-3 pr-4 font-mono text-[var(--chart-1)]">
                  O(1)
                </td>
                <td className="py-3 font-mono text-[var(--chart-2)]">
                  O(log m)
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-foreground">
                  Worst Case (<code>worst</code>)
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Bilangan Fibonacci berurutan dekat batas u64 (Teorema Lamé,
                  ~90 langkah)
                </td>
                <td className="py-3 pr-4 font-mono">O(log M)</td>
                <td className="py-3 pr-4 font-mono">O(n log M)</td>
                <td className="py-3 pr-4 font-mono text-[var(--chart-1)]">
                  O(1)
                </td>
                <td className="py-3 font-mono text-[var(--chart-2)]">
                  O(log M)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          4. Inti Argumen Perbandingan Efisiensi
        </h2>
        <ul className="mt-2.5 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>
            <strong className="text-foreground">
              Kelas waktu asimtotik identik:
            </strong>{" "}
            keduanya melakukan urutan operasi modulo yang sama persis, sehingga
            kompleksitas waktunya sama-sama <code>O(n log m)</code>.
          </li>
          <li>
            <strong className="text-foreground">
              Pembeda nyata ada di konstanta &amp; kompleksitas ruang:
            </strong>{" "}
            di Python (yang tidak menerapkan <em>tail-call optimization</em>),
            versi rekursif harus mengalokasikan stack frame pada setiap langkah
            sebesar <code>O(log m)</code>. Akibatnya kurva running time rekursif
            berada di atas iteratif, paling kontras pada skenario{" "}
            <code>worst</code> (~90 kedalaman rekursi per pasangan) dan{" "}
            <code>n</code> besar.
          </li>
          <li>
            <strong className="text-foreground">
              Catatan pada n sangat kecil (n &lt;= 10):
            </strong>{" "}
            selisih waktu berada di skala nanodetik sehingga fluktuasi CPU atau{" "}
            <em>timer noise</em> dapat membuat urutan sesaat berbalik. Tren
            sebenarnya terlihat jelas mulai <code>n &gt;= 100</code>.
          </li>
          <li>
            <strong className="text-foreground">Kesimpulan pemilihan:</strong>{" "}
            untuk pemrosesan batch dataset lokasi berskala besar,{" "}
            <strong>Euclidean Iteratif</strong> lebih tepat karena memiliki
            waktu eksekusi lebih cepat secara konsisten dan memori konstan{" "}
            <code>O(1)</code>.
          </li>
        </ul>
      </section>
    </div>
  )
}
