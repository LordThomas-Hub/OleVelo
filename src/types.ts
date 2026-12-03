export type Subcategory = {
  id: string
  name: string
}

export type Category = {
  id: string
  name: string
  subcategories: Subcategory[]
}

export type Item = {
  id: string
  subcategoryId: string
  name: string
  price: number
  quantity: number
  image: string | null
  createdAt: string
}

export type Db = {
  categories: Category[]
  items: Item[]
}
