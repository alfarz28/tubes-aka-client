import * as React from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertCircleIcon,
  DownloadIcon,
  InfoIcon,
  PlayIcon,
  RefreshCwIcon,
  SquareIcon,
} from "lucide-react";

import {
  getBenchmark,
  postBenchmark,
  type BenchmarkPoint,
  type BenchmarkResponse,
  type BenchmarkScenario,
  type PostBenchmarkRequest,
  type SampleLimit,
} from "~/api";
import {
  BenchmarkChart,
  type AlgorithmFilter,
  type TimeUnit,
  type YAxisScale,
} from "~/components/benchmark-chart";
import {
  CsvUploadPanel,
  type UploadedCsv,
} from "~/components/csv-upload-panel";
import { ResultsTable } from "~/components/results-table";
import { SamplesTable } from "~/components/samples-table";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { useBenchmarkRequest } from "~/hooks/use-benchmark-request";
import { downloadCsv, formatTime } from "~/lib/format";

type CustomSourceMode = "upload" | "pairs" | "coords" | "file";
type ResultTab = "overview" | "chart" | "results" | "samples";

const DEFAULT_SIZES = "10,100,1000,5000,10000";
const FULL_DATASET_SIZES = "1000,10000,50000,100000,all";
const DEFAULT_SAMPLE_LIMIT = "10";

const EXAMPLE_PAIRS_JSON = JSON.stringify(
  [
    [1200, 800],
    [6198, 4698],
    [729, 243],
    [500, 125],
  ],
  null,
  2,
);

const EXAMPLE_COORDS_JSON = JSON.stringify(
  [
    [40.769, -73.9549],
    [40.7267, -74.0345],
    [40.7316, -73.9873],
    [40.7588, -73.9776],
    [40.7594, -73.9722],
  ],
  null,
  2,
);

const SCENARIO_META: Record<
  BenchmarkScenario,
  {
    label: string;
    timeClass: string;
    spaceClass: string;
    description: string;
  }
> = {
  real: {
    label: "Data Uber NYC",
    timeClass: "Θ(n log(min(a, b)))",
    spaceClass: "Iteratif O(1) vs Rekursif O(log m)",
    description:
      "Pasangan jarak antar titik jemput Uber di New York, April 2014. Totalnya 282.257 pasangan.",
  },
  best: {
    label: "Kasus terbaik",
    timeClass: "Ω(1) per pasangan • Θ(n) total",
    spaceClass: "Iteratif O(1) vs Rekursif O(1)",
    description:
      "Setiap pasangan saling kelipatan, jadi FPB ketemu dalam 1 langkah modulo.",
  },
  worst: {
    label: "Kasus terburuk",
    timeClass: "O(n log M) (~90 langkah/pasangan)",
    spaceClass: "Iteratif O(1) vs Rekursif O(log M)",
    description:
      "Pasangan bilangan Fibonacci besar. Menurut Teorema Lamé, ini butuh langkah modulo paling banyak.",
  },
  custom: {
    label: "Data sendiri",
    timeClass: "Tergantung data, antara Ω(n) dan O(n log M)",
    spaceClass: "Iteratif O(1) vs Rekursif O(log m)",
    description:
      "Uji dengan file CSV, daftar pasangan angka, atau titik koordinat milikmu.",
  },
};

