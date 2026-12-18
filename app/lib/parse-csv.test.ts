import assert from "node:assert/strict"
import { test } from "node:test"

import { parseCsvContent } from "./parse-csv.ts"

test("Uber Lat/Lon header -> coords", () => {
  const r = parseCsvContent(
    'Date/Time,Lat,Lon,Base\n"4/1/2014 0:11:00",40.769,-73.9549,B02512\n"4/1/2014 0:17:00",40.7267,-74.0345,B02512\n"4/1/2014 0:21:00",40.7316,-73.9873,B02512'
  )
  assert.equal(r.kind, "coords")
  assert.deepEqual(r.data[0], [40.769, -73.9549])
  assert.equal(r.data.length, 3)
})

test("a,b header -> rounded pairs", () => {
  const r = parseCsvContent("a,b\n1200,800\n6198.4,4698\nx,1")
  assert.equal(r.kind, "pairs")
  assert.deepEqual(r.data, [
    [1200, 800],
    [6198, 4698],
  ])
})

test("headerless integers -> pairs", () => {
  const r = parseCsvContent("1200;800\n729;243")
  assert.equal(r.kind, "pairs")
  assert.deepEqual(r.data[1], [729, 243])
})

test("headerless lat/lon decimals -> coords, not [41, 1]", () => {
  const r = parseCsvContent("40.769,-73.9549\n40.7267,-74.0345\n40.7316,-73.9873")
  assert.equal(r.kind, "coords")
  assert.deepEqual(r.data[0], [40.769, -73.9549])
})

test("single numeric column -> consecutive pairs", () => {
  const r = parseCsvContent("distance\n10\n20\n30")
  assert.equal(r.kind, "pairs")
  assert.deepEqual(r.data, [
    [10, 20],
    [20, 30],
  ])
})

test("time + address -> [address number, seconds]", () => {
  const r = parseCsvContent("Time,Street Address\n12:30 PM,350 5th Ave")
  assert.deepEqual(r.data[0], [350, 45000])
})

test("maxRows truncates", () => {
  const r = parseCsvContent("a,b\n1,2\n3,4\n5,6", 2)
  assert.equal(r.data.length, 2)
  assert.equal(r.truncated, true)
})

test("empty file throws", () => {
  assert.throws(() => parseCsvContent("  \n"), /kosong/)
})
