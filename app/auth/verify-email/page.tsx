import type { Metadata } from "next"
import Link from "next/link"
import { confirmEmail } from "@/lib/actions/account"
import { peekEmailToken } from "@/lib/email-tokens"
import { AuthCard, AuthShell, Notice } from "@/components/ui/auth-shell"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary } from "@/lib/ui"

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false, follow: false } }

// The link only opens this page. Confirming takes a tap, so email security
// scanners that open links in advance do not use it up.
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  const { token = "", error } = await searchParams
  const email = error ? null : await peekEmailToken("verify", token)

  return (
    <AuthShell>
      <AuthCard>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Confirm your email</h1>
        {email ? (
          <>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              Confirm <span className="font-medium text-gray-900 dark:text-white">{email}</span> to finish creating your
              account.
            </p>
            <form action={confirmEmail} className="mt-6">
              <input type="hidden" name="token" value={token} />
              <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Confirming">
                Confirm my email
              </SubmitButton>
            </form>
          </>
        ) : (
          <div className="mt-4 space-y-4">
            <Notice tone="error">This link has expired or has already been used.</Notice>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              If you already confirmed your email, you can{" "}
              <Link href="/login" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-400">
                sign in
              </Link>
              . Otherwise,{" "}
              <Link href="/auth/forgot-password" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-400">
                ask for a new link
              </Link>
              .
            </p>
          </div>
        )}
      </AuthCard>
    </AuthShell>
  )
}
