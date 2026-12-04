'use client'

import { useState, useTransition } from 'react'
import { ScanLine } from 'lucide-react'
import { VerifyButton } from '@/components/verify/verify-button'
import { getLocation } from '@/components/verify/get-location'
import { ResultCard, WhatToDo } from '@/components/verify/result-card'
import { BatchNotes, batchView } from '@/components/verify/batch-notes'
import { ProductCard } from '@/components/verify/brand-shell'
import type { ProductView } from '@/lib/brand'
import { verifyCapAction, type CapActionResult } from '@/lib/verify-actions'
import {
  screenCopy as copy,
  shopperTerms,
  type ShopperPackaging,
} from '@/lib/verify-copy'

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  timeZone: 'Africa/Lagos',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
}

const fmt = (d: Date | string) =>
  new Date(d).toLocaleString('en-NG', DATE_FORMAT)

export function CapVerify({
  hiddenSerialId,
  sig,
  bottle,
  product,
  packaging,
}: {
  hiddenSerialId: string
  sig?: string
  bottle?: string
  /** Set only when the brand has a published brand page */
  product?: ProductView | null
  /** The product's packaging, for wording. Null for an unknown code. */
  packaging?: ShopperPackaging | null
}) {
  const terms = shopperTerms(packaging)
  const [result, setResult] = useState<CapActionResult | null>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = () => {
    setError(null)
    startTransition(async () => {
      try {
        const coords = await getLocation()
        setResult(await verifyCapAction(hiddenSerialId, sig, bottle, coords))
      } catch {
        setError(copy.connectionError)
      }
    })
  }

  if (!result) {
    return (
      <div className="space-y-6">
        <div className="text-center">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {copy.finalStep}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            {copy.confirmTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
            {copy.confirmIntro(terms)}
          </p>
        </div>
        <VerifyButton onClick={run} pending={pending} label={copy.confirmButton} />
        {error && (
          <p
            role="alert"
            className="text-center text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}
      </div>
    )
  }

  switch (result.status) {
    case 'GENUINE': {
      const b = batchView(result.batch)
      return (
        <>
          <ResultCard
            tone={b.expired ? 'warn' : 'good'}
            title={b.expired ? copy.genuineButExpired : copy.genuine}
            message={result.message}
            details={[
              { label: 'Product', value: result.productName },
              { label: 'Checked', value: fmt(result.openedAt) },
              {
                label: copy.codesLabel,
                value: result.pairingChecked
                  ? copy.codesMatched
                  : copy.codesHiddenOnly,
              },
              ...b.rows,
            ]}
            note={
              [
                result.pairingChecked
                  ? null
                  : copy.hiddenOnlyNote(terms),
                result.outsideRegion ? copy.outsideRegionNote : null,
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
          />
          <BatchNotes batch={result.batch} />
          {product && <ProductCard product={product} />}
        </>
      )
    }

    case 'ALREADY_CHECKED': {
      const b = batchView(result.batch)
      return (
        <>
          <ResultCard
            tone={b.expired ? 'warn' : 'good'}
            title={copy.youAlreadyChecked}
            message={result.message}
            details={[
              { label: 'Product', value: result.productName },
              { label: copy.firstOpened, value: fmt(result.firstOpened) },
              ...b.rows,
            ]}
          />
          <BatchNotes batch={result.batch} />
          {product && <ProductCard product={product} />}
        </>
      )
    }

    case 'WARNING':
      return (
        <>
          <ResultCard
            tone="warn"
            title={copy.hiddenCheckedBefore}
            message={result.message}
            details={[
              { label: copy.firstOpened, value: fmt(result.firstOpened) },
              ...(result.firstLocation
                ? [{ label: copy.firstLocation, value: result.firstLocation }]
                : []),
            ]}
          />
          <WhatToDo />
        </>
      )

    case 'MISMATCH':
      if (result.retry) {
        return (
          <ResultCard
            tone="warn"
            title={copy.scanTheOneYouOpened(terms)}
            message={result.message}
          >
            <ScanLine
              className="mx-auto mt-4 h-6 w-6 text-gray-400"
              aria-hidden="true"
            />
          </ResultCard>
        )
      }
      return (
        <>
          <ResultCard
            tone="bad"
            title={copy.codesDoNotMatch}
            message={result.message}
          />
          <WhatToDo />
        </>
      )

    case 'FLAGGED':
      return (
        <>
          <ResultCard
            tone="bad"
            title={copy.flaggedForReview}
            message={result.message}
          />
          <WhatToDo />
        </>
      )

    case 'NEEDS_BOTTLE':
      return (
        <ResultCard
          tone="neutral"
          title={copy.scanOuterFirst}
          message={result.message}
        >
          <ScanLine
            className="mx-auto mt-4 h-6 w-6 text-gray-400"
            aria-hidden="true"
          />
        </ResultCard>
      )

    case 'NOT_ACTIVATED':
      return (
        <ResultCard
          tone="neutral"
          title={copy.notActivated}
          message={result.message}
        />
      )

    case 'RATE_LIMITED':
      return (
        <ResultCard
          tone="wait"
          title={copy.waitTitle}
          message={result.message}
        />
      )

    case 'NOT_FOUND':
    case 'INVALID':
      return (
        <>
          <ResultCard
            tone="bad"
            title={copy.couldNotVerifyCode}
            message={result.message}
          />
          <WhatToDo />
        </>
      )

    default:
      return null
  }
}
