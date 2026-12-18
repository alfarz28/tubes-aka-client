import type { BenchmarkPoint } from "~/api";
import type { AlgorithmFilter, TimeUnit } from "~/components/benchmark-chart";
import { formatTime } from "~/lib/format";

export const ResultsTable = ({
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
                Ukuran data (n)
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
                    Selisih (rek - iter)
                  </th>
                  <th scope="col" className="py-2.5 text-right">
                    Rasio (rek / iter)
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
