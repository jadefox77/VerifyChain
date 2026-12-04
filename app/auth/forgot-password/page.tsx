import type { Metadata } from "next"
import Link from "next/link"
import { requestEmailLink } from "@/lib/actions/account"
import { emailConfigured } from "@/lib/email"
import { AuthCard, AuthShell, Notice } from "@/components/ui/auth-shell"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, fieldLabel, inputBase } from "@/lib/ui"

export const metadata: Metadata = { title: "Reset your password" }

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  rate_limited: "Too many requests in a short time. Wait 15 minutes, then try again.",
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <AuthShell
      footer={
        <Link href="/login" className="font-medium text-gray-700 underline underline-offset-2 dark:text-gray-300">
          Back to sign in
        </Link>
      }
    >
      <AuthCard>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Get a sign-in link</h1>
        <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
          For a forgotten password, or a new link to confirm your email. Accounts that use Google sign in with Google.
        </p>
        {error && (
          <div className="mt-5">
            <Notice tone="error">{ERRORS[error] ?? "Please try again."}</Notice>
          </div>
        )}
        {emailConfigured() ? (
          <form action={requestEmailLink} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className={fieldLabel}>
                Email address
              </label>
              <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={inputBase} />
            </div>
            <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Sending">
              Send me a link
            </SubmitButton>
          </form>
        ) : (
          <div className="mt-5">
            <Notice tone="info">
              Email links are not available yet. Write to support@verifychain.africa from your account&apos;s email
              address and we will reset your password.
            </Notice>
          </div>
        )}
      </AuthCard>
    </AuthShell>
  )
}
