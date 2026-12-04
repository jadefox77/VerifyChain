import type { Metadata } from "next"
import Link from "next/link"
import { CheckCircle2 } from "lucide-react"
import { submitContact } from "@/lib/actions/account"
import { AuthCard, AuthShell, Notice } from "@/components/ui/auth-shell"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, fieldHint, fieldLabel, inputBase } from "@/lib/ui"
import { INDUSTRY_TYPES } from "@/lib/nigeria"

export const metadata: Metadata = {
  title: "Talk to us",
  description: "Ask the VerifyChain team about protecting your products, pricing for larger volumes, or a walkthrough.",
}

const ERRORS: Record<string, string> = {
  missing: "Fill in your name, email and message.",
  email: "Enter a valid email address.",
  rate_limited: "Too many messages in a short time. Wait 15 minutes, then try again.",
}

const optional = <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">(optional)</span>

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams

  return (
    <AuthShell
      width="md"
      footer={
        <>
          Prefer email? Write to{" "}
          <a href="mailto:support@verifychain.africa" className="font-medium text-gray-700 underline underline-offset-2 dark:text-gray-300">
            support@verifychain.africa
          </a>
        </>
      }
    >
      <AuthCard>
        {sent ? (
          <>
            <CheckCircle2 className="h-10 w-10 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Message received</h1>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              Thank you. A member of the VerifyChain team will reply to the email address you gave.
            </p>
            <Link href="/" className="mt-6 inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
              Back to the home page
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Talk to us</h1>
            <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
              Tell us about your products and packaging, and we will reply by email. Ready to start on your own?{" "}
              <Link href="/register" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-400">
                Register your company
              </Link>
              .
            </p>
            {error && (
              <div className="mt-5">
                <Notice tone="error">{ERRORS[error] ?? "We could not send your message. Please try again."}</Notice>
              </div>
            )}
            <form action={submitContact} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="name" className={fieldLabel}>
                    Your name
                  </label>
                  <input id="name" name="name" type="text" autoComplete="name" required maxLength={120} className={inputBase} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="email" className={fieldLabel}>
                    Work email
                  </label>
                  <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={inputBase} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="company" className={fieldLabel}>
                    Company{optional}
                  </label>
                  <input id="company" name="company" type="text" autoComplete="organization" maxLength={160} className={inputBase} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="phone" className={fieldLabel}>
                    Phone{optional}
                  </label>
                  <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} className={inputBase} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="industry" className={fieldLabel}>
                    Industry{optional}
                  </label>
                  <select id="industry" name="industry" defaultValue="" className={inputBase}>
                    <option value="">Choose an industry</option>
                    {INDUSTRY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="unitsPerMonth" className={fieldLabel}>
                    Units per month{optional}
                  </label>
                  <input id="unitsPerMonth" name="unitsPerMonth" type="text" inputMode="numeric" maxLength={40} placeholder="e.g. 20,000" className={inputBase} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="message" className={fieldLabel}>
                  How can we help?
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows={5}
                  required
                  maxLength={3000}
                  aria-describedby="message-hint"
                  className={`${inputBase} resize-y`}
                />
                <p id="message-hint" className={fieldHint}>
                  For example: what you make, how it is packed, and what you are worried about.
                </p>
              </div>
              {/* Left empty by people. Bots that fill every field are ignored. */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
              </div>
              <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Sending">
                Send message
              </SubmitButton>
            </form>
          </>
        )}
      </AuthCard>
    </AuthShell>
  )
}
