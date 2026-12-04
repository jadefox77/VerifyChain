"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { INDUSTRIES_AWAITING_RECHECK_MODE, INDUSTRY_TYPES } from "@/lib/nigeria"
import { COMPANY_PACKAGING } from "@/lib/packaging"
import { buttonGhost, buttonPrimary, fieldHint, fieldLabel, inputBase } from "@/lib/ui"

// The short application (audit O-09): what we need to review a company.
// Everything else (tax ID, factories, technical and compliance contacts,
// suppliers, line type, ERP, distribution states) is collected after sign-up
// on the dashboard's Company profile page, or during the review call.
type FormData = {
  // Company
  companyName: string
  rcNumber: string
  industryType: string
  packagingType: string
  // Contact and volume
  primaryContact: string
  phone: string
  estimatedBottlesPerMonth: string
  // Approvals (all optional: not every product needs NAFDAC approval)
  nafdacNumbers: string
  otherApprovals: string
}

const INITIAL: FormData = {
  companyName: "",
  rcNumber: "",
  industryType: "",
  packagingType: "",
  primaryContact: "",
  phone: "",
  estimatedBottlesPerMonth: "",
  nafdacNumbers: "",
  otherApprovals: "",
}

const STEPS = ["Company", "Contact", "Approvals", "Review"]

// Stored as a comma-separated list in Manufacturer.packagingType
const splitList = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean)

function Field({
  id,
  label,
  required,
  hint,
  children,
}: {
  id: string
  label: string
  required?: boolean
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={fieldLabel}>
        {label}
        {required ? (
          <span className="ml-0.5 text-red-600 dark:text-red-400" aria-hidden="true">*</span>
        ) : (
          <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">(optional)</span>
        )}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className={fieldHint}>
          {hint}
        </p>
      )}
    </div>
  )
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-white">{title}</h2>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{description}</p>
    </div>
  )
}

