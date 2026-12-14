import axios, { AxiosError, type AxiosRequestConfig } from "axios"

type FastApiValidationItem = {
  loc?: (string | number)[]
  msg?: string
}

type FastApiErrorBody = {
  detail?: string | FastApiValidationItem[]
  message?: string
  error?: string
}

export class ApiError extends Error {
  status?: number
  data?: unknown

  constructor(message: string, status?: number, data?: unknown) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.data = data
  }
}

export const isRequestCanceled = (error: unknown): boolean =>
  axios.isCancel(error)

const getBaseUrl = (): string => {
  const fromVite = import.meta.env.API_BASE_URL
  if (fromVite) {
    return fromVite
  }
  if (typeof process !== "undefined" && process.env.BASE_URL) {
    return process.env.BASE_URL
  }
  return ""
}

const extractErrorMessage = (
  data: FastApiErrorBody | undefined,
  fallback: string
): string => {
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail
  }
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => {
        const field = item.loc?.slice(1).join(".")
        const msg = item.msg ?? "Invalid value"
        return field ? `${field}: ${msg}` : msg
      })
      .join("; ")
  }
  return data?.message || data?.error || fallback
}

export const apiClient = axios.create({
  baseURL: getBaseUrl(),
  timeout: 300_000,
  headers: {
    "Content-Type": "application/json",
  },
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }
    if (error instanceof AxiosError) {
      const responseData = error.response?.data as FastApiErrorBody | undefined
      const message = extractErrorMessage(
        responseData,
        error.message || "Request failed"
      )
      return Promise.reject(
        new ApiError(message, error.response?.status, error.response?.data)
      )
    }
    return Promise.reject(error)
  }
)

export const apiHandler = {
  get: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const { data } = await apiClient.get<T>(url, config)
    return data
  },
  post: async <T, D = unknown>(
    url: string,
    payload?: D,
    config?: AxiosRequestConfig
  ): Promise<T> => {
    const { data } = await apiClient.post<T>(url, payload, config)
    return data
  },
  put: async <T, D = unknown>(
    url: string,
    payload?: D,
    config?: AxiosRequestConfig
  ): Promise<T> => {
    const { data } = await apiClient.put<T>(url, payload, config)
    return data
  },
  patch: async <T, D = unknown>(
    url: string,
    payload?: D,
    config?: AxiosRequestConfig
  ): Promise<T> => {
    const { data } = await apiClient.patch<T>(url, payload, config)
    return data
  },
  delete: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const { data } = await apiClient.delete<T>(url, config)
    return data
  },
}
