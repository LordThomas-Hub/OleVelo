import { useEffect, useMemo, useState } from 'react'
import { api, imageUrl } from './api'
import type { Category, Db, Item, Subcategory } from './types'

const emptyDb: Db = { categories: [], items: [] }

type Modal =
  | { type: 'item'; item?: Item }
  | { type: 'confirm'; title: string; body: string; onYes: () => void }

export default function App() {
  const [ready, setReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [db, setDb] = useState<Db>(emptyDb)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({})
  const [addingCat, setAddingCat] = useState(false)
  const [addingSub, setAddingSub] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [modal, setModal] = useState<Modal | null>(null)

  async function refresh() {
    setDb(await api.data())
  }

  useEffect(() => {
    api
      .me()
      .then((me) => {
        setAuthed(me.ok)
        if (me.ok) return refresh()
      })
      .finally(() => setReady(true))
  }, [])

  const selectedMeta = useMemo(() => {
    for (const category of db.categories) {
      const subcategory = category.subcategories.find((s) => s.id === selected)
      if (subcategory) return { category, subcategory }
    }
    return null
  }, [db, selected])

  const searching = query.trim().length > 0
  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) {
      return db.items.filter((item) => item.name.toLowerCase().includes(q))
    }
    if (!selected) return []
    return db.items.filter((item) => item.subcategoryId === selected)
  }, [db.items, query, selected])

  if (!ready) return <div className="login">Indlæser…</div>

  if (!authed) {
    return (
      <div className="login">
        <form
          className="login-card"
          onSubmit={async (event) => {
            event.preventDefault()
            setError('')
            try {
              await api.login(password)
              setAuthed(true)
              await refresh()
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Forkert adgangskode')
            }
          }}
        >
          <h1>Velo-lager</h1>
          <p>Oversigt over veloer og reservedele. Log ind med familiens adgangskode.</p>
          <label className="field">
            <span>Adgangskode</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button className="primary" type="submit">
            Åbn lageret
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <strong>Velo-lager</strong>
          <span>Samling og reservedele</span>
        </div>
        <input
          className="search"
          placeholder="Søg i alle annoncer"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="sidebar-section">
          <span>Kategorier</span>
          <button className="text-btn" type="button" onClick={() => setAddingCat(true)}>
            + Ny
          </button>
        </div>
        <div className="tree">
          {addingCat ? (
            <form
              className="inline-form"
              onSubmit={async (event) => {
                event.preventDefault()
                if (!newName.trim()) return
                const category = await api.createCategory(newName.trim())
                setDb(await api.data())
                setOpenCats((prev) => ({ ...prev, [category.id]: true }))
                setAddingCat(false)
                setNewName('')
              }}
            >
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Fx Hjul"
              />
              <button className="ghost" type="submit">
                Gem
              </button>
            </form>
          ) : null}
          {db.categories.map((category) => (
            <CategoryBlock
              key={category.id}
              category={category}
              open={openCats[category.id] ?? true}
              selected={selected}
              addingSub={addingSub === category.id}
              newName={newName}
              onToggle={() =>
                setOpenCats((prev) => ({ ...prev, [category.id]: !(prev[category.id] ?? true) }))
              }
              onSelect={(id) => {
                setSelected(id)
                setQuery('')
              }}
              onAddSub={() => {
                setAddingSub(category.id)
                setNewName('')
                setOpenCats((prev) => ({ ...prev, [category.id]: true }))
              }}
              onChangeNewName={setNewName}
              onCancelAdd={() => {
                setAddingSub(null)
                setNewName('')
              }}
              onCreateSub={async () => {
                if (!newName.trim()) return
                const sub = await api.createSubcategory(category.id, newName.trim())
                await refresh()
                setSelected(sub.id)
                setAddingSub(null)
                setNewName('')
              }}
              onRename={async (kind, id, name) => {
                if (kind === 'category') await api.renameCategory(id, name)
                else await api.renameSubcategory(id, name)
                await refresh()
              }}
              onDelete={(kind, id, name) => {
                setModal({
                  type: 'confirm',
                  title: `Slet ${kind === 'category' ? 'kategori' : 'underkategori'}?`,
                  body: `“${name}” og tilhørende annoncer slettes.`,
                  onYes: async () => {
                    if (kind === 'category') await api.deleteCategory(id)
                    else await api.deleteSubcategory(id)
                    if (selected) {
                      const stillThere =
                        kind === 'subcategory'
                          ? selected !== id
                          : db.categories
                              .find((c) => c.id === id)
                              ?.subcategories.every((s) => s.id !== selected)
                      if (!stillThere) setSelected(null)
                    }
                    await refresh()
                    setModal(null)
                  },
                })
              }}
            />
          ))}
        </div>
        <button
          className="ghost logout"
          type="button"
          onClick={async () => {
            await api.logout()
            setAuthed(false)
          }}
        >
          Log ud
        </button>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <p className="crumb">
              {searching
                ? 'Søgning'
                : selectedMeta
                  ? `${selectedMeta.category.name} / ${selectedMeta.subcategory.name}`
                  : 'Vælg en underkategori'}
            </p>
            <h1>
              {searching
                ? `Fundet: ${visibleItems.length}`
                : selectedMeta
                  ? selectedMeta.subcategory.name
                  : 'Lageret'}
            </h1>
          </div>
          {selectedMeta && !searching ? (
            <button className="primary" type="button" onClick={() => setModal({ type: 'item' })}>
              Ny annonce
            </button>
          ) : null}
        </div>

        {!searching && !selectedMeta ? (
          <div className="empty">
            <h2>Start i sidebjælken</h2>
            <p>Opret en kategori, fx Hjul eller Stel, og derefter en underkategori. Tryk på underkategorien for at se fotoalbummet.</p>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="empty">
            <h2>{searching ? 'Ingen matcher' : 'Albummet er tomt'}</h2>
            <p>
              {searching
                ? 'Prøv et andet navn.'
                : 'Tryk på “Ny annonce” og tilføj billede, navn, pris og antal.'}
            </p>
          </div>
        ) : (
          <div className="album">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                className="card"
                type="button"
                onClick={() => setModal({ type: 'item', item })}
              >
                <div className="thumb">
                  {imageUrl(item.image) ? (
                    <img src={imageUrl(item.image)!} alt={item.name} />
                  ) : (
                    <div className="placeholder">🚲</div>
                  )}
                </div>
                <div className="card-body">
                  <h2>{item.name}</h2>
                  <div className="meta">
                    <span>{formatPrice(item.price)}</span>
                    <span>{item.quantity} stk.</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {modal?.type === 'item' && (selectedMeta || modal.item) ? (
        <ItemModal
          subcategory={
            modal.item
              ? findSub(db, modal.item.subcategoryId)
              : selectedMeta!.subcategory
          }
          item={modal.item}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await refresh()
            setModal(null)
          }}
          onDelete={
            modal.item
              ? () => {
                  const item = modal.item!
                  setModal({
                    type: 'confirm',
                    title: 'Slet annonce?',
                    body: `“${item.name}” fjernes fra lageret.`,
                    onYes: async () => {
                      await api.deleteItem(item.id)
                      await refresh()
                      setModal(null)
                    },
                  })
                }
              : undefined
          }
        />
      ) : null}

      {modal?.type === 'confirm' ? (
        <div className="overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{modal.title}</h2>
            <p>{modal.body}</p>
            <div className="actions">
              <button className="main-ghost" type="button" onClick={() => setModal(null)}>
                Fortryd
              </button>
              <button className="danger" type="button" onClick={() => void modal.onYes()}>
                Slet
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function findSub(db: Db, id: string): Subcategory {
  for (const category of db.categories) {
    const match = category.subcategories.find((s) => s.id === id)
    if (match) return match
  }
  return { id, name: 'Annonce' }
}

function formatPrice(value: number) {
  return new Intl.NumberFormat('da-DK', {
    style: 'currency',
    currency: 'DKK',
    maximumFractionDigits: 0,
  }).format(value)
}

function CategoryBlock({
  category,
  open,
  selected,
  addingSub,
  newName,
  onToggle,
  onSelect,
  onAddSub,
  onChangeNewName,
  onCancelAdd,
  onCreateSub,
  onRename,
  onDelete,
}: {
  category: Category
  open: boolean
  selected: string | null
  addingSub: boolean
  newName: string
  onToggle: () => void
  onSelect: (id: string) => void
  onAddSub: () => void
  onChangeNewName: (value: string) => void
  onCancelAdd: () => void
  onCreateSub: () => void
  onRename: (kind: 'category' | 'subcategory', id: string, name: string) => void
  onDelete: (kind: 'category' | 'subcategory', id: string, name: string) => void
}) {
  return (
    <div className="category">
      <div className="row">
        <button className="cat-btn" type="button" onClick={onToggle}>
          {open ? '▾' : '▸'} {category.name}
        </button>
        <button className="text-btn" type="button" onClick={onAddSub} title="Ny underkategori">
          +
        </button>
        <button
          className="text-btn"
          type="button"
          onClick={() => {
            const name = window.prompt('Nyt navn på kategorien', category.name)
            if (name?.trim()) onRename('category', category.id, name.trim())
          }}
        >
          ✎
        </button>
        <button className="text-btn" type="button" onClick={() => onDelete('category', category.id, category.name)}>
          ×
        </button>
      </div>
      {open ? (
        <div className="subs">
          {category.subcategories.map((sub) => (
            <div className="row" key={sub.id}>
              <button
                className={`sub-btn${selected === sub.id ? ' active' : ''}`}
                type="button"
                onClick={() => onSelect(sub.id)}
              >
                {sub.name}
              </button>
              <button
                className="text-btn"
                type="button"
                onClick={() => {
                  const name = window.prompt('Nyt navn på underkategorien', sub.name)
                  if (name?.trim()) onRename('subcategory', sub.id, name.trim())
                }}
              >
                ✎
              </button>
              <button className="text-btn" type="button" onClick={() => onDelete('subcategory', sub.id, sub.name)}>
                ×
              </button>
            </div>
          ))}
          {addingSub ? (
            <form
              className="inline-form"
              onSubmit={(event) => {
                event.preventDefault()
                onCreateSub()
              }}
            >
              <input
                autoFocus
                value={newName}
                onChange={(e) => onChangeNewName(e.target.value)}
                placeholder="Fx Forhjul"
              />
              <button className="ghost" type="submit">
                Gem
              </button>
              <button className="ghost" type="button" onClick={onCancelAdd}>
                ×
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function ItemModal({
  subcategory,
  item,
  onClose,
  onSaved,
  onDelete,
}: {
  subcategory: Subcategory
  item?: Item
  onClose: () => void
  onSaved: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? String(item.price) : '')
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : '1')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const preview = file ? URL.createObjectURL(file) : imageUrl(item?.image ?? null)

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          const form = new FormData()
          form.set('subcategoryId', item?.subcategoryId ?? subcategory.id)
          form.set('name', name.trim())
          form.set('price', price)
          form.set('quantity', quantity)
          if (file) form.set('image', file)
          try {
            await api.saveItem(form, item?.id)
            onSaved()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Kunne ikke gemme')
          }
        }}
      >
        <h2>{item ? 'Rediger annonce' : `Ny annonce i ${subcategory.name}`}</h2>
        {preview ? <img className="preview" src={preview} alt="" /> : null}
        <label className="file-btn">
          {file || item?.image ? 'Skift billede' : 'Vælg billede'}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className="field">
          <span>Navn</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="field">
          <span>Pris (kr.)</span>
          <input
            type="number"
            min="0"
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Antal</span>
          <input
            type="number"
            min="0"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <div className="actions">
          {onDelete ? (
            <button className="danger" type="button" onClick={onDelete}>
              Slet
            </button>
          ) : null}
          <button className="main-ghost" type="button" onClick={onClose}>
            Fortryd
          </button>
          <button className="primary" type="submit">
            Gem
          </button>
        </div>
      </form>
    </div>
  )
}