export function OnboardingForm({
  userEmail,
  userName,
  emailOn = false,
}: {
  userEmail: string
  userName: string
  // Whether status emails are set up (RESEND_API_KEY and EMAIL_FROM)
  emailOn?: boolean
}) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<FormData>({ ...INITIAL, primaryContact: userName })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function update(field: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function canAdvance(): boolean {
    if (step === 0) return form.companyName.trim() !== "" && form.industryType !== ""
    if (step === 1)
      return form.primaryContact.trim() !== "" && form.phone.trim() !== "" && form.estimatedBottlesPerMonth.trim() !== ""
    // Product approvals are optional: fashion, electronics, industrial and many
    // other products have no NAFDAC number.
    return true
  }

  async function handleSubmit() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? "We could not submit your application. Please try again.")
        setLoading(false)
        return
      }

      router.push("/onboarding/submitted")
    } catch {
      setError("We could not reach the server. Check your internet connection and try again.")
      setLoading(false)
    }
  }

  const review = [
    {
      title: "Company",
      step: 0,
      fields: [
        { label: "Company name", value: form.companyName },
        { label: "RC number", value: form.rcNumber },
        { label: "Industry", value: form.industryType },
        { label: "Packaging", value: form.packagingType },
      ],
    },
    {
      title: "Contact",
      step: 1,
      fields: [
        { label: "Contact name", value: form.primaryContact },
        { label: "Phone", value: form.phone },
        {
          label: "Units per month",
          value: form.estimatedBottlesPerMonth ? Number(form.estimatedBottlesPerMonth).toLocaleString() : "",
        },
      ],
    },
    {
      title: "Approvals",
      step: 2,
      fields: [
        { label: "NAFDAC numbers", value: form.nafdacNumbers },
        { label: "Other approvals", value: form.otherApprovals },
      ],
    },
  ]

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
      {/* Progress */}
      <nav aria-label="Application progress" className="border-b border-gray-200 px-4 py-4 sm:px-6 dark:border-gray-800">
        <ol className="flex items-center gap-2">
          {STEPS.map((label, i) => {
            const done = i < step
            const current = i === step
            return (
              <li key={label} className="flex flex-1 items-center gap-2" aria-current={current ? "step" : undefined}>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    done
                      ? "bg-brand-600 text-white dark:bg-brand-500 dark:text-gray-950"
                      : current
                        ? "border-2 border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                        : "border border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
                </span>
                <span
                  className={`hidden text-sm sm:inline ${
                    current ? "font-medium text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {label}
                </span>
                {i < STEPS.length - 1 && <span className="h-px flex-1 bg-gray-200 dark:bg-gray-800" aria-hidden="true" />}
              </li>
            )
          })}
        </ol>
        <p className="mt-3 text-sm text-gray-600 sm:hidden dark:text-gray-400">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
      </nav>

      <div className="p-4 sm:p-6">
        {step === 0 && (
          <div className="space-y-5">
            <SectionTitle title="Your company" description="Tell us who you are and what you make." />
            <Field id="companyName" label="Registered company name" required>
              <input
                id="companyName"
                className={inputBase}
                autoComplete="organization"
                placeholder="e.g. Your Company Ltd"
                value={form.companyName}
                onChange={(e) => update("companyName", e.target.value)}
              />
            </Field>
            <Field id="rcNumber" label="RC number" hint="Your CAC registration number. We check it during review.">
              <input
                id="rcNumber"
                className={inputBase}
                placeholder="e.g. RC1234567"
                aria-describedby="rcNumber-hint"
                value={form.rcNumber}
                onChange={(e) => update("rcNumber", e.target.value)}
              />
            </Field>
            <Field id="industryType" label="Industry" required>
              <select
                id="industryType"
                className={inputBase}
                value={form.industryType}
                onChange={(e) => update("industryType", e.target.value)}
              >
                <option value="">Choose an industry</option>
                {INDUSTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {INDUSTRIES_AWAITING_RECHECK_MODE.includes(form.industryType) && (
                <p className={`${fieldHint} mt-1.5`}>
                  You can apply now. These products are often checked more than once, in the shop and again at home, and
                  the verification mode for that is still being built. We will review your application and tell you
                  when we can take you live.
                </p>
              )}
            </Field>
            <fieldset>
              <legend className={fieldLabel}>
                Packaging you use
                <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">(optional)</span>
              </legend>
              <p className={`${fieldHint} mt-1`}>Choose all that apply. It helps us recommend how to protect each product.</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMPANY_PACKAGING.map((t) => {
                  const chosen = splitList(form.packagingType)
                  const on = chosen.includes(t)
                  return (
                    <label key={t} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-brand-600"
                        checked={on}
                        onChange={() =>
                          update("packagingType", (on ? chosen.filter((x) => x !== t) : [...chosen, t]).join(", "))
                        }
                      />
                      {t}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <SectionTitle title="Contact and volume" description="Who we should speak to, and roughly how much you make." />
            <p className="rounded-lg bg-gray-50 px-3.5 py-2.5 text-sm text-gray-600 dark:bg-gray-800/60 dark:text-gray-300">
              Signed in as <span className="font-medium text-gray-900 dark:text-white">{userEmail}</span>. This account
              will be your company&apos;s sign-in for VerifyChain{emailOn ? ", and we will email you here as your application moves" : ""}.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="primaryContact" label="Your name" required>
                <input
                  id="primaryContact"
                  className={inputBase}
                  autoComplete="name"
                  value={form.primaryContact}
                  onChange={(e) => update("primaryContact", e.target.value)}
                />
              </Field>
              <Field id="phone" label="Phone number" required>
                <input
                  id="phone"
                  className={inputBase}
                  type="tel"
                  autoComplete="tel"
                  placeholder="+234 800 000 0000"
                  value={form.phone}
                  onChange={(e) => update("phone", e.target.value)}
                />
              </Field>
            </div>
            <Field
              id="estimatedBottlesPerMonth"
              label="Units produced per month"
              required
              hint="An estimate is fine. We use it to recommend a plan."
            >
              <input
                id="estimatedBottlesPerMonth"
                className={inputBase}
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="e.g. 10000"
                aria-describedby="estimatedBottlesPerMonth-hint"
                value={form.estimatedBottlesPerMonth}
                onChange={(e) => update("estimatedBottlesPerMonth", e.target.value)}
              />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <SectionTitle
              title="Product approvals, if any"
              description="Only fill these in if your products need them by law. You can skip this step."
            />
            <Field
              id="nafdacNumbers"
              label="NAFDAC registration numbers"
              hint="For food, drinks, drugs, cosmetics and other regulated products. Separate numbers with commas."
            >
              <textarea
                id="nafdacNumbers"
                className={`${inputBase} resize-y`}
                rows={2}
                maxLength={500}
                placeholder="e.g. A1-1234, A1-5678"
                aria-describedby="nafdacNumbers-hint"
                value={form.nafdacNumbers}
                onChange={(e) => update("nafdacNumbers", e.target.value)}
              />
            </Field>
            <Field
              id="otherApprovals"
              label="Other approvals"
              hint="For example SON MANCAP, NCC type approval or an export licence. Name the regulator and the number."
            >
              <textarea
                id="otherApprovals"
                className={`${inputBase} resize-y`}
                rows={2}
                maxLength={500}
                placeholder="e.g. SON MANCAP 12345"
                aria-describedby="otherApprovals-hint"
                value={form.otherApprovals}
                onChange={(e) => update("otherApprovals", e.target.value)}
              />
            </Field>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <SectionTitle title="Review your application" description="Check your details. You can go back to change anything." />
            <div className="space-y-4">
              {review.map((section) => (
                <div key={section.title} className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
                  <div className="flex items-center justify-between bg-gray-50 px-4 py-2.5 dark:bg-gray-800/60">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{section.title}</h3>
                    <button
                      type="button"
                      onClick={() => setStep(section.step)}
                      className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-400"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="divide-y divide-gray-100 dark:divide-gray-800">
                    {section.fields.filter((f) => f.value).length === 0 ? (
                      <p className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">None given</p>
                    ) : (
                      section.fields
                        .filter((f) => f.value)
                        .map((f) => (
                          <div key={f.label} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-4">
                            <dt className="text-gray-500 dark:text-gray-400">{f.label}</dt>
                            <dd className="break-words text-gray-900 dark:text-gray-100">{f.value}</dd>
                          </div>
                        ))
                    )}
                  </dl>
                </div>
              ))}
            </div>
            <p className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              Once you submit, our team reviews your application and may call you to talk through your products and
              packaging.{emailOn ? " We email you at each stage." : ""} After approval you can add the rest of your company details, such
              as factory locations and technical contacts, from your dashboard.
            </p>
            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-4 py-4 sm:px-6 dark:border-gray-800 dark:bg-gray-900/60">
        <button
          type="button"
          onClick={() => setStep((s) => s - 1)}
          disabled={step === 0}
          className={`${buttonGhost} px-3 disabled:invisible`}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s + 1)}
            disabled={!canAdvance()}
            className={buttonPrimary}
          >
            Continue
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" onClick={handleSubmit} disabled={loading} className={buttonPrimary} aria-busy={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {loading ? "Submitting" : "Submit application"}
          </button>
        )}
      </div>
      {step < STEPS.length - 1 && !canAdvance() && (
        <p className="border-t border-gray-200 px-4 py-2.5 text-xs text-gray-500 sm:px-6 dark:border-gray-800 dark:text-gray-400">
          Fill in the fields marked * to continue.
        </p>
      )}
    </div>
  )
}
