import * as React from "react"
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import type { BenchmarkPoint } from "~/api"

export type TimeUnit = "us" | "ns"
export type AlgorithmFilter = "both" | "iterative" | "recursive"
export type YAxisScale = "linear" | "log"

const formatNumber = (value: number, unit: TimeUnit): string => {
  const formatted = value.toLocaleString("id-ID", {
    maximumFractionDigits: unit === "us" ? 3 : 0,
  })
  return `${formatted} ${unit === "us" ? "µs" : "ns"}`
}

export const BenchmarkChart = ({
  results,
  unit,
  algorithm = "both",
  yScale = "linear",
}: {
  results: BenchmarkPoint[]
  unit: TimeUnit
  algorithm?: AlgorithmFilter
  yScale?: YAxisScale
}) => {
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const iterativeKey = unit === "us" ? "iterative_us" : "iterative_ns"
  const recursiveKey = unit === "us" ? "recursive_us" : "recursive_ns"
  const unitLabel = unit === "us" ? "µs" : "ns"

  // Log scale requires strictly positive Y values; filter zeros safely when log mode is active.
  const chartData = React.useMemo(() => {
    if (yScale !== "log") return results
    return results.map((point) => ({
      ...point,
      iterative_us: Math.max(point.iterative_us, 0.001),
      recursive_us: Math.max(point.recursive_us, 0.001),
      iterative_ns: Math.max(point.iterative_ns, 1),
      recursive_ns: Math.max(point.recursive_ns, 1),
    }))
  }, [results, yScale])

  if (!mounted) {
    return (
      <div className="flex h-80 w-full items-center justify-center rounded-lg border border-border bg-muted/20 text-sm text-muted-foreground">
        Menyiapkan grafik...
      </div>
    )
  }

  return (
    <div className="h-80 w-full min-w-0 sm:h-96">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 12, right: 20, left: 16, bottom: 24 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="size"
            type="number"
            domain={["dataMin", "dataMax"]}
            stroke="var(--muted-foreground)"
            fontSize={12}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            tickFormatter={(v: number) => v.toLocaleString("id-ID")}
            label={{
              value: "Ukuran data (n)",
              position: "insideBottom",
              offset: -14,
              fill: "var(--muted-foreground)",
              fontSize: 12,
            }}
          />
          <YAxis
            scale={yScale}
            domain={yScale === "log" ? ["auto", "auto"] : [0, "auto"]}
            allowDataOverflow={yScale === "log"}
            stroke="var(--muted-foreground)"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            width={80}
            tickFormatter={(v: number) => v.toLocaleString("id-ID")}
            label={{
              value: `Waktu (${unitLabel})`,
              angle: -90,
              position: "insideLeft",
              offset: -4,
              style: { textAnchor: "middle" },
              fill: "var(--muted-foreground)",
              fontSize: 12,
            }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--popover)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius)",
              color: "var(--popover-foreground)",
              fontSize: "12px",
            }}
            labelStyle={{
              color: "var(--foreground)",
              fontWeight: 600,
              marginBottom: "4px",
            }}
            labelFormatter={(label) =>
              `n = ${Number(label).toLocaleString("id-ID")}`
            }
            formatter={(value, name) => [
              formatNumber(Number(value), unit),
              name === iterativeKey
                ? `Iteratif (${unitLabel})`
                : `Rekursif (${unitLabel})`,
            ]}
          />
          <Legend
            verticalAlign="top"
            height={32}
            wrapperStyle={{ fontSize: "12px" }}
            formatter={(value) =>
              value === iterativeKey
                ? `Iteratif (${unitLabel})`
                : `Rekursif (${unitLabel})`
            }
          />
          {(algorithm === "both" || algorithm === "iterative") && (
            <Line
              type="monotone"
              dataKey={iterativeKey}
              name={iterativeKey}
              stroke="var(--chart-1)"
              strokeWidth={2.25}
              dot={{ r: 3.5, fill: "var(--chart-1)" }}
              activeDot={{ r: 5.5 }}
              isAnimationActive={false}
            />
          )}
          {(algorithm === "both" || algorithm === "recursive") && (
            <Line
              type="monotone"
              dataKey={recursiveKey}
              name={recursiveKey}
              stroke="var(--chart-2)"
              strokeWidth={2.25}
              dot={{ r: 3.5, fill: "var(--chart-2)" }}
              activeDot={{ r: 5.5 }}
              isAnimationActive={false}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