const formatSourceLabel = (source: string): string => {
  if (source.includes("uber-raw-data-apr14.csv")) {
    return "Dataset Uber NYC";
  }
  if (source.includes("pairs")) {
    return "Pasangan Jarak Kustom";
  }
  if (source.includes("coords")) {
    return "Titik Koordinat Kustom";
  }
  if (source.toLowerCase().includes("best")) {
    return "Generator Kasus Terbaik";
  }
  if (source.toLowerCase().includes("worst")) {
    return "Generator Kasus Terburuk";
  }
  return source.replace(/^\.\/data\//, "");
};

const isValidScenario = (value: string | null): value is BenchmarkScenario =>
  value === "real" ||
  value === "best" ||
  value === "worst" ||
  value === "custom";

const isValidCustomMode = (value: string | null): value is CustomSourceMode =>
  value === "upload" ||
  value === "pairs" ||
  value === "coords" ||
  value === "file";

const buildAutoSizes = (totalPairs: number): string => {
  if (totalPairs <= 1) return "1";
  if (totalPairs <= 5) {
    return Array.from({ length: totalPairs }, (_, i) => i + 1).join(",");
  }
  const milestones = [10, 100, 1000, 5000, 10000, 50000, 100000];
  const picked = milestones.filter((m) => m < totalPairs);
  if (picked.length < 3) {
    const quarters = [
      Math.max(1, Math.round(totalPairs * 0.25)),
      Math.max(1, Math.round(totalPairs * 0.5)),
      Math.max(1, Math.round(totalPairs * 0.75)),
    ];
    picked.push(...quarters);
  }
  picked.push(totalPairs);
  return Array.from(new Set(picked))
    .filter((n) => n > 0 && n <= totalPairs)
    .sort((a, b) => a - b)
    .join(",");
};

const parseSampleLimit = (raw: string): SampleLimit => {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "all" || trimmed === "semua") return "all";
  const num = Number(trimmed);
  if (!trimmed || !Number.isInteger(num) || num < 0) {
    throw new Error('Jumlah contoh FPB harus angka 0 atau lebih, atau "all".');
  }
  return num;
};

const parsePostSizes = (raw: string): number[] | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parts = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  return parts.map((part) => {
    const n = Number(part);
    if (!Number.isInteger(n) || n <= 0) {
      throw new Error(
        `Ukuran data harus bilangan bulat positif. "${part}" tidak valid.`,
      );
    }
    return n;
  });
};

const parseNumberTuples = (
  raw: string,
  label: string,
  minItems: number,
): [number, number][] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      `Format ${label} belum benar. Tulis seperti ini: [[1200, 800], [500, 125]].`,
    );
  }
  if (!Array.isArray(parsed) || parsed.length < minItems) {
    throw new Error(
      `Daftar ${label} perlu minimal ${minItems} baris.`,
    );
  }
  return parsed.map((item, idx) => {
    if (
      !Array.isArray(item) ||
      item.length !== 2 ||
      typeof item[0] !== "number" ||
      typeof item[1] !== "number" ||
      Number.isNaN(item[0]) ||
      Number.isNaN(item[1])
    ) {
      throw new Error(
        `Baris ke-${idx + 1} pada ${label} harus berupa sepasang angka, misalnya [1200, 800].`,
      );
    }
    return [item[0], item[1]];
  });
};

const downloadResultsCsv = (response: BenchmarkResponse) =>
  downloadCsv(
    `benchmark-${response.scenario}.csv`,
    [
      "size",
      "iterative_ns",
      "recursive_ns",
      "iterative_us",
      "recursive_us",
      "ratio_recursive_per_iterative",
    ],
    response.results.map((r) => [
      r.size,
      r.iterative_ns,
      r.recursive_ns,
      r.iterative_us,
      r.recursive_us,
      r.iterative_ns > 0 ? (r.recursive_ns / r.iterative_ns).toFixed(4) : "",
    ]),
  );

export const meta = () => [
  { title: "Uji Euclidean GCD | Tubes AKA" },
  {
    name: "description",
    content:
      "Bandingkan waktu eksekusi Euclidean GCD iteratif dan rekursif pada data jarak Uber NYC.",
  },
];

