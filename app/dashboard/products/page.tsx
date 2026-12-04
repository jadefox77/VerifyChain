import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Package } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { requireWorkspace } from "@/lib/workspace"
import { can } from "@/lib/permissions"
import { PageHeader } from "@/components/ui/page-header"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, buttonSecondary, card, cardHeader, cardTitle, fieldHint, fieldLabel, inputBase } from "@/lib/ui"
import {
  HIDDEN_CODE_HINT_MAX,
  PRODUCT_CATEGORY_SUGGESTIONS,
  PRODUCT_PACKAGING,
  categoryLabel,
  isPackagingKey,
  packagingLabel,
} from "@/lib/packaging"

export const metadata: Metadata = { title: "Products" }

const MODES = [
  {
    value: "PAIRED",
    title: "Two-code protection",
    badge: "Strongest, for products that are opened",
    body: "A visible code on the outside and a hidden code your customer only reaches after opening: inside a cap, lid, box flap or seal. Catches copied labels and reused packaging.",
  },
  {
    value: "SINGLE",
    title: "Single-code protection",
    badge: null,
    body: "One code per unit, for sachets, cans, pouches, bags and wrappers. Print it under a scratch-off panel or across the seal for extra protection. A visible code can be copied, so whoever checks a copy first is told it is genuine. Every later check is caught, and a code checked from several phones is reported to you.",
  },
]

function HintField({ id, defaultValue }: { id: string; defaultValue?: string | null }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={fieldLabel}>
        Where is the hidden code? <span className="font-normal text-gray-500 dark:text-gray-400">(two-code products)</span>
      </label>
      <input
        id={id}
        name="hiddenCodeHint"
        type="text"
        maxLength={HIDDEN_CODE_HINT_MAX}
        defaultValue={defaultValue ?? ""}
        placeholder="e.g. under the foil seal"
        aria-describedby={`${id}-hint`}
        className={inputBase}
      />
      <p id={`${id}-hint`} className={fieldHint}>
        Finishes the sentence shoppers see: &quot;You will find it ...&quot;. Leave blank to use a standard phrase for the
        packaging, such as &quot;inside the cap&quot;.
      </p>
    </div>
  )
}

