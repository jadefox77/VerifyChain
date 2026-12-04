import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { auth, signIn } from "@/lib/auth"
import { emailConfigured } from "@/lib/email"
import { registerWithEmail } from "@/lib/actions/account"
import { AuthCard, AuthShell, Notice } from "@/components/ui/auth-shell"
import { GoogleIcon } from "@/components/ui/google-icon"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, buttonSecondary, fieldHint, fieldLabel, inputBase } from "@/lib/ui"
import { PASSWORD_MIN } from "@/lib/email-tokens"

export const metadata: Metadata = { title: "Create an account" }

const ERRORS: Record<string, string> = {
  name: "Enter your name.",
  email: "Enter a valid email address.",
  short: `Your password needs at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two passwords do not match.",
  rate_limited: "Too many attempts in a short time. Wait 15 minutes, then try again.",
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth()
  if (session?.user) redirect("/")
  const { error } = await searchParams
  const emailOn = emailConfigured()

  return (
    <AuthShell
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-gray-700 underline underline-offset-2 dark:text-gray-300">
            Sign in
          </Link>
        </>
      }
    >
      <AuthCard>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Create your account</h1>
        <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
          Then register your company. We review every application before codes can be issued.
        </p>

        {error && (
          <div className="mt-5">
            <Notice tone="error">{ERRORS[error] ?? "We could not create your account. Please try again."}</Notice>
          </div>
        )}

        <form
          className="mt-6"
          action={async () => {
            "use server"
            await signIn("google", { redirectTo: "/onboarding" })
          }}
        >
          <SubmitButton className={`${buttonSecondary} w-full`} pendingLabel="Opening Google">
            <GoogleIcon />
            Continue with Google
          </SubmitButton>
        </form>

        <div className="my-6 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
          <span className="text-xs text-gray-500 dark:text-gray-400">or use your work email</span>
          <span className="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
        </div>

        {emailOn ? (
          <form action={registerWithEmail} className="space-y-4">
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
              <label htmlFor="password" className={fieldLabel}>
                Password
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
                Confirm password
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
            <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Creating account">
              Create account
            </SubmitButton>
            <p className={fieldHint}>We will email you a link to confirm your address before you can sign in.</p>
          </form>
        ) : (
          <Notice tone="info">
            Sign-up with email is not available yet. Continue with Google, or{" "}
            <Link href="/contact" className="font-medium underline underline-offset-2">
              contact us
            </Link>{" "}
            and we will set up an account for your company.
          </Notice>
        )}

        <p className="mt-6 border-t border-gray-200 pt-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-400">
          Buying for a larger business, or want a walkthrough first?{" "}
          <Link href="/contact" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-400">
            Talk to us
          </Link>
          .
        </p>
      </AuthCard>
    </AuthShell>
  )
}
