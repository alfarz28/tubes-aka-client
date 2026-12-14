import * as React from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertCircleIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  InfoIcon,
  PlayIcon,
  RefreshCwIcon,
  SquareIcon,
  UploadIcon,
  XIcon,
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
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { ApiError, isRequestCanceled } from "~/lib/api-handler";
import { parseCsvFile, type ParsedCsvData } from "~/lib/parse-csv";

type CustomSourceMode = "upload" | "pairs" | "coords" | "file";
type ResultTab = "overview" | "chart" | "results" | "samples";

const DEFAULT_SIZES = "10,100,1000,5000,10000";
const PDF_EXAMPLE_SIZES = "1,10,20,100,500,1000,5000,10000";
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
    badge: string;
    timeClass: string;
    spaceClass: string;
    description: string;
  }
> = {
  real: {
    label: "Data Asli (Uber NYC)",
    badge: "Kasus Rata-rata • Θ(n log m)",
    timeClass: "Θ(n log(min(a, b)))",
    spaceClass: "Iteratif O(1) vs Rekursif O(log m)",
    description:
      "Menguji pasangan jarak perjalanan nyata dari dataset Uber NYC (282.257 pasangan jarak).",
  },
  best: {
    label: "Kasus Terbaik",
    badge: "Best Case • Θ(n)",
    timeClass: "Ω(1) per pasangan • Θ(n) total",
    spaceClass: "Iteratif O(1) vs Rekursif O(1)",
    description:
      "Pasangan jarak kelipatan langsung sehingga perhitungan FPB selesai dalam 1 langkah.",
  },
  worst: {
    label: "Kasus Terburuk",
    badge: "Worst Case • O(n log M)",
    timeClass: "O(n log M) (~90 langkah/pasangan)",
    spaceClass: "Iteratif O(1) vs Rekursif O(log M)",
    description:
      "Pasangan bilangan Fibonacci besar (Teorema Lamé) yang memicu langkah modulo terbanyak.",
  },
  custom: {
    label: "Data Sendiri",
    badge: "Uji Data Kustom",
    timeClass: "Bergantung distribusi data (Ω(n) s.d. O(n log M))",
    spaceClass: "Iteratif O(1) vs Rekursif O(log m)",
    description:
      "Uji algoritma menggunakan file CSV dari perangkatmu, daftar pasangan jarak, atau titik koordinat sendiri.",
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

const formatTime = (ns: number, us: number, unit: TimeUnit): string => {
  if (unit === "ns") {
    return `${ns.toLocaleString("id-ID")} ns`;
  }
  return `${us.toLocaleString("id-ID", { maximumFractionDigits: 3 })} µs`;
};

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
    throw new Error('Jumlah contoh rasio harus angka 0 ke atas atau "all".');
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
        `Jumlah data uji harus berupa bilangan bulat positif (ditemukan: "${part}").`,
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
      `Format daftar ${label} belum valid. Pastikan menggunakan tanda kurung siku seperti [[1200, 800], [500, 125]].`,
    );
  }
  if (!Array.isArray(parsed) || parsed.length < minItems) {
    throw new Error(
      `Daftar ${label} membutuhkan minimal ${minItems} baris data.`,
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
        `Baris ke-${idx + 1} pada ${label} harus berisi sepasang angka [a, b].`,
      );
    }
    return [item[0], item[1]];
  });
};

