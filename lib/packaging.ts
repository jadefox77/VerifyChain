// What carries a product's codes, and the option lists the forms use.
// Kept free of server imports so client components (onboarding, scan pages)
// can use it too.

// Packaging for a single product. Stored in Product.packagingType as the key.
// Formats that need a re-checkable mode (tags on clothing, items with no
// packaging) are left out until that mode exists.
export const PRODUCT_PACKAGING = [
  { value: "bottle", label: "Bottle" },
  { value: "jar", label: "Jar" },
  { value: "can_tin", label: "Can or tin" },
  { value: "sachet_pouch", label: "Sachet or pouch" },
  { value: "box_carton", label: "Box or carton" },
  { value: "bag_wrapper", label: "Bag or wrapper" },
  { value: "tube_tub", label: "Tube or tub" },
  { value: "blister", label: "Blister pack" },
  { value: "other", label: "Other" },
] as const

export type PackagingKey = (typeof PRODUCT_PACKAGING)[number]["value"]

export function isPackagingKey(v: unknown): v is PackagingKey {
  return PRODUCT_PACKAGING.some((p) => p.value === v)
}

export function packagingLabel(v: string | null | undefined): string | null {
  if (!v) return null
  return PRODUCT_PACKAGING.find((p) => p.value === v)?.label ?? v
}

// Packaging a company uses, chosen at registration (several allowed). Stored
// in Manufacturer.packagingType as a comma-separated list of these labels.
export const COMPANY_PACKAGING = [
  "Bottle",
  "Jar",
  "Can or tin",
  "Sachet or pouch",
  "Box or carton",
  "Bag or wrapper",
  "Tube or tub",
  "Blister pack",
  "Tag or label on the item",
  "Item with no packaging",
  "Other",
]

// Longest "where is the hidden code" hint a product can have.
export const HIDDEN_CODE_HINT_MAX = 80

// Suggested product categories. Category is free text and is shown to
// shoppers, so these are only suggestions.
export const PRODUCT_CATEGORY_SUGGESTIONS = [
  "Bottled water",
  "Soft drink",
  "Juice",
  "Energy drink",
  "Beer",
  "Spirits",
  "Dairy",
  "Packaged food",
  "Cooking oil",
  "Seasoning and spices",
  "Skincare",
  "Hair care",
  "Cosmetics",
  "Fragrance",
  "Medicine",
  "Supplement",
  "Medical supplies",
  "Household cleaning",
  "Personal care",
  "Agro-processed product",
  "Other",
]

// Older products stored these values. Show them with their proper label.
const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  Water: "Bottled water",
  "Soft Drink": "Soft drink",
  "Energy Drink": "Energy drink",
}

export function categoryLabel(v: string | null | undefined): string | null {
  if (!v) return null
  return LEGACY_CATEGORY_LABELS[v] ?? v
}
