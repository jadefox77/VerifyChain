import type { Metadata } from "next"
import Link from "next/link"
import { setNewPassword } from "@/lib/actions/account"
import { PASSWORD_MIN, peekEmailToken } from "@/lib/email-tokens"
import { AuthCard, AuthShell, Notice } from "@/components/ui/auth-shell"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, fieldHint, fieldLabel, inputBase } from "@/lib/ui"

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } }

const ERRORS: Record<string, string> = {
  short: `Your password needs at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two passwords do not match.",
}

export default async function NewPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  const { token = "", error } = await searchParams
  const email = error === "expired" ? null : await peekEmailToken("reset", token)

  return (
    <AuthShell>
      <AuthCard>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Choose a new password</h1>
        {email ? (
          <>
            <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
              For <span className="font-medium text-gray-900 dark:text-white">{email}</span>.
            </p>
            {error && ERRORS[error] && (
              <div className="mt-5">
                <Notice tone="error">{ERRORS[error]}</Notice>
              </div>
            )}
            <form action={setNewPassword} className="mt-6 space-y-4">
              <input type="hidden" name="token" value={token} />
              <div className="space-y-1.5">
                <label htmlFor="password" className={fieldLabel}>
                  New password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN}
                  aria-describedby="password-hint"
                  className={inputBase}
                />
                <p id="password-hint" className={fieldHint}>
                  At least {PASSWORD_MIN} characters.
                </p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmPassword" className={fieldLabel}>
                  Confirm new password
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN}
                  className={inputBase}
                />
              </div>
              <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Saving">
                Save new password
              </SubmitButton>
            </form>
          </>
        ) : (
          <div className="mt-4 space-y-4">
            <Notice tone="error">This link has expired or has already been used.</Notice>
            <Link href="/auth/forgot-password" className="inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
              Ask for a new link
            </Link>
          </div>
        )}
      </AuthCard>
    </AuthShell>
  )
}