export default function Dashboard() {
  const [searchParams] = useSearchParams();

  const urlScenario = searchParams.get("scenario");
  const scenario: BenchmarkScenario = isValidScenario(urlScenario)
    ? urlScenario
    : "real";

  const urlMode = searchParams.get("mode");
  const urlSizes = searchParams.get("sizes");
  const urlSampleLimit = searchParams.get("sample_limit");

  const [algorithm, setAlgorithm] = React.useState<AlgorithmFilter>("both");
  const [sizesInput, setSizesInput] = React.useState(urlSizes ?? DEFAULT_SIZES);
  const [sampleLimitInput, setSampleLimitInput] = React.useState(
    urlSampleLimit ?? DEFAULT_SAMPLE_LIMIT,
  );

  const [customMode, setCustomMode] = React.useState<CustomSourceMode>(
    isValidCustomMode(urlMode) ? urlMode : "upload",
  );
  const [uploaded, setUploaded] = React.useState<UploadedCsv | null>(null);
  const [pairsJson, setPairsJson] = React.useState(EXAMPLE_PAIRS_JSON);
  const [coordsJson, setCoordsJson] = React.useState(EXAMPLE_COORDS_JSON);
  const [csvFile, setCsvFile] = React.useState("uber-raw-data-apr14.csv");
  const [customSizesInput, setCustomSizesInput] = React.useState("4,100,1000");

  const [unit, setUnit] = React.useState<TimeUnit>("us");
  const [yScale, setYScale] = React.useState<YAxisScale>("linear");
  const [activeTab, setActiveTab] = React.useState<ResultTab>("overview");

  const {
    data,
    isLoading,
    elapsedSec,
    errorMsg,
    setErrorMsg,
    run,
    fail,
    cancel: cancelActiveRequest,
    reset: resetRequest,
  } = useBenchmarkRequest<BenchmarkResponse>();

  const executeGet = React.useCallback(
    async (
      targetScenario: BenchmarkScenario,
      targetSizes: string,
      targetSampleLimit: string,
      targetFile?: string,
    ) => {
      let parsedLimit: SampleLimit;
      try {
        parsedLimit = parseSampleLimit(targetSampleLimit);
      } catch (err) {
        fail(err instanceof Error ? err.message : "Parameter tidak valid.");
        return;
      }

      const trimmedSizes = targetSizes.trim();
      if (!trimmedSizes) {
        fail(
          'Isi minimal satu ukuran data, misalnya "10,100,1000".',
        );
        return;
      }

      if (targetScenario === "custom" && !targetFile?.trim()) {
        fail("Isi nama file CSV di server dulu.");
        return;
      }

      return run(
        (signal) =>
          getBenchmark(
            {
              scenario: targetScenario,
              sizes: trimmedSizes,
              sample_limit: parsedLimit,
              file: targetScenario === "custom" ? targetFile?.trim() : undefined,
            },
            signal,
          ),
        "Pengujian gagal karena server tidak merespons dengan benar. Pastikan backend menyala, lalu coba lagi.",
      );
    },
    [fail, run],
  );

  const executeCustom = React.useCallback(async () => {
    let parsedLimit: SampleLimit;
    try {
      parsedLimit = parseSampleLimit(sampleLimitInput);
    } catch (err) {
      fail(
        err instanceof Error ? err.message : "Jumlah contoh FPB tidak valid.",
      );
      return;
    }

    if (customMode === "file") {
      await executeGet("custom", sizesInput, sampleLimitInput, csvFile);
      return;
    }

    let payload: PostBenchmarkRequest;
    try {
      const parsedSizes = parsePostSizes(customSizesInput);
      if (customMode === "upload") {
        if (!uploaded) {
          throw new Error("Pilih file CSV dulu.");
        }
        const uploadedCsv = uploaded.csv;
        payload =
          uploadedCsv.kind === "coords"
            ? {
                coords: uploadedCsv.data,
                ...(parsedSizes ? { sizes: parsedSizes } : {}),
                sample_limit: parsedLimit,
              }
            : {
                pairs: uploadedCsv.data,
                ...(parsedSizes ? { sizes: parsedSizes } : {}),
                sample_limit: parsedLimit,
              };
      } else if (customMode === "pairs") {
        payload = {
          pairs: parseNumberTuples(pairsJson, "pasangan angka", 1),
          ...(parsedSizes ? { sizes: parsedSizes } : {}),
          sample_limit: parsedLimit,
        };
      } else {
        payload = {
          coords: parseNumberTuples(coordsJson, "titik koordinat", 3),
          ...(parsedSizes ? { sizes: parsedSizes } : {}),
          sample_limit: parsedLimit,
        };
      }
    } catch (err) {
      fail(
        err instanceof Error ? err.message : "Data yang diisi belum valid.",
      );
      return;
    }

    return run(
      (signal) => postBenchmark(payload, signal),
      "Pengujian data sendiri gagal. Pastikan backend menyala, lalu coba lagi.",
    );
  }, [
    coordsJson,
    csvFile,
    customMode,
    customSizesInput,
    executeGet,
    fail,
    pairsJson,
    run,
    sampleLimitInput,
    sizesInput,
    uploaded,
  ]);

  React.useEffect(() => {
    const nextSizes = urlSizes ?? DEFAULT_SIZES;
    const nextLimit = urlSampleLimit ?? DEFAULT_SAMPLE_LIMIT;

    if (scenario === "custom") {
      resetRequest();
      if (isValidCustomMode(urlMode)) {
        setCustomMode(urlMode);
        if (urlMode === "upload") {
          setCustomSizesInput("");
          setSampleLimitInput("10");
        } else if (urlMode === "pairs") {
          setCustomSizesInput("4,100,1000");
          setSampleLimitInput("all");
        } else if (urlMode === "coords") {
          setCustomSizesInput("");
          setSampleLimitInput("all");
        } else {
          setSizesInput("100,1000,all");
          setCustomSizesInput("100,1000,10000");
          setSampleLimitInput("10");
        }
      }
      return;
    }

    resetRequest();
    setSizesInput(nextSizes);
    setSampleLimitInput(nextLimit);
    void executeGet(scenario, nextSizes, nextLimit);

    return () => {
      cancelActiveRequest();
    };
  }, [
    scenario,
    urlMode,
    urlSizes,
    urlSampleLimit,
    executeGet,
    cancelActiveRequest,
    resetRequest,
  ]);

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;
    if (scenario === "custom") {
      void executeCustom();
    } else {
      void executeGet(scenario, sizesInput, sampleLimitInput);
    }
  };

  const largestPoint =
    data && data.results.length > 0
      ? data.results[data.results.length - 1]
      : null;

  const speedupRatio =
    largestPoint && largestPoint.iterative_ns > 0
      ? largestPoint.recursive_ns / largestPoint.iterative_ns
      : null;

  const avgOverheadStable = React.useMemo(() => {
    if (!data) return null;
    const stable = data.results.filter(
      (point) => point.size > 10 && point.iterative_ns > 0,
    );
    if (stable.length === 0) return null;
    const total = stable.reduce(
      (sum, point) => sum + point.recursive_ns / point.iterative_ns,
      0,
    );
    return total / stable.length;
  }, [data]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {SCENARIO_META[scenario].label}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {SCENARIO_META[scenario].description}
          </p>
        </div>
      </div>

      {/* 3 Kartu Ringkasan */}
      <div className="grid auto-rows-min gap-4 md:grid-cols-3">
        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Pasangan data tersedia
          </div>
          {isLoading && !data ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-4 w-44" />
            </div>
          ) : data ? (
            <div className="mt-2">
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {data.total_pairs_available.toLocaleString("id-ID")}
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {SCENARIO_META[data.scenario].label}
                </span>{" "}
                • {formatSourceLabel(data.source)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Muncul setelah pengujian selesai.
            </p>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            {largestPoint
              ? `Waktu pada n = ${largestPoint.size.toLocaleString("id-ID")}`
              : "Waktu pada n terbesar"}
          </div>
          {isLoading && !data ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-7 w-36" />
              <Skeleton className="h-4 w-40" />
            </div>
          ) : largestPoint ? (
            <div className="mt-2 space-y-1">
              {(algorithm === "both" || algorithm === "iterative") && (
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">Iteratif</span>
                  <span className="font-semibold tabular-nums text-[var(--chart-1)]">
                    {formatTime(
                      largestPoint.iterative_ns,
                      largestPoint.iterative_us,
                      unit,
                    )}
                  </span>
                </div>
              )}
              {(algorithm === "both" || algorithm === "recursive") && (
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">Rekursif</span>
                  <span className="font-semibold tabular-nums text-[var(--chart-2)]">
                    {formatTime(
                      largestPoint.recursive_ns,
                      largestPoint.recursive_us,
                      unit,
                    )}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Muncul setelah pengujian selesai.
            </p>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            {algorithm === "both"
              ? "Waktu rekursif dibanding iteratif"
              : algorithm === "iterative"
                ? "Memori iteratif"
                : "Memori rekursif"}
          </div>
          {isLoading && !data ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-4 w-44" />
            </div>
          ) : algorithm === "iterative" ? (
            <div className="mt-2">
              <div className="text-2xl font-semibold text-[var(--chart-1)]">
                O(1)
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Cukup satu loop, tanpa stack frame tambahan.
              </p>
            </div>
          ) : algorithm === "recursive" ? (
            <div className="mt-2">
              <div className="text-2xl font-semibold text-[var(--chart-2)]">
                O(log m)
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Setiap panggilan gcd(b, a % b) menambah satu stack frame.
              </p>
            </div>
          ) : speedupRatio !== null && largestPoint ? (
            <div className="mt-2">
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {speedupRatio.toLocaleString("id-ID", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                x
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {largestPoint.size <= 10
                  ? "Pada n kecil (10 atau kurang), selisih nanodetik mudah terganggu noise timer."
                  : speedupRatio >= 1
                    ? "Rekursif lebih lambat karena setiap panggilan fungsi menambah stack frame."
                    : "Pada uji ini kecepatan keduanya hampir sama."}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Muncul setelah pengujian selesai.
            </p>
          )}
        </section>
      </div>

      {/* Panel Kontrol Parameter: Algoritma, Skenario, dan Input Size */}
      <section
        aria-labelledby="parameter-benchmark-heading"
        className="rounded-xl border border-border bg-card p-4"
      >
        <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="parameter-benchmark-heading"
              className="text-sm font-semibold text-foreground"
            >
              Tampilkan:
            </h2>
            <div
              role="group"
              aria-label="Algoritma yang ditampilkan"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: "both", label: "Keduanya" },
                  { id: "iterative", label: "Iteratif" },
                  { id: "recursive", label: "Rekursif" },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.id}
                  type="button"
                  size="sm"
                  variant={algorithm === opt.id ? "default" : "outline"}
                  aria-pressed={algorithm === opt.id}
                  onClick={() => setAlgorithm(opt.id)}
                  className="min-h-11 md:min-h-8"
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 flex flex-col gap-4">
          {scenario !== "custom" ? (
            <div className="flex flex-col gap-3">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_auto] lg:items-end">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="benchmark-sizes"
                      className="text-xs font-medium text-foreground"
                    >
                      Ukuran data (n)
                    </label>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-muted-foreground">Isi cepat:</span>
                      <button
                        type="button"
                        onClick={() => setSizesInput(DEFAULT_SIZES)}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Bawaan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSizesInput(FULL_DATASET_SIZES);
                          setSampleLimitInput("5");
                        }}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Semua data (lebih lama)
                      </button>
                    </div>
                  </div>
                  <Input
                    id="benchmark-sizes"
                    value={sizesInput}
                    onChange={(e) => setSizesInput(e.target.value)}
                    placeholder="1,10,20,100,1000,10000"
                    disabled={isLoading}
                    className="tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">
                    Isi angka berapa saja, pisahkan dengan koma. Tulis{" "}
                    <code>all</code> untuk memakai semua data.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="benchmark-sample-limit"
                    className="text-xs font-medium text-foreground"
                  >
                    Contoh FPB ditampilkan
                  </label>
                  <Input
                    id="benchmark-sample-limit"
                    value={sampleLimitInput}
                    onChange={(e) => setSampleLimitInput(e.target.value)}
                    placeholder="10 atau all"
                    disabled={isLoading}
                    className="tabular-nums"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="min-h-11 md:min-h-8"
                  >
                    <PlayIcon aria-hidden="true" />
                    {isLoading
                      ? `Mengukur (${elapsedSec} detik)`
                      : "Mulai pengujian"}
                  </Button>
                  {isLoading && (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={cancelActiveRequest}
                      className="min-h-11 md:min-h-8"
                    >
                      <SquareIcon aria-hidden="true" />
                      Batalkan
                    </Button>
                  )}
                </div>
              </div>

            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Sumber data:
                </span>
                {(
                  [
                    { id: "upload", label: "Unggah CSV" },
                    { id: "pairs", label: "Ketik pasangan angka" },
                    { id: "coords", label: "Ketik koordinat" },
                    { id: "file", label: "File di server" },
                  ] as const
                ).map((mode) => (
                  <Button
                    key={mode.id}
                    type="button"
                    size="sm"
                    variant={customMode === mode.id ? "secondary" : "outline"}
                    aria-pressed={customMode === mode.id}
                    onClick={() => setCustomMode(mode.id)}
                    disabled={isLoading}
                    className="min-h-11 md:min-h-8"
                  >
                    {mode.label}
                  </Button>
                ))}
              </div>

              {customMode === "upload" && (
                <CsvUploadPanel
                  value={uploaded}
                  onChange={(next) => {
                    setUploaded(next);
                    if (next) {
                      const pairs =
                        next.csv.kind === "coords"
                          ? Math.max(1, next.csv.data.length - 2)
                          : next.csv.data.length;
                      setCustomSizesInput(buildAutoSizes(pairs));
                      setSampleLimitInput("10");
                    }
                  }}
                  onError={setErrorMsg}
                  disabled={isLoading}
                />
              )}

              {customMode === "pairs" && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="custom-pairs"
                      className="text-xs font-medium text-foreground"
                    >
                      Pasangan angka, format [[a, b], [a, b]]
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setPairsJson(EXAMPLE_PAIRS_JSON);
                        setCustomSizesInput("4,100,1000");
                        setSampleLimitInput("all");
                      }}
                      className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      Pakai contoh
                    </button>
                  </div>
                  <textarea
                    id="custom-pairs"
                    rows={5}
                    value={pairsJson}
                    onChange={(e) => setPairsJson(e.target.value)}
                    disabled={isLoading}
                    className="w-full rounded-lg border border-input bg-transparent p-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                  />
                </div>
              )}

              {customMode === "coords" && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="custom-coords"
                      className="text-xs font-medium text-foreground"
                    >
                      Titik koordinat [lintang, bujur], minimal 3 titik
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCoordsJson(EXAMPLE_COORDS_JSON);
                        setCustomSizesInput("");
                        setSampleLimitInput("all");
                      }}
                      className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      Pakai contoh
                    </button>
                  </div>
                  <textarea
                    id="custom-coords"
                    rows={5}
                    value={coordsJson}
                    onChange={(e) => setCoordsJson(e.target.value)}
                    disabled={isLoading}
                    className="w-full rounded-lg border border-input bg-transparent p-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                  />
                </div>
              )}

              {customMode === "file" && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="custom-file"
                    className="text-xs font-medium text-foreground"
                  >
                    Nama file CSV di folder data server
                  </label>
                  <Input
                    id="custom-file"
                    value={csvFile}
                    onChange={(e) => setCsvFile(e.target.value)}
                    placeholder="uber-raw-data-apr14.csv"
                    disabled={isLoading}
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_auto] lg:items-end">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="custom-sizes"
                    className="text-xs font-medium text-foreground"
                  >
                    {customMode === "file"
                      ? 'Ukuran data (n). Pisahkan dengan koma, atau tulis "all"'
                      : "Ukuran data (n). Kosongkan untuk memakai semua data"}
                  </label>
                  <Input
                    id="custom-sizes"
                    value={
                      customMode === "file" ? sizesInput : customSizesInput
                    }
                    onChange={(e) => {
                      if (customMode === "file") {
                        setSizesInput(e.target.value);
                      } else {
                        setCustomSizesInput(e.target.value);
                      }
                    }}
                    placeholder={
                      customMode === "file" ? "100,1000,all" : "4,100,1000"
                    }
                    disabled={isLoading}
                    className="tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="custom-sample-limit"
                    className="text-xs font-medium text-foreground"
                  >
                    Contoh FPB ditampilkan
                  </label>
                  <Input
                    id="custom-sample-limit"
                    value={sampleLimitInput}
                    onChange={(e) => setSampleLimitInput(e.target.value)}
                    placeholder="10 atau all"
                    disabled={isLoading}
                    className="tabular-nums"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="min-h-11 md:min-h-8"
                  >
                    <PlayIcon aria-hidden="true" />
                    {isLoading
                      ? `Mengukur (${elapsedSec} detik)`
                      : "Mulai pengujian"}
                  </Button>
                  {isLoading && (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={cancelActiveRequest}
                      className="min-h-11 md:min-h-8"
                    >
                      <SquareIcon aria-hidden="true" />
                      Batalkan
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Panel Utama Hasil: Ringkasan (Grafik + Tabel), Grafik, Tabel, dan Samples */}
      <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="tablist"
            aria-label="Tampilan hasil"
            className="flex flex-wrap gap-1.5"
          >
            {(
              [
                { id: "overview", label: "Ringkasan" },
                { id: "chart", label: "Grafik" },
                {
                  id: "results",
                  label: `Tabel (${data?.results.length ?? 0})`,
                },
                {
                  id: "samples",
                  label: `Contoh FPB (${data?.samples.length ?? 0})`,
                },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                type="button"
                role="tab"
                size="sm"
                aria-selected={activeTab === tab.id}
                variant={activeTab === tab.id ? "default" : "ghost"}
                onClick={() => setActiveTab(tab.id)}
                className="min-h-11 md:min-h-8"
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(activeTab === "overview" || activeTab === "chart") && (
              <div
                role="group"
                aria-label="Skala sumbu Y"
                className="flex items-center gap-1"
              >
                <span className="text-xs text-muted-foreground">Skala:</span>
                {(
                  [
                    { id: "linear", label: "Linear" },
                    { id: "log", label: "Log" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="xs"
                    variant={yScale === item.id ? "secondary" : "outline"}
                    aria-pressed={yScale === item.id}
                    onClick={() => setYScale(item.id)}
                    className="min-h-11 px-2.5 md:min-h-7"
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            )}

            <div
              role="group"
              aria-label="Satuan waktu"
              className="flex items-center gap-1"
            >
              <span className="text-xs text-muted-foreground">Satuan:</span>
              {(
                [
                  { id: "us", label: "µs" },
                  { id: "ns", label: "ns" },
                ] as const
              ).map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  size="xs"
                  variant={unit === item.id ? "secondary" : "outline"}
                  aria-pressed={unit === item.id}
                  onClick={() => setUnit(item.id)}
                  className="min-h-11 min-w-11 md:min-h-7 md:min-w-9"
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {data && data.results.length > 0 && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => downloadResultsCsv(data)}
                className="min-h-11 px-2.5 md:min-h-7"
              >
                <DownloadIcon aria-hidden="true" />
                Unduh CSV
              </Button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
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
              onClick={() => {
                if (scenario === "custom") {
                  void executeCustom();
                } else {
                  void executeGet(scenario, sizesInput, sampleLimitInput);
                }
              }}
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
            className="flex flex-col gap-3 py-4"
          >
            <p className="text-sm text-muted-foreground">
              Sedang mengukur: {SCENARIO_META[scenario].label}. Sudah{" "}
              {elapsedSec} detik. Data besar bisa butuh beberapa menit (batas
              5 menit).
            </p>
            <Skeleton className="h-72 w-full rounded-lg" />
          </div>
        )}

        {!isLoading && !data && !errorMsg && (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              Belum ada hasil
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Atur ukuran data di atas, lalu klik Mulai pengujian. Grafik dan
              tabel akan muncul di sini.
            </p>
          </div>
        )}

        {!isLoading && data && activeTab === "overview" && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Waktu eksekusi menurut ukuran data
              </h3>
              <p className="text-xs text-muted-foreground">
                {SCENARIO_META[data.scenario].label}, skala{" "}
                {yScale === "log" ? "logaritmik" : "linear"}, dalam{" "}
                {unit === "us" ? "mikrodetik (µs)" : "nanodetik (ns)"}.
              </p>
              <BenchmarkChart
                results={data.results}
                unit={unit}
                algorithm={algorithm}
                yScale={yScale}
              />
            </div>

            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-foreground">
                Waktu per ukuran data
              </h3>
              <ResultsTable
                results={data.results}
                unit={unit}
                algorithm={algorithm}
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Kesimpulan uji ini
                </h3>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/compare"
                    className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
                  >
                    Bandingkan 3 kasus
                  </Link>
                  <Link
                    to="/analisis"
                    className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
                  >
                    Lihat teori dan pseudocode
                  </Link>
                </div>
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">
                    Kompleksitas waktu
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {SCENARIO_META[data.scenario].timeClass}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Kompleksitas memori (pembeda utama)
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {SCENARIO_META[data.scenario].spaceClass}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Rata-rata untuk n &gt; 10
                  </dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                    {avgOverheadStable !== null
                      ? `Rekursif butuh ${avgOverheadStable.toLocaleString("id-ID", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}x waktu iteratif`
                      : "Tambahkan n di atas 10 untuk melihat tren"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {!isLoading && data && activeTab === "chart" && (
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Waktu eksekusi menurut ukuran data
              </h3>
              <p className="text-xs text-muted-foreground">
                {SCENARIO_META[data.scenario].label}, dalam{" "}
                {unit === "us" ? "mikrodetik (µs)" : "nanodetik (ns)"}.
              </p>
            </div>
            <BenchmarkChart
              results={data.results}
              unit={unit}
              algorithm={algorithm}
              yScale={yScale}
            />
          </div>
        )}

        {!isLoading && data && activeTab === "results" && (
          <ResultsTable
            results={data.results}
            unit={unit}
            algorithm={algorithm}
          />
        )}

        {!isLoading && data && activeTab === "samples" && (
          <SamplesTable samples={data.samples} />
        )}
      </section>
    </div>
  );
}
