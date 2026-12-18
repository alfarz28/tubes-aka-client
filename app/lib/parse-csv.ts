export type ParsedCsvData =
  | {
      kind: "coords"
      data: [number, number][]
      detectedColumns: string
      truncated: boolean
    }
  | {
      kind: "pairs"
      data: [number, number][]
      detectedColumns: string
      truncated: boolean
    }

const DEFAULT_MAX_ROWS = 50_000
// Read at most 8 MB from very large CSVs (e.g. 500+ MB files) so the browser never freezes.
const MAX_SLICE_BYTES = 8 * 1024 * 1024

const splitCsvLine = (line: string, delimiter: string): string[] => {
  const result: string[] = []
  let current = ""
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim())
      current = ""
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

const findColumnIndex = (headers: string[], candidates: string[]): number =>
  headers.findIndex((h) => candidates.includes(h))

const parseNumericCell = (raw: string | undefined): number => {
  if (!raw) return Number.NaN
  const cleaned = raw.trim().replace(/^"|"$/g, "").trim()
  if (!cleaned) return Number.NaN
  // Support thousand separators like "1,234" while keeping decimals like "40.769" or "-73.9549".
  const withoutThousands = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)
    ? cleaned.replace(/,/g, "")
    : cleaned
  if (!/^-?\d+(\.\d+)?$/.test(withoutThousands)) {
    return Number.NaN
  }
  return Number(withoutThousands)
}

const parseTimeToSeconds = (raw: string | undefined): number => {
  if (!raw) return Number.NaN
  const text = raw.trim().toUpperCase()
  const match = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/)
  if (!match) return Number.NaN

  let hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = match[3] ? Number(match[3]) : 0
  const meridiem = match[4]

  if (minutes > 59 || seconds > 59) return Number.NaN

  if (meridiem === "AM") {
    if (hours === 12) hours = 0
  } else if (meridiem === "PM") {
    if (hours < 12) hours += 12
  } else if (hours > 23) {
    return Number.NaN
  }

  const total = hours * 3600 + minutes * 60 + seconds
  return total === 0 ? 86400 : total
}

const extractFirstPositiveInt = (raw: string | undefined): number => {
  if (!raw) return Number.NaN
  const match = raw.match(/\d+/)
  if (!match) return Number.NaN
  const num = Number(match[0])
  return Number.isFinite(num) && num > 0 ? Math.min(num, 1_000_000_000) : Number.NaN
}

const detectDelimiter = (firstLine: string): string => {
  const colsComma = splitCsvLine(firstLine, ",").length
  const colsSemi = splitCsvLine(firstLine, ";").length
  const colsTab = splitCsvLine(firstLine, "\t").length
  if (colsSemi > colsComma && colsSemi >= colsTab) return ";"
  if (colsTab > colsComma && colsTab > colsSemi) return "\t"
  return ","
}

type Pair = [number, number]
type Cols = string[]

const toPositiveInt = (n: number): number => Math.max(1, Math.round(n))

// Reads lines until `limit` items are kept; `pick` returns null to skip a line.
const collect = <T>(
  lines: string[],
  delimiter: string,
  limit: number,
  wasFileSliced: boolean,
  pick: (cols: Cols) => T | null
): { items: T[]; truncated: boolean } => {
  const items: T[] = []
  let truncated = wasFileSliced
  for (const line of lines) {
    if (items.length >= limit) {
      truncated = true
      break
    }
    const item = pick(splitCsvLine(line, delimiter))
    if (item !== null) items.push(item)
  }
  return { items, truncated }
}

const pickNumbers =
  (i: number, j: number, toInt: boolean) =>
  (cols: Cols): Pair | null => {
    const a = parseNumericCell(cols[i])
    const b = parseNumericCell(cols[j])
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    return toInt ? [toPositiveInt(a), toPositiveInt(b)] : [a, b]
  }

// A series of n values becomes n - 1 consecutive pairs, so read one extra value.
const consecutivePairs = (
  lines: string[],
  delimiter: string,
  maxRows: number,
  wasFileSliced: boolean,
  pick: (cols: Cols) => number
) => {
  const { items, truncated } = collect(
    lines,
    delimiter,
    maxRows + 1,
    wasFileSliced,
    (cols) => {
      const v = pick(cols)
      return Number.isFinite(v) ? v : null
    }
  )
  const pairs = items.slice(1).map((v, i): Pair => [items[i], v])
  return { pairs, truncated }
}

