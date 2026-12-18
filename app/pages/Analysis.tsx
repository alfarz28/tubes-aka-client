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
  { title: "Teori dan Pseudocode | Tubes AKA" },
  {
    name: "description",
    content:
      "Pseudocode Euclidean GCD iteratif dan rekursif, serta kompleksitas waktu dan memorinya pada studi kasus Uber NYC.",
  },
]

export default function Analysis() {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Teori dan pseudocode
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Kenapa versi iteratif dan rekursif punya kompleksitas waktu yang
            sama, tapi waktu eksekusinya berbeda.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
            <Link
              to="/dashboard?scenario=real"
              className={buttonVariants({ size: "sm" })}
            >
              Uji dengan data Uber
            </Link>
          <Link
            to="/compare"
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Bandingkan 3 kasus
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          Studi kasus: menyederhanakan rasio jarak
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          File <code>uber-raw-data-apr14.csv</code> berisi koordinat titik
          jemput Uber (lintang dan bujur). Dari setiap tiga titik berurutan,
          kami hitung dua jarak dalam meter dengan rumus Haversine. Jaraknya
          dibulatkan, minimal 1 meter. Hasilnya 282.257 pasangan bilangan bulat{" "}
          <code>(a, b)</code>.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Rasio <code>a : b</code> disederhanakan menjadi{" "}
          <code>(a / FPB) : (b / FPB)</code>. FPB dicari dengan algoritma
          Euclidean versi iteratif dan rekursif. Waktu eksekusi keduanya
          diukur dalam nanodetik.
        </p>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--chart-1)]">
              Euclidean iteratif
            </h2>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Memori O(1)
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{ITERATIVE_PSEUDOCODE}</code>
          </pre>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Loop <code>while</code> mengganti nilai <code>(a, b)</code> sampai{" "}
            <code>b == 0</code>. Tidak ada stack frame baru, jadi biaya per
            langkah kecil dan memorinya tetap.
          </p>
        </article>

        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--chart-2)]">
              Euclidean rekursif
            </h2>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Memori O(log m)
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{RECURSIVE_PSEUDOCODE}</code>
          </pre>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Fungsi memanggil dirinya sendiri dengan <code>(b, a mod b)</code>{" "}
            sampai <code>b == 0</code>. Jumlah langkah modulonya sama dengan
            versi iteratif. Bedanya, setiap panggilan menambah satu stack frame
            dan biaya pemanggilan fungsi.
          </p>
        </article>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          Kompleksitas untuk n pasangan
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                <th scope="col" className="py-2.5 pr-4">
                  Kasus
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Ciri input
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Waktu per pasangan
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Waktu total
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Memori iteratif
                </th>
                <th scope="col" className="py-2.5">
                  Memori rekursif
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs sm:text-sm">
              <tr>
                <td className="py-3 pr-4 font-medium text-foreground">
                  Kasus terbaik
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Saling kelipatan (<code>a % b == 0</code>), 1 langkah modulo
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
                  Data Uber NYC (rata-rata)
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Jarak asli dari koordinat Uber (Haversine)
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
                  Kasus terburuk
                </td>
                <td className="py-3 pr-4 text-muted-foreground">
                  Bilangan Fibonacci berurutan mendekati batas u64 (Teorema
                  Lamé, sekitar 90 langkah)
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
          Mana yang lebih efisien?
        </h2>
        <div className="mt-2.5 space-y-2 text-sm leading-relaxed text-muted-foreground">
          <p>
            Dari sisi waktu, keduanya sama. Urutan operasi modulonya persis
            sama, jadi kompleksitas waktunya sama-sama <code>O(n log m)</code>.
          </p>
          <p>
            Bedanya ada di konstanta dan memori. Python tidak punya{" "}
            <em>tail-call optimization</em>, jadi versi rekursif membuat stack
            frame di setiap langkah, total <code>O(log m)</code>. Karena itu
            kurva rekursif selalu di atas iteratif. Selisihnya paling jelas di
            kasus terburuk (sekitar 90 level rekursi per pasangan) dan saat{" "}
            <code>n</code> besar.
          </p>
          <p>
            Pada <code>n</code> kecil (10 atau kurang), selisihnya hanya
            beberapa nanodetik. Noise dari CPU atau timer bisa membuat urutannya
            sesekali terbalik. Tren yang sebenarnya mulai terlihat dari{" "}
            <code>n</code> = 100.
          </p>
          <p>
            Untuk memproses data lokasi dalam jumlah besar,{" "}
            <strong className="text-foreground">
              Euclidean iteratif adalah pilihan yang lebih tepat
            </strong>
            : waktunya konsisten lebih cepat dan memorinya tetap{" "}
            <code>O(1)</code>.
          </p>
        </div>
      </section>
    </div>
  )
}
