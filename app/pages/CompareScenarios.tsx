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
import { ApiError, isRequestCanceled } from "~/lib/api-handler";

type TrioResult = {
  best: BenchmarkResponse;
  real: BenchmarkResponse;
  worst: BenchmarkResponse;
};

const DEFAULT_COMPARE_SIZES = "1,10,20,100,500,1000,5000,10000";

const formatVal = (ns: number, us: number, unit: TimeUnit): string =>
  unit === "ns"
    ? `${ns.toLocaleString("id-ID")} ns`
    : `${us.toLocaleString("id-ID", { maximumFractionDigits: 3 })} µs`;

const downloadCompareCsv = (trio: TrioResult) => {
  const header = [
    "size",
    "best_iter_us",
    "best_rec_us",
    "real_iter_us",
    "real_rec_us",
    "worst_iter_us",
    "worst_rec_us",
  ];
  const rows = trio.real.results.map((_, i) => {
    const b = trio.best.results[i];
    const r = trio.real.results[i];
    const w = trio.worst.results[i];
    return [
      r?.size ?? "",
      b?.iterative_us ?? "",
      b?.recursive_us ?? "",
      r?.iterative_us ?? "",
      r?.recursive_us ?? "",
      w?.iterative_us ?? "",
      w?.recursive_us ?? "",
    ].join(",");
  });
  const blob = new Blob([[header.join(","), ...rows].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "perbandingan-best-real-worst.csv";
  a.click();
  URL.revokeObjectURL(url);
};

export const meta = () => [
  { title: "Perbandingan 3 Skenario | Tubes AKA" },
  {
    name: "description",
    content:
      "Bandingkan running time Euclidean Iteratif vs Rekursif pada Best Case, Real Case (Uber NYC), dan Worst Case (Lamé).",
  },
];

export default function CompareScenarios() {
  const [sizesInput, setSizesInput] = React.useState(DEFAULT_COMPARE_SIZES);
  const [unit, setUnit] = React.useState<TimeUnit>("us");
  const [yScale, setYScale] = React.useState<YAxisScale>("linear");
  const [algorithm, setAlgorithm] = React.useState<AlgorithmFilter>("both");

  const [trio, setTrio] = React.useState<TrioResult | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  const cancelRequest = React.useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    if (!isLoading) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  const runComparison = React.useCallback(
    async (targetSizes: string) => {
      cancelRequest();
      setErrorMsg(null);

      const trimmed = targetSizes.trim();
      if (!trimmed) {
        setErrorMsg("Masukkan minimal satu jumlah data uji (n).");
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);

      try {
        const [best, real, worst] = await Promise.all([
          getBenchmark(
            { scenario: "best", sizes: trimmed, sample_limit: 0 },
            controller.signal,
          ),
          getBenchmark(
            { scenario: "real", sizes: trimmed, sample_limit: 0 },
            controller.signal,
          ),
          getBenchmark(
            { scenario: "worst", sizes: trimmed, sample_limit: 0 },
            controller.signal,
          ),
        ]);
        setTrio({ best, real, worst });
      } catch (err) {
        if (isRequestCanceled(err)) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            "Pengujian belum berhasil dijalankan. Silakan coba lagi.",
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsLoading(false);
        }
      }
    },
    [cancelRequest],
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
            Perbandingan 3 Skenario Pengujian
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Uji Kasus Terbaik, Data Asli Uber NYC, dan Kasus Terburuk sekaligus
            pada jumlah data yang sama untuk melihat perbedaan pertumbuhannya.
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
                  Jumlah Data Uji (n), pisahkan dengan koma
                </label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSizesInput(DEFAULT_COMPARE_SIZES)}
                    className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    (1..10.000)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSizesInput("10,100,1000,5000,10000,25000")
                    }
                    className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    Skala Menengah
                  </button>
                </div>
              </div>
              <Input
                id="compare-sizes"
                value={sizesInput}
                onChange={(e) => setSizesInput(e.target.value)}
                disabled={isLoading}
                className="tabular-nums"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                disabled={isLoading}
                className="min-h-11 md:min-h-8"
              >
                <PlayIcon aria-hidden="true" />
                {isLoading
                  ? `Mengukur 3 Skenario (${elapsedSec} dtk)...`
                  : "Mulai Perbandingan"}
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
                  Ekspor CSV
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground">Algoritma:</span>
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
              <span className="text-muted-foreground">Skala Y:</span>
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
            Coba Lagi
          </Button>
        </div>
      )}

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="grid gap-4 lg:grid-cols-3"
        >
          {["Best Case", "Real (Uber NYC)", "Worst Case (Lamé)"].map((name) => (
            <div
              key={name}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
            >
              <p className="text-sm font-medium text-muted-foreground">
                Memuat {name}... ({elapsedSec} dtk)
              </p>
              <Skeleton className="h-64 w-full rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && trio && (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            {(
              [
                {
                  key: "best",
                  title: "Best Case (Kelipatan)",
                  subtitle: "Ω(1) per pasangan • Θ(n) total",
                  res: trio.best,
                },
                {
                  key: "real",
                  title: "Real Case (Uber NYC)",
                  subtitle: "Average Case • Θ(n log m)",
                  res: trio.real,
                },
                {
                  key: "worst",
                  title: "Worst Case (Fibonacci / Lamé)",
                  subtitle: "O(n log M) • ~90 langkah/pasangan",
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
              Tabel Gabungan Running Time (Best vs Real vs Worst)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Perbandingan langsung dalam satuan{" "}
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
                      Best (Iter)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Best (Rek)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Real (Iter)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Real (Rek)
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Worst (Iter)
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Worst (Rek)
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
                            ? formatVal(
                                bestRow.iterative_ns,
                                bestRow.iterative_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-2)]">
                          {bestRow
                            ? formatVal(
                                bestRow.recursive_ns,
                                bestRow.recursive_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-1)]">
                          {formatVal(
                            realRow.iterative_ns,
                            realRow.iterative_us,
                            unit,
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-2)]">
                          {formatVal(
                            realRow.recursive_ns,
                            realRow.recursive_us,
                            unit,
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--chart-1)]">
                          {worstRow
                            ? formatVal(
                                worstRow.iterative_ns,
                                worstRow.iterative_us,
                                unit,
                              )
                            : "-"}
                        </td>
                        <td className="py-2 text-right text-[var(--chart-2)]">
                          {worstRow
                            ? formatVal(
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
