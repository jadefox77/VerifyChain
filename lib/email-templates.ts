import type { OnboardingStatus } from "@prisma/client"

// The words in every email VerifyChain sends. Pure functions, so they can be
// tested and read in one place. Each returns a subject, a plain-text body and
// a simple HTML body built from the same paragraphs.

export type EmailContent = { subject: string; text: string; html: string }

const SUPPORT = "support@verifychain.africa"

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

type Block = string | { button: string; href: string } | { list: string[] }

function build(subject: string, blocks: Block[]): EmailContent {
  const all: Block[] = [...blocks, `Questions? Reply to this email or write to ${SUPPORT}.`, "VerifyChain Africa"]

  const text = all
    .map((b) => {
      if (typeof b === "string") return b
      if ("button" in b) return `${b.button}: ${b.href}`
      return b.list.map((l) => `- ${l}`).join("\n")
    })
    .join("\n\n")

  const body = all
    .map((b) => {
      if (typeof b === "string") return `<p style="margin:0 0 16px">${escapeHtml(b)}</p>`
      if ("button" in b)
        return `<p style="margin:0 0 16px"><a href="${escapeHtml(b.href)}" style="display:inline-block;background:#078f5a;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">${escapeHtml(b.button)}</a></p><p style="margin:0 0 16px;font-size:12px;color:#6b7280">If the button does not work, copy this link into your browser: ${escapeHtml(b.href)}</p>`
      return `<ul style="margin:0 0 16px;padding-left:20px">${b.list.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`
    })
    .join("")

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f9fafb;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:28px">${body}</div></body></html>`

  return { subject, text, html }
}

const hello = (name?: string | null) => (name?.trim() ? `Hello ${name.trim()},` : "Hello,")

// ── Accounts ─────────────────────────────────────────────────────────────────

export function verifyEmailContent(p: { name?: string | null; link: string; hours: number }): EmailContent {
  return build("Confirm your email for VerifyChain", [
    hello(p.name),
    "Thanks for creating a VerifyChain account. Confirm your email address to sign in and register your company.",
    { button: "Confirm my email", href: p.link },
    `This link works once and expires in ${p.hours} hours. If you did not create an account, you can ignore this email.`,
  ])
}

export function passwordResetContent(p: { link: string; minutes: number }): EmailContent {
  return build("Reset your VerifyChain password", [
    hello(),
    "Someone asked to reset the password for this email address on VerifyChain. If it was you, choose a new password here:",
    { button: "Choose a new password", href: p.link },
    `This link works once and expires in ${p.minutes} minutes. If you did not ask for this, ignore this email and your password stays the same.`,
  ])
}

// ── Application ──────────────────────────────────────────────────────────────

export function applicationReceivedContent(p: { name?: string | null; company: string; statusUrl: string }): EmailContent {
  return build(`We received the application for ${p.company}`, [
    hello(p.name),
    `Thank you for applying to VerifyChain for ${p.company}. Our team reviews every application before a company can issue codes, and we will email you as it moves through each stage.`,
    "We may contact you during the review to talk through your products and packaging.",
    { button: "View application status", href: p.statusUrl },
  ])
}

export function teamNewApplicationContent(p: {
  company: string
  industry?: string | null
  contact?: string | null
  email?: string | null
  phone?: string | null
  units?: number | null
  adminUrl: string
}): EmailContent {
  return build(`New application: ${p.company}`, [
    "A new company has applied.",
    {
      list: [
        `Company: ${p.company}`,
        `Industry: ${p.industry || "Not given"}`,
        `Contact: ${p.contact || "Not given"}`,
        `Email: ${p.email || "Not given"}`,
        `Phone: ${p.phone || "Not given"}`,
        `Units per month: ${p.units != null ? p.units.toLocaleString("en-NG") : "Not given"}`,
      ],
    },
    { button: "Open in the admin portal", href: p.adminUrl },
  ])
}

const STAGE_MESSAGES: Partial<Record<OnboardingStatus, { title: string; body: string }>> = {
  COMPLIANCE_VERIFICATION: {
    title: "Compliance check",
    body: "We are now confirming your CAC registration and any product approvals you gave us.",
  },
  TECHNICAL_INTEGRATION: {
    title: "Account setup",
    body: "Your details have been checked. We are now setting up your account, and we may contact you about how you will print codes and any factory scanner access.",
  },
  PILOT_APPROVAL: {
    title: "Pilot batch",
    body: "Your dashboard is now open for a pilot. You can add products, set up your brand page and generate one pilot batch of up to 100 units. Print them, scan them with a phone, and tell us when you are happy. Pilot units are marked as a pilot when scanned and do not count toward your plan.",
  },
}

