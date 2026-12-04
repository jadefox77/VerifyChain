import { isLiveOrPilot } from "@/lib/pilot"
import { prisma } from "@/lib/prisma"
import { brandImageUrl, toBrandView, type BrandView, type ProductView } from "@/lib/brand"
import type { ShopperPackaging } from "@/lib/verify-copy"

// Read-only lookups for the scan pages. They never write a scan log or change
// a code's status, so link previews and prefetching cannot mark anything as
// scanned. Callers must check the QR signature first.

export type ScanBranding = {
  brand: BrandView | null
  product: ProductView | null
  // The product's packaging, for wording the scan page. Returned whether or
  // not the brand has a published brand page.
  packaging: ShopperPackaging | null
}

const NONE: ScanBranding = { brand: null, product: null, packaging: null }

const productSelect = {
  name: true,
  category: true,
  description: true,
  imageId: true,
  packagingType: true,
  hiddenCodeHint: true,
} as const

const manufacturerSelect = {
  companyName: true,
  onboardingStatus: true,
  brandProfile: {
    select: {
      enabled: true,
      displayName: true,
      tagline: true,
      logoImageId: true,
      primaryColor: true,
      secondaryColor: true,
      backgroundColor: true,
      fontStyle: true,
      websiteUrl: true,
      supportUrl: true,
      supportEmail: true,
      supportPhone: true,
      instagramUrl: true,
      facebookUrl: true,
      xUrl: true,
      tiktokUrl: true,
    },
  },
} as const

type ManufacturerRow = {
  companyName: string
  onboardingStatus: string
  brandProfile: (Parameters<typeof toBrandView>[0] & { enabled: boolean }) | null
}

type ProductRow = {
  name: string
  category: string | null
  description: string | null
  imageId: string | null
  packagingType: string | null
  hiddenCodeHint: string | null
}

function build(m: ManufacturerRow | null | undefined, p: ProductRow | null | undefined): ScanBranding {
  const packaging = p ? { packagingType: p.packagingType, hiddenCodeHint: p.hiddenCodeHint } : null
  // A suspended or not yet approved brand gets the plain VerifyChain page.
  // A brand in its pilot sees its own page, so it can test it.
  if (!m || !isLiveOrPilot(m.onboardingStatus) || !m.brandProfile?.enabled) {
    return { ...NONE, packaging }
  }
  return {
    packaging,
    brand: toBrandView(m.brandProfile, m.companyName),
    product: p
      ? { name: p.name, category: p.category, description: p.description, imageUrl: brandImageUrl(p.imageId) }
      : null,
  }
}

export async function brandingForBottle(serialId: string): Promise<ScanBranding> {
  try {
    const bottle = await prisma.bottle.findUnique({
      where: { serialId },
      select: {
        manufacturer: { select: manufacturerSelect },
        batch: { select: { product: { select: productSelect } } },
      },
    })
    return build(bottle?.manufacturer, bottle?.batch.product)
  } catch (error) {
    // Branding is decoration. If it fails, the plain page still works.
    console.error("Brand lookup failed:", error)
    return NONE
  }
}

export async function brandingForCap(hiddenSerialId: string): Promise<ScanBranding> {
  try {
    const cap = await prisma.cap.findUnique({
      where: { hiddenSerialId },
      select: {
        batchId: true,
        bottle: {
          select: {
            manufacturer: { select: manufacturerSelect },
            batch: { select: { product: { select: productSelect } } },
          },
        },
      },
    })
    if (cap?.bottle) return build(cap.bottle.manufacturer, cap.bottle.batch.product)
    if (cap?.batchId) {
      // An unpaired cap still knows which batch it came from
      const batch = await prisma.batch.findUnique({
        where: { id: cap.batchId },
        select: { manufacturer: { select: manufacturerSelect }, product: { select: productSelect } },
      })
      return build(batch?.manufacturer, batch?.product)
    }
    return NONE
  } catch (error) {
    console.error("Brand lookup failed:", error)
    return NONE
  }
}
