"use server"

import bcrypt from "bcryptjs"
import { redirect } from "next/navigation"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { emailConfigured, sendEmailLater, teamInbox } from "@/lib/email"
import { contactAckContent, passwordResetContent, teamContactContent, verifyEmailContent } from "@/lib/email-templates"
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  TOKEN_TTL_MS,
  consumeEmailToken,
  createEmailToken,
  findUserByEmail,
  normaliseEmail,
} from "@/lib/email-tokens"
import { getBaseUrl } from "@/lib/serial"
import { getRequestMeta } from "@/lib/request-meta"
import { allowRequest, emailFormAddressRatelimit, emailFormIpRatelimit } from "@/lib/ratelimit"
import { INDUSTRY_TYPES } from "@/lib/nigeria"

// Email sign-up (audit U-02), the links it sends, and the public contact form.
// Every answer is the same whether or not an account exists for an address,
// so these forms cannot be used to find out who has an account.

const url = (path: string) => `${getBaseUrl().replace(/\/$/, "")}${path}`
const emailSchema = z.string().trim().max(254).email()

async function limited(email?: string): Promise<boolean> {
  const { ip } = await getRequestMeta()
  const checks = [ip === "anonymous" ? Promise.resolve(true) : allowRequest(emailFormIpRatelimit, ip)]
  if (email) checks.push(allowRequest(emailFormAddressRatelimit, email))
  return (await Promise.all(checks)).includes(false)
}

async function sendVerification(email: string, name: string | null) {
  const token = await createEmailToken("verify", email)
  sendEmailLater({
    to: email,
    ...verifyEmailContent({
      name,
      link: url(`/auth/verify-email?token=${encodeURIComponent(token)}`),
      hours: TOKEN_TTL_MS.verify / 3_600_000,
    }),
  })
}

// ── Sign up ──────────────────────────────────────────────────────────────────

export async function registerWithEmail(formData: FormData) {
  // Without email there is no way to confirm the address, so the form is not
  // offered (see app/register/page.tsx) and a direct post is refused.
  if (!emailConfigured()) redirect("/register")

  const name = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 120)
  const parsedEmail = emailSchema.safeParse(formData.get("email"))
  const password = String(formData.get("password") ?? "")
  const confirm = String(formData.get("confirmPassword") ?? "")

  if (!name) redirect("/register?error=name")
  if (!parsedEmail.success) redirect("/register?error=email")
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) redirect("/register?error=short")
  if (password !== confirm) redirect("/register?error=mismatch")

  const email = normaliseEmail(parsedEmail.data)
  if (await limited(email)) redirect("/register?error=rate_limited")

  const existing = await findUserByEmail(email)
  const hashed = await bcrypt.hash(password, 12)

  if (!existing) {
    await prisma.user.create({
      data: { email, name, password: hashed, role: "MANUFACTURER_ADMIN", emailSignupAt: new Date() },
    })
    await sendVerification(email, name)
  } else if (
    existing.emailSignupAt &&
    !existing.emailVerified &&
    !existing.manufacturer &&
    !existing.teamManufacturerId &&
    existing._count.accounts === 0
  ) {
    // Someone signed up with this address before but never confirmed it.
    // Whoever confirms the new link owns the account, with this password.
    await prisma.user.update({ where: { id: existing.id }, data: { name, password: hashed } })
    await sendVerification(email, name)
  }
  // An existing, confirmed account: nothing is changed or sent. The page
  // below says the same thing either way, and the owner can use
  // "Forgot your password?" if they need to.

  redirect("/auth/check-email?for=signup")
}

// ── Confirm email ────────────────────────────────────────────────────────────

export async function confirmEmail(formData: FormData) {
  const token = String(formData.get("token") ?? "")
  const email = await consumeEmailToken("verify", token)
  if (!email) redirect("/auth/verify-email?error=expired")

  const user = await findUserByEmail(email)
  if (!user) redirect("/auth/verify-email?error=expired")
  if (!user.emailVerified) {
    await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } })
  }
  redirect("/login?notice=verified")
}