export function stageChangedContent(p: {
  name?: string | null
  company: string
  stage: OnboardingStatus
  url: string
}): EmailContent | null {
  const stage = STAGE_MESSAGES[p.stage]
  if (!stage) return null
  return build(`${p.company}: ${stage.title}`, [
    hello(p.name),
    `Your VerifyChain application for ${p.company} has moved to the next stage: ${stage.title}.`,
    stage.body,
    { button: p.stage === "PILOT_APPROVAL" ? "Open your dashboard" : "View application status", href: p.url },
  ])
}

export function approvedContent(p: { name?: string | null; company: string; dashboardUrl: string }): EmailContent {
  return build(`${p.company} is live on VerifyChain`, [
    hello(p.name),
    `Your application for ${p.company} is approved and your dashboard is open.`,
    {
      list: [
        "Add each product and choose how shoppers check it.",
        "Generate a batch of codes and download them for printing.",
        "Scan a few printed codes with a phone before a full print run.",
      ],
    },
    { button: "Open your dashboard", href: p.dashboardUrl },
  ])
}

export function rejectedContent(p: { name?: string | null; company: string }): EmailContent {
  return build(`Your VerifyChain application for ${p.company}`, [
    hello(p.name),
    `We were not able to approve the application for ${p.company} at this time.`,
    `If you would like to know why, or think something was missed, reply to this email and our team will explain the next steps.`,
  ])
}

export function suspendedContent(p: { name?: string | null; company: string }): EmailContent {
  return build(`Your VerifyChain account for ${p.company} is suspended`, [
    hello(p.name),
    `Access to the VerifyChain dashboard for ${p.company} has been paused, so new batches cannot be generated.`,
    "Codes you have already printed keep working, and shoppers can still check them.",
    "Reply to this email and our team will explain what is needed to restore access.",
  ])
}

// ── Plan and billing ─────────────────────────────────────────────────────────

export function usageNearContent(p: {
  company: string
  used: number
  limit: number
  resetsOn: string
  billingUrl: string
}): EmailContent {
  const pct = Math.floor((p.used / p.limit) * 100)
  return build(`${p.company} has used ${pct}% of this month's allowance`, [
    hello(),
    `${p.company} has generated ${p.used.toLocaleString("en-NG")} of the ${p.limit.toLocaleString("en-NG")} units in this month's plan allowance.`,
    `Once the allowance is used up, new batches wait until it resets on ${p.resetsOn} or the plan changes. Codes already printed keep working.`,
    { button: "View plan and usage", href: p.billingUrl },
  ])
}

export function paymentDueContent(p: { company: string; plan: string; billingUrl: string }): EmailContent {
  return build(`Payment due for ${p.company}`, [
    hello(),
    `Our records show a payment due for the ${p.plan} plan for ${p.company}.`,
    "If you have already paid, reply with your payment reference and we will update your account. If not, reply and we will send the invoice again.",
    { button: "View plan", href: p.billingUrl },
  ])
}

// ── Contact form ─────────────────────────────────────────────────────────────

export function contactAckContent(p: { name: string }): EmailContent {
  return build("We received your message", [
    hello(p.name),
    "Thank you for getting in touch with VerifyChain. A member of our team will reply to this email address.",
  ])
}

export function teamContactContent(p: {
  name: string
  email: string
  company?: string | null
  phone?: string | null
  industry?: string | null
  units?: string | null
  message: string
  adminUrl: string
}): EmailContent {
  return build(`Contact request from ${p.name}${p.company ? `, ${p.company}` : ""}`, [
    {
      list: [
        `Name: ${p.name}`,
        `Email: ${p.email}`,
        `Company: ${p.company || "Not given"}`,
        `Phone: ${p.phone || "Not given"}`,
        `Industry: ${p.industry || "Not given"}`,
        `Units per month: ${p.units || "Not given"}`,
      ],
    },
    p.message,
    { button: "Open contact requests", href: p.adminUrl },
  ])
}
