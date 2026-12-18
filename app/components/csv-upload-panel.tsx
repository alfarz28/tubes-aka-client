import * as React from "react"
import { FileSpreadsheetIcon, UploadIcon, XIcon } from "lucide-react"

import { Button } from "~/components/ui/button"
import { parseCsvFile, type ParsedCsvData } from "~/lib/parse-csv"

export type UploadedCsv = { name: string; sizeKb: number; csv: ParsedCsvData }

export function CsvUploadPanel({
  value,
  onChange,
  onError,
  disabled,
}: {
  value: UploadedCsv | null
  onChange: (next: UploadedCsv | null) => void
  onError: (message: string | null) => void
  disabled: boolean
}) {
  const [isDragging, setIsDragging] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  const processFile = async (file: File) => {
    onError(null)
    const isCsv =
      file.name.toLowerCase().endsWith(".csv") ||
      file.type === "text/csv" ||
      file.type === "application/vnd.ms-excel"
    if (!isCsv) {
      onError("File ini bukan CSV. Pilih file berakhiran .csv.")
      return
    }
    try {
      const csv = await parseCsvFile(file)
      onChange({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        csv,
      })
    } catch (err) {
      onChange(null)
      onError(err instanceof Error ? err.message : "File CSV tidak bisa dibaca. Coba simpan ulang sebagai CSV, lalu unggah lagi.")
    }
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) await processFile(file)
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (disabled) return
    event.dataTransfer.dropEffect = "copy"
    setIsDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false)
    }
  }

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (disabled) return
    const file = event.dataTransfer.files?.[0]
    if (file) await processFile(file)
  }

  const handleClear = () => {
    onChange(null)
    onError(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor="upload-csv-file"
        className="text-xs font-medium text-foreground"
      >
        File CSV
      </label>
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => void handleDrop(e)}
        className={`flex flex-col gap-3 rounded-lg border-2 border-dashed p-5 transition-colors ${
          isDragging
            ? "border-[var(--chart-1)] bg-accent/60"
            : "border-input bg-muted/20 hover:border-ring/70"
        }`}
      >
        <input
          ref={fileInputRef}
          id="upload-csv-file"
          type="file"
          accept=".csv,text/csv"
          disabled={disabled}
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
        />
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <UploadIcon
            className={`size-6 ${
              isDragging
                ? "text-[var(--chart-1)]"
                : "text-muted-foreground"
            }`}
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-foreground">
            {isDragging
              ? "Lepaskan file di sini"
              : "Tarik file .csv ke sini"}
          </p>
          <p className="text-xs text-muted-foreground">
            atau pilih dari perangkat
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-11 md:min-h-8"
            >
              <UploadIcon aria-hidden="true" />
              {value
                ? "Ganti file"
                : "Pilih file"}
            </Button>
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleClear}
                disabled={disabled}
                className="min-h-11 md:min-h-8"
              >
                <XIcon aria-hidden="true" />
                Hapus file
              </Button>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Kolom yang dikenali: koordinat (<code>Lat</code> dan{" "}
          <code>Lon</code>), pasangan <code>a</code> dan <code>b</code>, kolom
          angka seperti <code>trips</code> atau <code>distance</code>, serta
          kolom waktu dan alamat.
        </p>

        {value && (
          <div className="flex flex-col items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <FileSpreadsheetIcon
                className="size-4 shrink-0 text-[var(--chart-1)]"
                aria-hidden="true"
              />
              <span className="font-medium text-foreground">
                {value.name}
              </span>
              <span className="text-muted-foreground">
                ({value.sizeKb.toLocaleString("id-ID")} KB)
              </span>
              <span className="text-muted-foreground">
                • Terdeteksi{" "}
                <strong className="text-foreground">
                  {value.csv.kind === "coords"
                    ? `${value.csv.data.length.toLocaleString("id-ID")} koordinat`
                    : `${value.csv.data.length.toLocaleString("id-ID")} pasangan`}
                </strong>{" "}
                dari kolom{" "}
                <code>{value.csv.detectedColumns}</code>
              </span>
            </div>
            {value.csv.truncated && (
              <p className="text-center text-[11px] text-muted-foreground">
                File ini besar, jadi hanya 50.000 baris pertama yang
                dipakai.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
