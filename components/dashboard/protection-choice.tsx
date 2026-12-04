"use client"

import { useState } from "react"
import { HIDDEN_CODE_HINT_MAX } from "@/lib/packaging"
import { fieldHint, fieldLabel, inputBase } from "@/lib/ui"

// Guided choice of how shoppers verify a product (audit U-05). Nothing is
// chosen by default: the owner answers one question about their packaging,
// and only a "yes" asks where the hidden code will be.

const OPTIONS = [
  {
    value: "PAIRED",
    answer: "Yes, there is a place inside",
    result: "Two-code protection",
    body: "A visible code on the outside and a hidden code your customer only reaches after opening: inside a cap, lid, box flap or seal. Catches copied labels and reused packaging.",
  },
  {
    value: "SINGLE",
    answer: "No, only the outside can carry a code",
    result: "Single-code protection",
    body: "One code per unit, for sachets, cans, pouches, bags and wrappers. Print it under a scratch-off panel or across the seal for extra protection. A visible code can be copied, so whoever checks a copy first is told it is genuine. Every later check is caught, and a code checked from several phones is reported to you.",
  },
] as const

export function ProtectionChoice({ idPrefix = "new" }: { idPrefix?: string }) {
  const [mode, setMode] = useState<"" | "PAIRED" | "SINGLE">("")
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className={fieldLabel}>
          Can you print a second code that your customer only reaches after opening the product?
        </legend>
        <p className={`${fieldHint} pb-1`}>
          For example inside the cap or lid, inside the box flap, or under a foil seal. This decides how shoppers check it,
          and cannot be changed once the product has a batch.
        </p>
        {OPTIONS.map((opt) => (
          <label
            key={opt.value}
            className="flex cursor-pointer gap-3 rounded-lg border border-gray-300 p-3.5 transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50/60 dark:border-gray-700 dark:has-[:checked]:border-brand-400 dark:has-[:checked]:bg-brand-500/10"
          >
            <input
              type="radio"
              name="authMode"
              value={opt.value}
              required
              checked={mode === opt.value}
              onChange={() => setMode(opt.value)}
              className="mt-0.5 h-4 w-4 accent-brand-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-900 dark:text-white">{opt.answer}</span>
              <span className="mt-0.5 block text-xs font-medium text-brand-700 dark:text-brand-400">{opt.result}</span>
              <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">{opt.body}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {mode === "PAIRED" && (
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-hint`} className={fieldLabel}>
            Where will the hidden code be?
          </label>
          <input
            id={`${idPrefix}-hint`}
            name="hiddenCodeHint"
            type="text"
            maxLength={HIDDEN_CODE_HINT_MAX}
            placeholder="e.g. under the foil seal"
            aria-describedby={`${idPrefix}-hint-help`}
            className={inputBase}
          />
          <p id={`${idPrefix}-hint-help`} className={fieldHint}>
            Finishes the sentence shoppers see: &quot;You will find it ...&quot;. Leave blank to use a standard phrase for the
            packaging, such as &quot;inside the cap&quot;.
          </p>
        </div>
      )}
    </div>
  )
}
