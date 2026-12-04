import { describe, expect, it } from "vitest"
import { engineCopy, screenCopy, shopperTerms } from "@/lib/verify-copy"
import { PRODUCT_PACKAGING, categoryLabel, isPackagingKey, packagingLabel } from "@/lib/packaging"

const ALL_STRINGS = (): string[] => {
  const t = shopperTerms({ packagingType: "box_carton", hiddenCodeHint: "inside the box flap" })
  const out: string[] = []
  for (const v of [...Object.values(engineCopy), ...Object.values(screenCopy)]) {
    if (typeof v === "string") out.push(v)
    else if (Array.isArray(v)) out.push(...v)
    else {
      const r = (v as (...a: unknown[]) => unknown)("Test Product", t)
      if (typeof r === "string") out.push(r)
      else if (Array.isArray(r)) out.push(...(r as string[]))
    }
  }
  return out
}

describe("shopperTerms", () => {
  it("uses the brand's hint for where the hidden code is", () => {
    const t = shopperTerms({ packagingType: "box_carton", hiddenCodeHint: "Under the foil seal." })
    expect(t.where).toBe("under the foil seal")
    expect(t.unit).toBe("box")
    expect(t.topCodeLabel).toBeNull()
  })

  it("falls back to a standard phrase for the packaging", () => {
    expect(shopperTerms({ packagingType: "bottle", hiddenCodeHint: null }).where).toBe("inside the cap")
    expect(shopperTerms({ packagingType: "jar", hiddenCodeHint: "  " }).where).toBe("inside the lid")
  })

  it("is neutral when the packaging is unknown", () => {
    const t = shopperTerms(null)
    expect(t.unit).toBe("pack")
    expect(t.where).toBe("inside the pack")
    expect(t.outerCode).toBe("the QR code on the outside of the pack")
  })

  it("only shows a top code for closures that can carry one", () => {
    expect(shopperTerms({ packagingType: "bottle", hiddenCodeHint: null }).topCodeLabel).toMatch(/cap/)
    expect(shopperTerms({ packagingType: "jar", hiddenCodeHint: null }).topCodeLabel).toMatch(/lid/)
    expect(shopperTerms({ packagingType: "sachet_pouch", hiddenCodeHint: null }).topCodeLabel).toBeNull()
  })
})

describe("shopper copy", () => {
  it("words step 2 from the packaging and hint", () => {
    const t = shopperTerms({ packagingType: "box_carton", hiddenCodeHint: "inside the box flap" })
    expect(engineCopy.promptHidden("Body Cream", t)).toBe(
      "Product found: Body Cream. Open it and scan the hidden code inside the box flap to finish the check."
    )
    expect(screenCopy.scanHiddenSteps(t)[0]).toBe("Open the box.")
  })

  it("never tells a non-drink shopper about drinking, bottles or caps", () => {
    for (const s of ALL_STRINGS()) {
      expect(s).not.toMatch(/drink|consume|bottle|\bcaps?\b/i)
    }
  })

  it("has no em dashes", () => {
    for (const s of ALL_STRINGS()) expect(s).not.toContain("—")
  })
})

describe("packaging options", () => {
  it("recognises only listed keys", () => {
    expect(isPackagingKey("bottle")).toBe(true)
    expect(isPackagingKey("tag")).toBe(false)
    expect(PRODUCT_PACKAGING.some((p) => p.value === "other")).toBe(true)
  })

  it("labels packaging and old category values", () => {
    expect(packagingLabel("box_carton")).toBe("Box or carton")
    expect(categoryLabel("Soft Drink")).toBe("Soft drink")
    expect(categoryLabel("Skincare")).toBe("Skincare")
    expect(categoryLabel(null)).toBeNull()
  })
})