const looksLikeCoordinate = (a: number, b: number): boolean =>
  Math.abs(a) <= 90 &&
  Math.abs(b) <= 180 &&
  (!Number.isInteger(a) || !Number.isInteger(b))

export const parseCsvContent = (
  rawText: string,
  maxRows = DEFAULT_MAX_ROWS,
  wasFileSliced = false
): ParsedCsvData => {
  const cleaned = rawText.replace(/^\uFEFF/, "").trim()
  if (!cleaned) {
    throw new Error("File CSV kosong.")
  }

  const allLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const firstLine = allLines[0]
  const delimiter = detectDelimiter(firstLine)
  const firstCols = splitCsvLine(firstLine, delimiter)
  const normalizedHeaders = firstCols.map((c) =>
    c.replace(/^"|"$/g, "").trim().toLowerCase()
  )
  const run = <T>(lines: string[], pick: (cols: Cols) => T | null) =>
    collect(lines, delimiter, maxRows, wasFileSliced, pick)

  // 1. Headerless 2+ numeric columns: lat/lon-like decimals are coordinates, else (a, b) pairs
  const nonEmptyFirstCols = firstCols.filter((c) => c !== "")
  const isHeaderlessNumeric =
    nonEmptyFirstCols.length >= 2 &&
    nonEmptyFirstCols.every((c) => Number.isFinite(parseNumericCell(c)))

  if (isHeaderlessNumeric) {
    const isCoords = looksLikeCoordinate(
      parseNumericCell(firstCols[0]),
      parseNumericCell(firstCols[1])
    )
    const { items, truncated } = run(allLines, pickNumbers(0, 1, !isCoords))
    if (isCoords) {
      if (items.length < 3) {
        throw new Error(
          `Kolom koordinat (kolom 1 & 2) membutuhkan minimal 3 baris valid, ditemukan ${items.length}.`
        )
      }
      return { kind: "coords", data: items, detectedColumns: "kolom 1 & 2 (lat, lon)", truncated }
    }
    if (items.length === 0) {
      throw new Error("Tidak ditemukan pasangan angka valid pada file CSV.")
    }
    return { kind: "pairs", data: items, detectedColumns: "kolom 1 & 2", truncated }
  }

  if (allLines.length < 2) {
    throw new Error("File CSV hanya memiliki header tanpa baris data.")
  }

  const dataLines = allLines.slice(1)

  // 2. Coordinate columns: (Lat, Lon), (latitude, longitude), (start_lat, start_lng)
  const latIdx = findColumnIndex(normalizedHeaders, [
    "lat",
    "latitude",
    "start_lat",
    "pickup_latitude",
  ])
  const lonIdx = findColumnIndex(normalizedHeaders, [
    "lon",
    "lng",
    "longitude",
    "start_lng",
    "start_lon",
    "pickup_longitude",
  ])

  if (latIdx !== -1 && lonIdx !== -1) {
    const { items, truncated } = run(dataLines, pickNumbers(latIdx, lonIdx, false))
    if (items.length < 3) {
      throw new Error(
        `Kolom koordinat (${firstCols[latIdx]}, ${firstCols[lonIdx]}) membutuhkan minimal 3 baris valid, ditemukan ${items.length}.`
      )
    }
    return {
      kind: "coords",
      data: items,
      detectedColumns: `${firstCols[latIdx]}, ${firstCols[lonIdx]}`,
      truncated,
    }
  }

  // 3. Explicit (a, b) pair columns
  const aIdx = findColumnIndex(normalizedHeaders, ["a"])
  const bIdx = findColumnIndex(normalizedHeaders, ["b"])

  if (aIdx !== -1 && bIdx !== -1) {
    const { items, truncated } = run(dataLines, pickNumbers(aIdx, bIdx, true))
    if (items.length > 0) {
      return {
        kind: "pairs",
        data: items,
        detectedColumns: `${firstCols[aIdx]}, ${firstCols[bIdx]}`,
        truncated,
      }
    }
  }

  // 4. Inspect sample rows to auto-detect numeric columns (covers active_vehicles/trips, Number of Trips/Vehicles, distance, locationID, Address number, etc.)
  const sampleSize = Math.min(dataLines.length, 40)
  const colNumericHits = new Array<number>(normalizedHeaders.length).fill(0)
  for (let i = 0; i < sampleSize; i += 1) {
    const cols = splitCsvLine(dataLines[i], delimiter)
    for (let c = 0; c < normalizedHeaders.length; c += 1) {
      if (normalizedHeaders[c] && Number.isFinite(parseNumericCell(cols[c]))) {
        colNumericHits[c] += 1
      }
    }
  }

  const numericColIndices = colNumericHits
    .map((hits, idx) => ({ hits, idx }))
    .filter((entry) => entry.hits >= Math.max(1, Math.floor(sampleSize * 0.5)))
    .map((entry) => entry.idx)

  // 4a. Two or more numeric columns (e.g. active_vehicles & trips, Number of Trips & Number of Vehicles)
  if (numericColIndices.length >= 2) {
    const [c1, c2] = numericColIndices
    const { items, truncated } = run(dataLines, pickNumbers(c1, c2, true))
    if (items.length > 0) {
      return {
        kind: "pairs",
        data: items,
        detectedColumns: `${firstCols[c1]}, ${firstCols[c2]}`,
        truncated,
      }
    }
  }

  // 4b. Single numeric column (e.g. distance, locationID in janjune-15, Address number in Dial7) -> consecutive pairs
  if (numericColIndices.length === 1) {
    const c1 = numericColIndices[0]
    const { pairs, truncated } = consecutivePairs(
      dataLines,
      delimiter,
      maxRows,
      wasFileSliced,
      (cols) => toPositiveInt(parseNumericCell(cols[c1]))
    )
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
        detectedColumns: `${firstCols[c1]} (pasangan berurutan)`,
        truncated,
      }
    }
  }

  // 5. Time + Address columns (covers American, Carmel, Diplo, Federal, Firstclass, Highclass, Prestige, Skyline)
  const timeIdx = normalizedHeaders.findIndex((h) => h.includes("time"))
  const addressIdx = normalizedHeaders.findIndex(
    (h) =>
      h.includes("address") ||
      h.includes("adress") ||
      h.includes("street") ||
      h.includes("routing")
  )

  if (timeIdx !== -1 && addressIdx !== -1) {
    const { items, truncated } = run(dataLines, (cols): Pair | null => {
      const timeSec = parseTimeToSeconds(cols[timeIdx])
      const addrNum = extractFirstPositiveInt(cols[addressIdx])
      return Number.isFinite(timeSec) && Number.isFinite(addrNum)
        ? [addrNum, timeSec]
        : null
    })
    if (items.length > 0) {
      return {
        kind: "pairs",
        data: items,
        detectedColumns: `${firstCols[addressIdx]} (nomor) & ${firstCols[timeIdx]} (detik)`,
        truncated,
      }
    }
  }

  if (timeIdx !== -1) {
    const { pairs, truncated } = consecutivePairs(
      dataLines,
      delimiter,
      maxRows,
      wasFileSliced,
      (cols) => parseTimeToSeconds(cols[timeIdx])
    )
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
        detectedColumns: `${firstCols[timeIdx]} (detik berurutan)`,
        truncated,
      }
    }
  }

  throw new Error(
    "Tidak ditemukan kolom koordinat, angka, atau waktu yang dapat diuji pada file CSV ini."
  )
}

export const parseCsvFile = async (
  file: File,
  maxRows = DEFAULT_MAX_ROWS
): Promise<ParsedCsvData> => {
  const isOversized = file.size > MAX_SLICE_BYTES
  const slice = isOversized ? file.slice(0, MAX_SLICE_BYTES) : file
  let text = await slice.text()

  // Drop the last potentially incomplete line if the file was sliced at the byte boundary.
  if (isOversized) {
    const lastNewline = text.lastIndexOf("\n")
    if (lastNewline > 0) {
      text = text.slice(0, lastNewline)
    }
  }

  return parseCsvContent(text, maxRows, isOversized)
}