function PackagingSelect({ id, defaultValue, required }: { id: string; defaultValue?: string | null; required?: boolean }) {
  return (
    <select id={id} name="packagingType" required={required} defaultValue={defaultValue ?? ""} className={inputBase}>
      <option value="" disabled={required}>
        {required ? "Choose packaging" : "Not set"}
      </option>
      {PRODUCT_PACKAGING.map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
    </select>
  )
}

export default async function ProductsPage() {
  const { manufacturer, role } = await requireWorkspace("viewProducts")
  const canManage = can(role, "manageProducts")

  const products = await prisma.product.findMany({
    where: { manufacturerId: manufacturer.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { batches: true } } },
  })

  return (
    <div className="space-y-8">
      <PageHeader
        title="Products"
        description="Each batch of codes belongs to a product. Choose how a product is verified when you add it."
      />

      <div className={`grid items-start gap-6 ${canManage ? "lg:grid-cols-[minmax(0,26rem)_1fr]" : ""}`}>
        {canManage && (
        <section className={card} aria-labelledby="add-product">
          <div className={cardHeader}>
            <h2 id="add-product" className={cardTitle}>
              Add a product
            </h2>
          </div>
          <form action={createProduct} className="space-y-5 p-5">
            <div className="space-y-1.5">
              <label htmlFor="name" className={fieldLabel}>
                Product name
              </label>
              <input id="name" name="name" type="text" required maxLength={120} placeholder="e.g. Shea Butter Body Cream 250ml" className={inputBase} />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="category" className={fieldLabel}>
                Category
              </label>
              <input
                id="category"
                name="category"
                type="text"
                required
                maxLength={60}
                list="category-suggestions"
                placeholder="e.g. Skincare"
                aria-describedby="category-hint"
                className={inputBase}
              />
              <datalist id="category-suggestions">
                {PRODUCT_CATEGORY_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <p id="category-hint" className={fieldHint}>
                What the product is. Shoppers see this on the check page.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="packagingType" className={fieldLabel}>
                Packaging that carries the code
              </label>
              <PackagingSelect id="packagingType" required />
            </div>

            <fieldset className="space-y-2">
              <legend className={fieldLabel}>How shoppers verify it</legend>
              {MODES.map((opt) => (
                <label
                  key={opt.value}
                  className="flex cursor-pointer gap-3 rounded-lg border border-gray-300 p-3.5 transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50/60 dark:border-gray-700 dark:has-[:checked]:border-brand-400 dark:has-[:checked]:bg-brand-500/10"
                >
                  <input
                    type="radio"
                    name="authMode"
                    value={opt.value}
                    defaultChecked={opt.value === "PAIRED"}
                    className="mt-0.5 h-4 w-4 accent-brand-600"
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-900 dark:text-white">
                      {opt.title}
                      {opt.badge && (
                        <span className="ml-2 align-middle text-xs font-normal text-brand-700 dark:text-brand-400">{opt.badge}</span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-sm text-gray-600 dark:text-gray-400">{opt.body}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <HintField id="hiddenCodeHint" />

            <div className="space-y-1.5">
              <label htmlFor="description" className={fieldLabel}>
                Description <span className="font-normal text-gray-500 dark:text-gray-400">(optional)</span>
              </label>
              <textarea id="description" name="description" rows={3} maxLength={500} className={`${inputBase} resize-y`} />
            </div>

            <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Adding product">
              Add product
            </SubmitButton>
          </form>
        </section>
        )}

        <section className={card} aria-labelledby="product-list">
          <div className={cardHeader}>
            <h2 id="product-list" className={cardTitle}>
              Your products
            </h2>
            <span className="text-xs text-gray-500 dark:text-gray-400">{products.length} total</span>
          </div>
          {products.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No products yet"
              description="Add your first product to start generating batches of codes."
            />
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {products.map((product) => (
                <li key={product.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{product.name}</p>
                    <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-400">
                      {categoryLabel(product.category) ?? "Uncategorised"}
                      {product.packagingType && <> · {packagingLabel(product.packagingType)}</>} · {product._count.batches}{" "}
                      {product._count.batches === 1 ? "batch" : "batches"}
                    </p>
                    {product.description && (
                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{product.description}</p>
                    )}
                    {product.authMode === "PAIRED" && (
                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Hidden code: {product.hiddenCodeHint || "standard wording for the packaging"}
                      </p>
                    )}
                    {canManage && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
                          Edit packaging and hidden code location
                        </summary>
                        <form action={updatePackaging} className="mt-3 max-w-sm space-y-4">
                          <input type="hidden" name="productId" value={product.id} />
                          <div className="space-y-1.5">
                            <label htmlFor={`packaging-${product.id}`} className={fieldLabel}>
                              Packaging that carries the code
                            </label>
                            <PackagingSelect id={`packaging-${product.id}`} defaultValue={product.packagingType} />
                          </div>
                          {product.authMode === "PAIRED" && (
                            <HintField id={`hint-${product.id}`} defaultValue={product.hiddenCodeHint} />
                          )}
                          <SubmitButton className={buttonSecondary} pendingLabel="Saving">
                            Save
                          </SubmitButton>
                        </form>
                      </details>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Badge tone={product.authMode === "PAIRED" ? "info" : "violet"}>
                      {product.authMode === "PAIRED" ? "Two codes" : "Single code"}
                    </Badge>
                    {!product.active && <Badge>Inactive</Badge>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

async function createProduct(formData: FormData) {
  "use server"

  const { manufacturer } = await requireWorkspace("manageProducts")

  const name = String(formData.get("name") ?? "").trim()
  const category = String(formData.get("category") ?? "").trim().slice(0, 60)
  const description = String(formData.get("description") ?? "").trim()
  const authMode = formData.get("authMode") === "SINGLE" ? "SINGLE" : "PAIRED"
  const packaging = formData.get("packagingType")
  const hint = cleanHint(formData.get("hiddenCodeHint"))

  if (!name || !category || !isPackagingKey(packaging)) return

  await prisma.product.create({
    data: {
      manufacturerId: manufacturer.id,
      name: name.slice(0, 120),
      category,
      description: description ? description.slice(0, 500) : null,
      authMode,
      packagingType: packaging,
      hiddenCodeHint: authMode === "PAIRED" ? hint : null,
    },
  })

  redirect("/dashboard/products")
}

function cleanHint(v: FormDataEntryValue | null): string | null {
  const h = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, HIDDEN_CODE_HINT_MAX)
  return h || null
}

// Packaging and the hidden code location only change shopper wording, never
// how a code is verified, so they can be changed after batches exist.
async function updatePackaging(formData: FormData) {
  "use server"

  const { manufacturer } = await requireWorkspace("manageProducts")
  const productId = String(formData.get("productId") ?? "")
  const packaging = formData.get("packagingType")

  const product = await prisma.product.findFirst({
    where: { id: productId, manufacturerId: manufacturer.id },
    select: { id: true, authMode: true },
  })
  if (!product) return

  await prisma.product.update({
    where: { id: product.id },
    data: {
      packagingType: isPackagingKey(packaging) ? packaging : null,
      hiddenCodeHint: product.authMode === "PAIRED" ? cleanHint(formData.get("hiddenCodeHint")) : null,
    },
  })

  redirect("/dashboard/products")
}
