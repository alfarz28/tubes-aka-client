import type { RatioSample } from "~/api";

// Rendering every sample (up to the whole dataset, twice for desktop + mobile) freezes the tab.
const MAX_RENDERED_SAMPLES = 500;

export function SamplesTable({ samples }: { samples: RatioSample[] }) {
  const shown = samples.slice(0, MAX_RENDERED_SAMPLES);
  return (
    <div className="flex flex-col gap-3">
      {samples.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          Tidak ada contoh FPB karena jumlahnya diisi 0. Isi angka lebih dari
          0, lalu jalankan pengujian lagi.
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Contoh dari ukuran data terbesar. Tiap baris menunjukkan rasio a : b
            sebelum dan sesudah dibagi FPB. Menampilkan{" "}
            {shown.length.toLocaleString("id-ID")}
            {shown.length < samples.length &&
              ` dari ${samples.length.toLocaleString("id-ID")}`}{" "}
            contoh.
          </p>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th scope="col" className="py-2.5 pr-4">
                    #
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right">
                    a
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right">
                    b
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right">
                    FPB(a, b)
                  </th>
                  <th scope="col" className="py-2.5 text-right">
                    Rasio sederhana
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((sample, index) => (
                  <tr
                    key={`${index}-${sample.a}-${sample.b}`}
                    className="hover:bg-muted/30"
                  >
                    <td className="py-2 pr-4 tabular-nums text-muted-foreground">
                      {index + 1}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {sample.a.toLocaleString("id-ID")}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {sample.b.toLocaleString("id-ID")}
                    </td>
                    <td className="py-2 pr-4 text-right font-medium tabular-nums text-[var(--chart-1)]">
                      {sample.gcd.toLocaleString("id-ID")}
                    </td>
                    <td className="py-2 text-right font-medium tabular-nums">
                      {sample.ratio_a.toLocaleString("id-ID")} :{" "}
                      {sample.ratio_b.toLocaleString("id-ID")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-2.5 md:hidden">
            {shown.map((sample, index) => (
              <li
                key={`${index}-${sample.a}-${sample.b}`}
                className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
              >
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Contoh {index + 1}</span>
                  <span className="font-medium tabular-nums text-[var(--chart-1)]">
                    FPB = {sample.gcd.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between font-medium tabular-nums text-foreground">
                  <span>
                    {sample.a.toLocaleString("id-ID")} :{" "}
                    {sample.b.toLocaleString("id-ID")}
                  </span>
                  <span>
                    {sample.ratio_a.toLocaleString("id-ID")} :{" "}
                    {sample.ratio_b.toLocaleString("id-ID")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
