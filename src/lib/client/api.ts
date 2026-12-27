'use client'

export class ApiClientError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
  }
}

export async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin', cache: 'no-store' })
  if (!response.ok) {
    let message = `Erro ${response.status} ao processar a solicitação.`
    let code: string | undefined
    try {
      const data = await response.json()
      if (typeof data.error === 'string') message = data.error
      if (typeof data.code === 'string') code = data.code
    } catch {
      // resposta sem JSON
    }
    throw new ApiClientError(message, response.status, code)
  }
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const apiGet = <T = unknown>(url: string) => api<T>(url)
export const apiPost = <T = unknown>(url: string, body?: unknown, init?: RequestInit) =>
  api<T>(url, {
    method: 'POST',
    ...(body instanceof FormData
      ? { body }
      : body !== undefined ? { body: JSON.stringify(body) } : {}),
    ...init,
  })
export const apiPatch = <T = unknown>(url: string, body: unknown) =>
  api<T>(url, { method: 'PATCH', body: JSON.stringify(body) })
export const apiDelete = <T = unknown>(url: string) => api<T>(url, { method: 'DELETE' })

export async function downloadFile(url: string, filename: string): Promise<void> {
  const response = await fetch(url, { credentials: 'same-origin' })
  if (!response.ok) {
    let message = 'Não foi possível baixar o arquivo.'
    try { message = (await response.json()).error ?? message } catch { /* noop */ }
    throw new ApiClientError(message, response.status)
  }
  const blob = await response.blob()
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}

export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}
