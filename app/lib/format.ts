import type { TimeUnit } from "~/components/benchmark-chart"

export const formatTime = (ns: number, us: number, unit: TimeUnit): string =>
  unit === "ns"
    ? `${ns.toLocaleString("id-ID")} ns`
    : `${us.toLocaleString("id-ID", { maximumFractionDigits: 3 })} µs`

export const downloadCsv = (
  filename: string,
  header: string[],
  rows: (string | number)[][]
) => {
  const csv = [header, ...rows].map((r) => r.join(",")).join("\n")
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
