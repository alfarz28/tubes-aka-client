import { apiHandler } from "~/lib/api-handler"

export type BenchmarkScenario = "real" | "best" | "worst" | "custom"
export type BenchmarkSize = number | "all"
export type SampleLimit = number | "all"

export interface GetBenchmarkParams {
  sizes?: BenchmarkSize[] | string
  scenario?: BenchmarkScenario
  file?: string
  sample_limit?: SampleLimit
}

export interface PostBenchmarkRequest {
  pairs?: [number, number][]
  coords?: [number, number][]
  file?: string
  sizes?: number[]
  sample_limit?: SampleLimit
}

export interface BenchmarkPoint {
  size: number
  iterative_ns: number
  recursive_ns: number
  iterative_us: number
  recursive_us: number
}

export interface RatioSample {
  a: number
  b: number
  gcd: number
  ratio_a: number
  ratio_b: number
}

export interface BenchmarkResponse {
  scenario: BenchmarkScenario
  source: string
  total_pairs_available: number
  results: BenchmarkPoint[]
  samples: RatioSample[]
}

export const getBenchmark = (
  params: GetBenchmarkParams = {},
  signal?: AbortSignal
): Promise<BenchmarkResponse> => {
  const query: Record<string, string | number> = {}

  if (params.sizes !== undefined) {
    query.sizes = Array.isArray(params.sizes)
      ? params.sizes.join(",")
      : params.sizes
  }
  if (params.scenario !== undefined) {
    query.scenario = params.scenario
  }
  if (params.file !== undefined && params.file.trim() !== "") {
    query.file = params.file
  }
  if (params.sample_limit !== undefined) {
    query.sample_limit = params.sample_limit
  }

  return apiHandler.get<BenchmarkResponse>("/api/benchmark", {
    params: query,
    signal,
  })
}

export const postBenchmark = (
  payload: PostBenchmarkRequest,
  signal?: AbortSignal
): Promise<BenchmarkResponse> =>
  apiHandler.post<BenchmarkResponse, PostBenchmarkRequest>(
    "/api/benchmark",
    payload,
    { signal }
  )
