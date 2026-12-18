import * as React from "react";
import {
  AlertCircleIcon,
  DownloadIcon,
  PlayIcon,
  RefreshCwIcon,
  SquareIcon,
} from "lucide-react";

import { getBenchmark, type BenchmarkResponse } from "~/api";
import {
  BenchmarkChart,
  type AlgorithmFilter,
  type TimeUnit,
  type YAxisScale,
} from "~/components/benchmark-chart";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { useBenchmarkRequest } from "~/hooks/use-benchmark-request";
import { downloadCsv, formatTime } from "~/lib/format";

type TrioResult = {
  best: BenchmarkResponse;
  real: BenchmarkResponse;
  worst: BenchmarkResponse;
};

const DEFAULT_COMPARE_SIZES = "1,10,20,100,500,1000,5000,10000";

const downloadCompareCsv = (trio: TrioResult) =>
  downloadCsv(
    "perbandingan-best-real-worst.csv",
    [
      "size",
      "best_iter_us",
      "best_rec_us",
      "real_iter_us",
      "real_rec_us",
      "worst_iter_us",
      "worst_rec_us",
    ],
    trio.real.results.map((r, i) => {
      const b = trio.best.results[i];
      const w = trio.worst.results[i];
      return [
        r.size,
        b?.iterative_us ?? "",
        b?.recursive_us ?? "",
        r.iterative_us,
        r.recursive_us,
        w?.iterative_us ?? "",
        w?.recursive_us ?? "",
      ];
    }),
  );

export const meta = () => [
  { title: "Bandingkan 3 Kasus | Tubes AKA" },
  {
    name: "description",
    content:
      "Bandingkan waktu eksekusi Euclidean GCD iteratif dan rekursif pada kasus terbaik, data Uber NYC, dan kasus terburuk.",
  },
];

