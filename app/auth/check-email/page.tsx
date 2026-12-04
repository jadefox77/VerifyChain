import type { Metadata } from "next"
import Link from "next/link"
import { MailCheck } from "lucide-react"
import { AuthCard, AuthShell } from "@/components/ui/auth-shell"

export const metadata: Metadata = { title: "Check your email" }

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const { for: purpose } = await searchParams
  const signup = purpose === "signup"
  return (
    <AuthShell>
      <AuthCard>
        <MailCheck className="h-10 w-10 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Check your email</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          {signup
            ? "If this address can be used for a new account, we have sent a link to confirm it. Open the link to finish signing up. It works for 24 hours."
            : "If there is an account for this address, we have sent a link to it. Password links work for 1 hour, and confirmation links for 24 hours."}
        </p>
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
          Nothing after a few minutes? Check your spam folder, or{" "}
          <Link href="/auth/forgot-password" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-400">
            ask for a new link
          </Link>
          .{signup ? " If you already have an account, sign in or reset your password instead." : ""}
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
          Back to sign in
        </Link>
      </AuthCard>
    </AuthShell>
  )
}
