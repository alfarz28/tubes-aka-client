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

  if (allLines.length === 0) {
    throw new Error("Tidak ada baris data pada file CSV.")
  }

  const firstLine = allLines[0]
  const delimiter = detectDelimiter(firstLine)
  const firstCols = splitCsvLine(firstLine, delimiter)
  const normalizedHeaders = firstCols.map((c) =>
    c.replace(/^"|"$/g, "").trim().toLowerCase()
  )

  // 1. Headerless 2+ numeric columns
  const nonEmptyFirstCols = firstCols.filter((c) => c !== "")
  const isHeaderlessNumeric =
    nonEmptyFirstCols.length >= 2 &&
    nonEmptyFirstCols.every((c) => Number.isFinite(parseNumericCell(c)))

  if (isHeaderlessNumeric) {
    const pairs: [number, number][] = []
    let truncated = wasFileSliced
    for (const line of allLines) {
      if (pairs.length >= maxRows) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const a = parseNumericCell(cols[0])
      const b = parseNumericCell(cols[1])
      if (Number.isFinite(a) && Number.isFinite(b)) {
        pairs.push([Math.max(1, Math.round(a)), Math.max(1, Math.round(b))])
      }
    }
    if (pairs.length === 0) {
      throw new Error("Tidak ditemukan pasangan angka valid pada file CSV.")
    }
    return {
      kind: "pairs",
      data: pairs,
      detectedColumns: "kolom 1 & 2",
      truncated,
    }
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
    const coords: [number, number][] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (coords.length >= maxRows) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const lat = parseNumericCell(cols[latIdx])
      const lon = parseNumericCell(cols[lonIdx])
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        coords.push([lat, lon])
      }
    }
    if (coords.length < 3) {
      throw new Error(
        `Kolom koordinat (${firstCols[latIdx]}, ${firstCols[lonIdx]}) membutuhkan minimal 3 baris valid, ditemukan ${coords.length}.`
      )
    }
    return {
      kind: "coords",
      data: coords,
      detectedColumns: `${firstCols[latIdx]}, ${firstCols[lonIdx]}`,
      truncated,
    }
  }

  // 3. Explicit (a, b) pair columns
  const aIdx = findColumnIndex(normalizedHeaders, ["a"])
  const bIdx = findColumnIndex(normalizedHeaders, ["b"])

  if (aIdx !== -1 && bIdx !== -1) {
    const pairs: [number, number][] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (pairs.length >= maxRows) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const a = parseNumericCell(cols[aIdx])
      const b = parseNumericCell(cols[bIdx])
      if (Number.isFinite(a) && Number.isFinite(b)) {
        pairs.push([Math.max(1, Math.round(a)), Math.max(1, Math.round(b))])
      }
    }
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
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

  // 4a. Prefer explicit distance column if present as single-column distance series
  const distIdx = findColumnIndex(normalizedHeaders, [
    "distance",
    "jarak",
    "meters",
    "meter",
  ])
  if (distIdx !== -1 && numericColIndices.length === 1) {
    const values: number[] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (values.length >= maxRows + 1) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const val = parseNumericCell(cols[distIdx])
      if (Number.isFinite(val)) {
        values.push(Math.max(1, Math.round(val)))
      }
    }
    const pairs: [number, number][] = []
    for (let i = 0; i + 1 < values.length; i += 1) {
      pairs.push([values[i], values[i + 1]])
    }
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
        detectedColumns: `${firstCols[distIdx]} (berurutan)`,
        truncated,
      }
    }
  }

  // 4b. Two or more numeric columns (e.g. active_vehicles & trips, Number of Trips & Number of Vehicles)
  if (numericColIndices.length >= 2) {
    const c1 = numericColIndices[0]
    const c2 = numericColIndices[1]
    const pairs: [number, number][] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (pairs.length >= maxRows) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const a = parseNumericCell(cols[c1])
      const b = parseNumericCell(cols[c2])
      if (Number.isFinite(a) && Number.isFinite(b)) {
        pairs.push([Math.max(1, Math.round(a)), Math.max(1, Math.round(b))])
      }
    }
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
        detectedColumns: `${firstCols[c1]}, ${firstCols[c2]}`,
        truncated,
      }
    }
  }

  // 4c. Single numeric column (e.g. locationID in janjune-15, Address number in Dial7) -> consecutive pairs
  if (numericColIndices.length === 1) {
    const c1 = numericColIndices[0]
    const values: number[] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (values.length >= maxRows + 1) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const val = parseNumericCell(cols[c1])
      if (Number.isFinite(val)) {
        values.push(Math.max(1, Math.round(val)))
      }
    }
    const pairs: [number, number][] = []
    for (let i = 0; i + 1 < values.length; i += 1) {
      pairs.push([values[i], values[i + 1]])
    }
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
  const timeIdx = normalizedHeaders.findIndex(
    (h) => h === "time" || h.includes("time")
  )
  const addressIdx = normalizedHeaders.findIndex(
    (h) =>
      h.includes("address") ||
      h.includes("adress") ||
      h.includes("street") ||
      h.includes("routing")
  )

  if (timeIdx !== -1 && addressIdx !== -1) {
    const pairs: [number, number][] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (pairs.length >= maxRows) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const timeSec = parseTimeToSeconds(cols[timeIdx])
      const addrNum = extractFirstPositiveInt(cols[addressIdx])
      if (Number.isFinite(timeSec) && Number.isFinite(addrNum)) {
        pairs.push([addrNum, timeSec])
      }
    }
    if (pairs.length > 0) {
      return {
        kind: "pairs",
        data: pairs,
        detectedColumns: `${firstCols[addressIdx]} (nomor) & ${firstCols[timeIdx]} (detik)`,
        truncated,
      }
    }
  }

  if (timeIdx !== -1) {
    const times: number[] = []
    let truncated = wasFileSliced
    for (const line of dataLines) {
      if (times.length >= maxRows + 1) {
        truncated = true
        break
      }
      const cols = splitCsvLine(line, delimiter)
      const timeSec = parseTimeToSeconds(cols[timeIdx])
      if (Number.isFinite(timeSec)) {
        times.push(timeSec)
      }
    }
    const pairs: [number, number][] = []
    for (let i = 0; i + 1 < times.length; i += 1) {
      pairs.push([times[i], times[i + 1]])
    }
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