export default function CompareScenarios() {
  const [sizesInput, setSizesInput] = React.useState(DEFAULT_COMPARE_SIZES);
  const [unit, setUnit] = React.useState<TimeUnit>("us");
  const [yScale, setYScale] = React.useState<YAxisScale>("linear");
  const [algorithm, setAlgorithm] = React.useState<AlgorithmFilter>("both");

  const {
    data: trio,
    isLoading,
    elapsedSec,
    errorMsg,
    run,
    fail,
    cancel: cancelRequest,
  } = useBenchmarkRequest<TrioResult>();

  const runComparison = React.useCallback(
    (targetSizes: string) => {
      const sizes = targetSizes.trim();
      if (!sizes) {
        fail('Isi minimal satu ukuran data, misalnya "10,100,1000".');
        return;
      }
      const fetchScenario = (
        scenario: "best" | "real" | "worst",
        signal: AbortSignal,
      ) => getBenchmark({ scenario, sizes, sample_limit: 0 }, signal);
      // One at a time: parallel requests share the backend CPU and distort each other's timings.
      return run(async (signal) => {
        const best = await fetchScenario("best", signal);
        const real = await fetchScenario("real", signal);
        const worst = await fetchScenario("worst", signal);
        return { best, real, worst };
      }, "Perbandingan gagal karena server tidak merespons dengan benar. Pastikan backend menyala, lalu coba lagi.");
    },
    [fail, run],
  );

  React.useEffect(() => {
    void runComparison(DEFAULT_COMPARE_SIZES);
    return () => cancelRequest();
  }, [runComparison, cancelRequest]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Bandingkan 3 kasus
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Kasus terbaik, data Uber NYC, dan kasus terburuk diuji dengan
            ukuran data yang sama, jadi beda pertumbuhannya langsung terlihat.
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isLoading) void runComparison(sizesInput);
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="compare-sizes"
                  className="text-xs font-medium text-foreground"
                >
                  Ukuran data (n), pisahkan dengan koma
                </label>
              </div>
              <Input
                id="compare-sizes"
                value={sizesInput}
                onChange={(e) => setSizesInput(e.target.value)}
                disabled={isLoading}
                className="tabular-nums"
              />
              <p className="text-xs text-muted-foreground">
                Isi angka berapa saja, misalnya 50,500,20000.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                disabled={isLoading}
                className="min-h-11 md:min-h-8"
              >
                <PlayIcon aria-hidden="true" />
                {isLoading
                  ? `Mengukur 3 kasus (${elapsedSec} detik)`
                  : "Mulai perbandingan"}
              </Button>
              {isLoading && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={cancelRequest}
                  className="min-h-11 md:min-h-8"
                >
                  <SquareIcon aria-hidden="true" />
                  Batalkan
                </Button>
              )}
              {trio && !isLoading && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadCompareCsv(trio)}
                  className="min-h-11 md:min-h-8"
                >
                  <DownloadIcon aria-hidden="true" />
                  Unduh CSV
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground">Tampilkan:</span>
              {(
                [
                  { id: "both", label: "Keduanya" },
                  { id: "iterative", label: "Iteratif" },
                  { id: "recursive", label: "Rekursif" },
                ] as const
              ).map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  size="xs"
                  variant={algorithm === item.id ? "default" : "outline"}
                  aria-pressed={algorithm === item.id}
                  onClick={() => setAlgorithm(item.id)}
                  className="min-h-11 px-2.5 md:min-h-7"
                >
                  {item.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Skala sumbu Y:</span>
              {(["linear", "log"] as const).map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="xs"
                  variant={yScale === s ? "secondary" : "outline"}
                  aria-pressed={yScale === s}
                  onClick={() => setYScale(s)}
                  className="min-h-11 px-2.5 capitalize md:min-h-7"
                >
                  {s}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Satuan:</span>
              {(["us", "ns"] as const).map((u) => (
                <Button
                  key={u}
                  type="button"
                  size="xs"
                  variant={unit === u ? "secondary" : "outline"}
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                  className="min-h-11 min-w-11 md:min-h-7 md:min-w-9"
                >
                  {u === "us" ? "µs" : "ns"}
                </Button>
              ))}
            </div>
          </div>
        </form>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircleIcon
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errorMsg}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void runComparison(sizesInput)}
            className="min-h-11 md:min-h-8"
          >
            <RefreshCwIcon aria-hidden="true" />
            Coba lagi
          </Button>
        </div>
      )}

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="grid gap-4 lg:grid-cols-3"
        >
          {["Kasus terbaik", "Data Uber NYC", "Kasus terburuk"].map((name) => (
            <div
              key={name}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
            >
              <p className="text-sm font-medium text-muted-foreground">
                Mengukur {name}. Sudah {elapsedSec} detik.
              </p>
              <Skeleton className="h-64 w-full rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && !trio && !errorMsg && (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
          Belum ada hasil karena pengujian dibatalkan. Klik Mulai perbandingan
          untuk mengulang.
        </div>
      )}

      {!isLoading && trio && (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            {(
              [
                {
                  key: "best",
                  title: "Kasus terbaik (kelipatan)",
                  subtitle: "Ω(1) per pasangan • Θ(n) total",
                  res: trio.best,
                },
                {
                  key: "real",
                  title: "Data Uber NYC (kasus rata-rata)",
                  subtitle: "Θ(n log m)",
                  res: trio.real,
                },
                {
                  key: "worst",
                  title: "Kasus terburuk (Fibonacci)",
                  subtitle: "O(n log M), sekitar 90 langkah per pasangan",
                  res: trio.worst,
                },
              ] as const
            ).map((block) => (
              <section
                key={block.key}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4"
              >
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    {block.title}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {block.subtitle}
                  </p>
                </div>
                <BenchmarkChart
                  results={block.res.results}
                  unit={unit}
                  algorithm={algorithm}
                  yScale={yScale}
                />
              </section>
            ))}
          </div>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold text-foreground">
              Waktu ketiga kasus per ukuran data
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Dalam satuan{" "}
              {unit === "us" ? "mikrodetik (µs)" : "nanodetik (ns)"}.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th scope="col" className="py-2 pr-3">
                      n
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Terbaik (iter)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Terbaik (rek)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Uber (iter)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Uber (rek)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Terburuk (iter)
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Terburuk (rek)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {trio.real.results.map((realRow, idx) => {
                    const bestRow = trio.best.results[idx];
                    const worstRow = trio.worst.results[idx];
                    return (
                      <tr key={realRow.size} className="hover:bg-muted/30">
                        <td className="py-2 pr-3 font-medium">
                          {realRow.size.toLocaleString("id-ID")}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-1)]">
                          {bestRow
                            ? formatTime(
                                bestRow.iterative_ns,
                                bestRow.iterative_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-2)]">
                          {bestRow
                            ? formatTime(
                                bestRow.recursive_ns,
                                bestRow.recursive_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-1)]">
                          {formatTime(
                            realRow.iterative_ns,
                            realRow.iterative_us,
                            unit,
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-2)]">
                          {formatTime(
                            realRow.recursive_ns,
                            realRow.recursive_us,
                            unit,
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-1)]">
                          {worstRow
                            ? formatTime(
                                worstRow.iterative_ns,
                                worstRow.iterative_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 text-right text-[var(--chart-2)]">
                          {worstRow
                            ? formatTime(
                                worstRow.recursive_ns,
                                worstRow.recursive_us,
                                unit,
                              )
                            : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