const downloadResultsCsv = (response: BenchmarkResponse) => {
  const header = [
    "size",
    "iterative_ns",
    "recursive_ns",
    "iterative_us",
    "recursive_us",
    "ratio_recursive_per_iterative",
  ];
  const rows = response.results.map((r) => {
    const ratio =
      r.iterative_ns > 0 ? (r.recursive_ns / r.iterative_ns).toFixed(4) : "";
    return [
      r.size,
      r.iterative_ns,
      r.recursive_ns,
      r.iterative_us,
      r.recursive_us,
      ratio,
    ].join(",");
  });
  const csv = [header.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `benchmark-${response.scenario}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

const ResultsTable = ({
  results,
  unit,
  algorithm,
}: {
  results: BenchmarkPoint[];
  unit: TimeUnit;
  algorithm: AlgorithmFilter;
}) => {
  const showIter = algorithm === "both" || algorithm === "iterative";
  const showRec = algorithm === "both" || algorithm === "recursive";

  return (
    <div className="flex flex-col gap-3">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs font-medium text-muted-foreground">
              <th scope="col" className="py-2.5 pr-4">
                Ukuran Input (n)
              </th>
              {showIter && (
                <th scope="col" className="py-2.5 pr-4 text-right">
                  Iteratif ({unit === "us" ? "µs" : "ns"})
                </th>
              )}
              {showRec && (
                <th scope="col" className="py-2.5 pr-4 text-right">
                  Rekursif ({unit === "us" ? "µs" : "ns"})
                </th>
              )}
              {algorithm === "both" && (
                <>
                  <th scope="col" className="py-2.5 pr-4 text-right">
                    Selisih (Rek - Iter)
                  </th>
                  <th scope="col" className="py-2.5 text-right">
                    Rasio (Rek / Iter)
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {results.map((row) => {
              const diffNs = row.recursive_ns - row.iterative_ns;
              const diffUs = row.recursive_us - row.iterative_us;
              const ratio =
                row.iterative_ns > 0
                  ? row.recursive_ns / row.iterative_ns
                  : null;

              return (
                <tr key={row.size} className="hover:bg-muted/30">
                  <td className="py-2.5 pr-4 font-medium tabular-nums">
                    {row.size.toLocaleString("id-ID")}
                  </td>
                  {showIter && (
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[var(--chart-1)]">
                      {formatTime(row.iterative_ns, row.iterative_us, unit)}
                    </td>
                  )}
                  {showRec && (
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[var(--chart-2)]">
                      {formatTime(row.recursive_ns, row.recursive_us, unit)}
                    </td>
                  )}
                  {algorithm === "both" && (
                    <>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">
                        {diffNs >= 0 ? "+" : ""}
                        {formatTime(diffNs, diffUs, unit)}
                      </td>
                      <td className="py-2.5 text-right font-medium tabular-nums">
                        {ratio !== null
                          ? `${ratio.toLocaleString("id-ID", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}x`
                          : "N/A"}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2.5 md:hidden">
        {results.map((row) => {
          const ratio =
            row.iterative_ns > 0 ? row.recursive_ns / row.iterative_ns : null;
          return (
            <li
              key={row.size}
              className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
            >
              <div className="flex items-center justify-between font-medium text-foreground">
                <span>n = {row.size.toLocaleString("id-ID")}</span>
                {algorithm === "both" && (
                  <span className="tabular-nums">
                    {ratio !== null ? `${ratio.toFixed(2)}x` : "N/A"}
                  </span>
                )}
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2">
                {showIter && (
                  <div>
                    <dt className="text-muted-foreground">Iteratif</dt>
                    <dd className="font-medium tabular-nums text-[var(--chart-1)]">
                      {formatTime(row.iterative_ns, row.iterative_us, unit)}
                    </dd>
                  </div>
                )}
                {showRec && (
                  <div>
                    <dt className="text-muted-foreground">Rekursif</dt>
                    <dd className="font-medium tabular-nums text-[var(--chart-2)]">
                      {formatTime(row.recursive_ns, row.recursive_us, unit)}
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const meta = () => [
  { title: "Euclidean GCD Benchmark | Tubes AKA" },
  {
    name: "description",
    content:
      "Perbandingan Algoritma Euclidean Iteratif vs Rekursif pada dataset jarak Uber NYC.",
  },
];

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();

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
  const [uploadedFileName, setUploadedFileName] = React.useState<string | null>(
    null,
  );
  const [uploadedFileSizeKb, setUploadedFileSizeKb] = React.useState<
    number | null
  >(null);
  const [uploadedCsv, setUploadedCsv] = React.useState<ParsedCsvData | null>(
    null,
  );
  const [isDraggingCsv, setIsDraggingCsv] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [pairsJson, setPairsJson] = React.useState(EXAMPLE_PAIRS_JSON);
  const [coordsJson, setCoordsJson] = React.useState(EXAMPLE_COORDS_JSON);
  const [csvFile, setCsvFile] = React.useState("uber-raw-data-apr14.csv");
  const [customSizesInput, setCustomSizesInput] = React.useState("4,100,1000");

  const [unit, setUnit] = React.useState<TimeUnit>("us");
  const [yScale, setYScale] = React.useState<YAxisScale>("linear");
  const [activeTab, setActiveTab] = React.useState<ResultTab>("overview");

  const [data, setData] = React.useState<BenchmarkResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  const cancelActiveRequest = React.useCallback(() => {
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
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  const executeGet = React.useCallback(
    async (
      targetScenario: BenchmarkScenario,
      targetSizes: string,
      targetSampleLimit: string,
      targetFile?: string,
    ) => {
      cancelActiveRequest();
      setErrorMsg(null);

      let parsedLimit: SampleLimit;
      try {
        parsedLimit = parseSampleLimit(targetSampleLimit);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Parameter tidak valid.",
        );
        return;
      }

      const trimmedSizes = targetSizes.trim();
      if (!trimmedSizes) {
        setErrorMsg(
          'Masukkan minimal satu jumlah data uji (contoh: "1,10,20,100,1000,10000").',
        );
        return;
      }

      if (targetScenario === "custom" && !targetFile?.trim()) {
        setErrorMsg("Masukkan nama file dataset CSV terlebih dahulu.");
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);

      try {
        const response = await getBenchmark(
          {
            scenario: targetScenario,
            sizes: trimmedSizes,
            sample_limit: parsedLimit,
            file: targetScenario === "custom" ? targetFile?.trim() : undefined,
          },
          controller.signal,
        );
        setData(response);
      } catch (err) {
        if (isRequestCanceled(err)) {
          return;
        }
        if (err instanceof ApiError) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            "Pengujian tidak dapat diproses saat ini. Silakan coba lagi.",
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsLoading(false);
        }
      }
    },
    [cancelActiveRequest],
  );

  const processCsvFile = async (file: File) => {
    setErrorMsg(null);
    const isCsv =
      file.name.toLowerCase().endsWith(".csv") ||
      file.type === "text/csv" ||
      file.type === "application/vnd.ms-excel";

    if (!isCsv) {
      setErrorMsg("Format file tidak didukung. Gunakan file berekstensi .csv.");
      return;
    }

    try {
      const parsed = await parseCsvFile(file);
      const estimatedPairs =
        parsed.kind === "coords"
          ? Math.max(1, parsed.data.length - 2)
          : parsed.data.length;
      setUploadedFileName(file.name);
      setUploadedFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
      setUploadedCsv(parsed);
      setCustomSizesInput(buildAutoSizes(estimatedPairs));
      setSampleLimitInput("10");
    } catch (err) {
      setUploadedFileName(null);
      setUploadedFileSizeKb(null);
      setUploadedCsv(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membaca file CSV.",
      );
    }
  };

  const handleCsvFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await processCsvFile(file);
  };

  const handleCsvDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (isLoading) return;
    event.dataTransfer.dropEffect = "copy";
    if (!isDraggingCsv) {
      setIsDraggingCsv(true);
    }
  };

  const handleCsvDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingCsv(false);
    }
  };

  const handleCsvDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingCsv(false);
    if (isLoading) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await processCsvFile(file);
  };

  const handleClearUploadedFile = () => {
    setUploadedFileName(null);
    setUploadedFileSizeKb(null);
    setUploadedCsv(null);
    setErrorMsg(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const executeCustom = React.useCallback(async () => {
    cancelActiveRequest();
    setErrorMsg(null);

    let parsedLimit: SampleLimit;
    try {
      parsedLimit = parseSampleLimit(sampleLimitInput);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Jumlah contoh rasio tidak valid.",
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
        if (!uploadedCsv) {
          throw new Error("Pilih atau tarik file CSV terlebih dahulu.");
        }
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
          pairs: parseNumberTuples(pairsJson, "pasangan jarak", 1),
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
      setErrorMsg(
        err instanceof Error ? err.message : "Data masukan belum valid.",
      );
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    try {
      const response = await postBenchmark(payload, controller.signal);
      setData(response);
    } catch (err) {
      if (isRequestCanceled(err)) {
        return;
      }
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Pengujian data kustom belum berhasil. Silakan coba lagi.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
      }
    }
  }, [
    cancelActiveRequest,
    coordsJson,
    csvFile,
    customMode,
    customSizesInput,
    executeGet,
    pairsJson,
    sampleLimitInput,
    sizesInput,
    uploadedCsv,
  ]);

  React.useEffect(() => {
    const nextSizes = urlSizes ?? DEFAULT_SIZES;
    const nextLimit = urlSampleLimit ?? DEFAULT_SAMPLE_LIMIT;

    if (scenario === "custom") {
      cancelActiveRequest();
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
  ]);

  const handleSelectScenario = (next: BenchmarkScenario) => {
    cancelActiveRequest();
    const nextParams = new URLSearchParams();
    nextParams.set("scenario", next);
    if (next === "custom") {
      nextParams.set("mode", customMode);
    }
    setSearchParams(nextParams);
  };

  const appendSizeToken = (token: string) => {
    const current = sizesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (current.includes(token)) return;
    setSizesInput([...current, token].join(","));
  };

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

  const showAllSampleWarning =
    sampleLimitInput.trim().toLowerCase() === "all" &&
    (sizesInput.toLowerCase().includes("all") ||
      sizesInput.includes("10000") ||
      sizesInput.includes("50000") ||
      sizesInput.includes("100000"));

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Perbandingan Euclidean GCD: Iteratif vs Rekursif
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {SCENARIO_META[scenario].description}
          </p>
        </div>
        <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {SCENARIO_META[scenario].badge}
        </span>
      </div>

      {/* 3 Kartu Ringkasan */}
      <div className="grid auto-rows-min gap-4 md:grid-cols-3">
        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            Total Pasangan Data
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
              Klik Mulai Pengujian untuk memuat data.
            </p>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            {largestPoint
              ? `Waktu Eksekusi Terbesar (n = ${largestPoint.size.toLocaleString("id-ID")})`
              : "Waktu Eksekusi Terbesar"}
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
              Belum ada pengukuran.
            </p>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">
            {algorithm === "both"
              ? "Perbandingan Kecepatan (Rekursif vs Iteratif)"
              : algorithm === "iterative"
                ? "Kompleksitas Ruang Iteratif"
                : "Kompleksitas Ruang Rekursif"}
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
                Menggunakan loop konstan tanpa alokasi call stack tambahan.
              </p>
            </div>
          ) : algorithm === "recursive" ? (
            <div className="mt-2">
              <div className="text-2xl font-semibold text-[var(--chart-2)]">
                O(log m)
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Setiap pemanggilan gcd(b, a % b) menambah stack frame baru.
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
                  ? "Pada n <= 10, fluktuasi nanodetik (timer noise) wajar terjadi."
                  : speedupRatio >= 1
                    ? "Rekursif lebih lambat akibat overhead call stack O(log m)."
                    : "Performa kedua algoritma sangat berdekatan pada uji ini."}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Menunggu hasil benchmark.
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
              Algoritma:
            </h2>
            <div
              role="group"
              aria-label="Pilih algoritma yang ditampilkan"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: "both", label: "Keduanya (Perbandingan)" },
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Skenario:
            </span>
            <div
              role="group"
              aria-label="Pilih skenario benchmark"
              className="flex flex-wrap gap-1.5"
            >
              {(["real", "best", "worst", "custom"] as const).map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={scenario === item ? "secondary" : "outline"}
                  aria-pressed={scenario === item}
                  onClick={() => handleSelectScenario(item)}
                  className="min-h-11 md:min-h-8"
                >
                  {SCENARIO_META[item].label}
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
                      Jumlah Data Uji (n), pisahkan dengan koma
                    </label>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSizesInput(PDF_EXAMPLE_SIZES)}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        (1..10.000)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSizesInput(DEFAULT_SIZES)}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Standar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSizesInput(FULL_DATASET_SIZES);
                          setSampleLimitInput("5");
                        }}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Skala Penuh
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
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="benchmark-sample-limit"
                    className="text-xs font-medium text-foreground"
                  >
                    Jumlah Contoh Rasio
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
                      ? `Mengukur (${elapsedSec} dtk)...`
                      : "Mulai Pengujian"}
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

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">Tambah cepat n:</span>
                {["1", "20", "500", "25000", "50000", "all"].map((token) => (
                  <button
                    key={token}
                    type="button"
                    disabled={isLoading}
                    onClick={() => appendSizeToken(token)}
                    className="rounded-md border border-border bg-muted/40 px-2 py-1 tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    +{token}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Pilih sumber data:
                </span>
                {(
                  [
                    { id: "upload", label: "Unggah File CSV" },
                    { id: "pairs", label: "Pasangan Jarak" },
                    { id: "coords", label: "Titik Koordinat" },
                    { id: "file", label: "Dataset CSV Bawaan" },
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
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="upload-csv-file"
                    className="text-xs font-medium text-foreground"
                  >
                    Unggah File CSV (.csv)
                  </label>
                  <div
                    onDragOver={handleCsvDragOver}
                    onDragLeave={handleCsvDragLeave}
                    onDrop={(e) => void handleCsvDrop(e)}
                    className={`flex flex-col gap-3 rounded-lg border-2 border-dashed p-5 transition-colors ${
                      isDraggingCsv
                        ? "border-[var(--chart-1)] bg-accent/60"
                        : "border-input bg-muted/20 hover:border-ring/70"
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      id="upload-csv-file"
                      type="file"
                      accept=".csv,text/csv"
                      disabled={isLoading}
                      onChange={(e) => void handleCsvFileChange(e)}
                      className="sr-only"
                    />
                    <div className="flex flex-col items-center justify-center gap-2 text-center">
                      <UploadIcon
                        className={`size-6 ${
                          isDraggingCsv
                            ? "text-[var(--chart-1)]"
                            : "text-muted-foreground"
                        }`}
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium text-foreground">
                        {isDraggingCsv
                          ? "Lepaskan file CSV di sini"
                          : "Tarik & lepaskan file .csv ke area ini"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        atau pilih langsung dari perangkatmu
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isLoading}
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-11 md:min-h-8"
                        >
                          <UploadIcon aria-hidden="true" />
                          {uploadedFileName
                            ? "Ganti File CSV"
                            : "Pilih File CSV"}
                        </Button>
                        {uploadedFileName && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={handleClearUploadedFile}
                            disabled={isLoading}
                            className="min-h-11 md:min-h-8"
                          >
                            <XIcon aria-hidden="true" />
                            Hapus File
                          </Button>
                        )}
                      </div>
                    </div>

                    <p className="text-center text-xs text-muted-foreground">
                      Mendukung berbagai format CSV dataset transportasi:
                      koordinat (<code>Lat, Lon</code> /{" "}
                      <code>start_lat, start_lng</code>), kolom angka (
                      <code>trips</code>, <code>vehicles</code>,{" "}
                      <code>locationID</code>, <code>a, b</code>,{" "}
                      <code>distance</code>), serta data alamat &amp; waktu
                      perjalanan.
                    </p>

                    {uploadedCsv && uploadedFileName && (
                      <div className="flex flex-col items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <FileSpreadsheetIcon
                            className="size-4 shrink-0 text-[var(--chart-1)]"
                            aria-hidden="true"
                          />
                          <span className="font-medium text-foreground">
                            {uploadedFileName}
                          </span>
                          {uploadedFileSizeKb !== null && (
                            <span className="text-muted-foreground">
                              ({uploadedFileSizeKb.toLocaleString("id-ID")} KB)
                            </span>
                          )}
                          <span className="text-muted-foreground">
                            • Terdeteksi{" "}
                            <strong className="text-foreground">
                              {uploadedCsv.kind === "coords"
                                ? `${uploadedCsv.data.length.toLocaleString("id-ID")} koordinat`
                                : `${uploadedCsv.data.length.toLocaleString("id-ID")} pasangan`}
                            </strong>{" "}
                            dari kolom{" "}
                            <code>{uploadedCsv.detectedColumns}</code>
                          </span>
                        </div>
                        {uploadedCsv.truncated && (
                          <p className="text-center text-[11px] text-muted-foreground">
                            File berukuran besar: otomatis mengambil hingga
                            50.000 data pertama agar proses tetap cepat dan
                            browser tetap ringan.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {customMode === "pairs" && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="custom-pairs"
                      className="text-xs font-medium text-foreground"
                    >
                      Daftar Pasangan Jarak [a, b] (dalam meter)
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
                      Isi Contoh Data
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
                      Daftar Titik Koordinat [lintang, bujur] (minimal 3 titik)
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
                      Isi Contoh Data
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
                    Nama File Dataset CSV Bawaan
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
                      ? 'Jumlah Data Uji (n), pisahkan dengan koma (mendukung "all")'
                      : "Jumlah Data Uji (opsional, kosongkan untuk menguji semua data)"}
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
                    Jumlah Contoh Rasio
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
                      ? `Mengukur (${elapsedSec} dtk)...`
                      : "Mulai Pengujian"}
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

          {showAllSampleWarning && (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Menampilkan seluruh contoh rasio pada jumlah data besar dapat
                membuat halaman melambat. Sebaiknya isi <code>10</code> atau{" "}
                <code>100</code> untuk pratinjau cepat.
              </span>
            </div>
          )}
        </form>
      </section>

      {/* Panel Utama Hasil: Ringkasan (Grafik + Tabel), Grafik, Tabel, dan Samples */}
      <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="tablist"
            aria-label="Tampilan hasil benchmark"
            className="flex flex-wrap gap-1.5"
          >
            {(
              [
                { id: "overview", label: "Grafik + Tabel" },
                { id: "chart", label: "Grafik Saja" },
                {
                  id: "results",
                  label: `Tabel Efisiensi (${data?.results.length ?? 0})`,
                },
                {
                  id: "samples",
                  label: `Verifikasi Rasio (${data?.samples.length ?? 0})`,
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
                Ekspor CSV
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
              Coba Lagi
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
              Sedang mengukur waktu eksekusi ({SCENARIO_META[scenario].label}
              )... {elapsedSec} detik
            </p>
            <Skeleton className="h-72 w-full rounded-lg" />
          </div>
        )}

        {!isLoading && !data && !errorMsg && (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              Belum ada hasil pengujian
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Pilih algoritma, skenario, atau masukkan datamu di atas, lalu klik
              Mulai Pengujian untuk melihat grafik dan tabel perbandingan.
            </p>
          </div>
        )}

        {!isLoading && data && activeTab === "overview" && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Grafik Perbandingan Waktu Eksekusi terhadap Jumlah Data (n)
              </h3>
              <p className="text-xs text-muted-foreground">
                Skenario <strong>{SCENARIO_META[data.scenario].label}</strong>,
                skala{" "}
                <strong>{yScale === "log" ? "logaritmik" : "linear"}</strong>{" "}
                dalam satuan{" "}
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
                Tabel Perbandingan Running Time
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
                  Ringkasan Analisis Hasil Uji (
                  {SCENARIO_META[data.scenario].label})
                </h3>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/compare"
                    className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
                  >
                    Bandingkan 3 Skenario
                  </Link>
                  <Link
                    to="/analisis"
                    className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
                  >
                    Lihat Pseudocode & Kelas Kompleksitas
                  </Link>
                </div>
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">
                    Kelas Kompleksitas Waktu
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {SCENARIO_META[data.scenario].timeClass}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Kompleksitas Ruang (Pembeda Utama)
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {SCENARIO_META[data.scenario].spaceClass}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Rata-rata Overhead (n &gt; 10)
                  </dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                    {avgOverheadStable !== null
                      ? `Rekursif ${avgOverheadStable.toLocaleString("id-ID", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}x dari Iteratif`
                      : "Uji n > 10 untuk melihat tren stabil"}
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
                Bagaimana waktu eksekusi Iteratif vs Rekursif tumbuh terhadap
                jumlah data (n)?
              </h3>
              <p className="text-xs text-muted-foreground">
                Skenario <strong>{SCENARIO_META[data.scenario].label}</strong>{" "}
                dalam satuan{" "}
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
          <div className="flex flex-col gap-3">
            {data.samples.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                Belum ada contoh rasio yang ditampilkan. Isi Jumlah Contoh Rasio
                lebih dari 0 lalu jalankan ulang pengujian.
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  Cuplikan bukti penyederhanaan rasio jarak dari jumlah data
                  terbesar (menampilkan{" "}
                  {data.samples.length.toLocaleString("id-ID")} contoh).
                </p>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                        <th scope="col" className="py-2.5 pr-4">
                          #
                        </th>
                        <th scope="col" className="py-2.5 pr-4 text-right">
                          Jarak a (m)
                        </th>
                        <th scope="col" className="py-2.5 pr-4 text-right">
                          Jarak b (m)
                        </th>
                        <th scope="col" className="py-2.5 pr-4 text-right">
                          FPB / GCD(a, b)
                        </th>
                        <th scope="col" className="py-2.5 text-right">
                          Rasio Sederhana (a/g : b/g)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.samples.map((sample, index) => (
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
                  {data.samples.map((sample, index) => (
                    <li
                      key={`${index}-${sample.a}-${sample.b}`}
                      className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Sample #{index + 1}</span>
                        <span className="font-medium tabular-nums text-[var(--chart-1)]">
                          GCD = {sample.gcd.toLocaleString("id-ID")}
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
        )}
      </section>
    </div>
  );
}
