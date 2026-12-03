import type { Category, Db, Item, Subcategory } from './types'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Noget gik galt')
  }
  return data as T
}

export const api = {
  me: () => request<{ ok: boolean }>('/api/me'),
  login: (password: string) =>
    request<{ ok: boolean }>('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/logout', { method: 'POST' }),
  data: () => request<Db>('/api/data'),
  createCategory: (name: string) =>
    request<Category>('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  renameCategory: (id: string, name: string) =>
    request<Category>(`/api/categories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  deleteCategory: (id: string) =>
    request<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),
  createSubcategory: (categoryId: string, name: string) =>
    request<Subcategory>(`/api/categories/${categoryId}/subcategories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  renameSubcategory: (id: string, name: string) =>
    request<Subcategory>(`/api/subcategories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  deleteSubcategory: (id: string) =>
    request<{ ok: boolean }>(`/api/subcategories/${id}`, { method: 'DELETE' }),
  saveItem: (form: FormData, itemId?: string) =>
    request<Item>(itemId ? `/api/items/${itemId}` : '/api/items', {
      method: itemId ? 'PATCH' : 'POST',
      body: form,
    }),
  deleteItem: (id: string) =>
    request<{ ok: boolean }>(`/api/items/${id}`, { method: 'DELETE' }),
}

export function imageUrl(image: string | null) {
  if (!image) return null
  if (image.startsWith('data:')) return image
  return `/uploads/${image}`
}