// ── Forgot password, or a new confirmation link ──────────────────────────────

export async function requestEmailLink(formData: FormData) {
  if (!emailConfigured()) redirect("/auth/forgot-password")

  const parsed = emailSchema.safeParse(formData.get("email"))
  if (!parsed.success) redirect("/auth/forgot-password?error=email")
  const email = normaliseEmail(parsed.data)
  if (await limited(email)) redirect("/auth/forgot-password?error=rate_limited")

  const user = await findUserByEmail(email)
  if (user?.emailSignupAt && !user.emailVerified) {
    // Never confirmed: send the confirmation link again.
    await sendVerification(user.email, user.name)
  } else if (user?.password) {
    const token = await createEmailToken("reset", user.email)
    sendEmailLater({
      to: user.email,
      ...passwordResetContent({
        link: url(`/auth/new-password?token=${encodeURIComponent(token)}`),
        minutes: TOKEN_TTL_MS.reset / 60_000,
      }),
    })
  }
  // Google-only accounts and unknown addresses get nothing, and the same page.

  redirect("/auth/check-email?for=reset")
}

export async function setNewPassword(formData: FormData) {
  const token = String(formData.get("token") ?? "")
  const password = String(formData.get("password") ?? "")
  const confirm = String(formData.get("confirmPassword") ?? "")
  const back = `/auth/new-password?token=${encodeURIComponent(token)}`

  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) redirect(`${back}&error=short`)
  if (password !== confirm) redirect(`${back}&error=mismatch`)

  const email = await consumeEmailToken("reset", token)
  if (!email) redirect("/auth/new-password?error=expired")
  const user = await findUserByEmail(email)
  if (!user) redirect("/auth/new-password?error=expired")

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(password, 12),
      mustResetPassword: false,
      // Opening the link proves they own the address.
      emailVerified: user.emailVerified ?? new Date(),
    },
  })
  redirect("/login?notice=password_set")
}

// ── Talk to us ───────────────────────────────────────────────────────────────

const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  company: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  industry: z.string().trim().max(80).optional(),
  unitsPerMonth: z.string().trim().max(40).optional(),
  message: z.string().trim().min(1).max(3000),
  // A field people never see. Bots that fill every field are ignored.
  website: z.string().max(0).optional(),
})

export async function submitContact(formData: FormData) {
  const raw = Object.fromEntries(
    ["name", "email", "company", "phone", "industry", "unitsPerMonth", "message", "website"].map((k) => [
      k,
      String(formData.get(k) ?? ""),
    ])
  )
  const parsed = contactSchema.safeParse(raw)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    if (field === "website") redirect("/contact?sent=1")
    redirect(`/contact?error=${field === "email" ? "email" : "missing"}`)
  }
  const d = parsed.data
  const email = normaliseEmail(d.email)
  if (await limited(email)) redirect("/contact?error=rate_limited")

  const { ipHash } = await getRequestMeta()
  await prisma.contactRequest.create({
    data: {
      name: d.name,
      email,
      company: d.company || null,
      phone: d.phone || null,
      industry: d.industry && INDUSTRY_TYPES.includes(d.industry) ? d.industry : null,
      unitsPerMonth: d.unitsPerMonth || null,
      message: d.message,
      ipHash,
    },
  })

  sendEmailLater({ to: email, ...contactAckContent({ name: d.name }) })
  const team = teamInbox()
  if (team.length) {
    sendEmailLater({
      to: team,
      ...teamContactContent({
        name: d.name,
        email,
        company: d.company,
        phone: d.phone,
        industry: d.industry,
        units: d.unitsPerMonth,
        message: d.message,
        adminUrl: url("/admin/contact"),
      }),
    })
  }

  redirect("/contact?sent=1")
}
