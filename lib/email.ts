import { after } from "next/server"

// Transactional email through Resend (https://resend.com), called with fetch
// so there is no extra dependency.
//
// Email is optional. When RESEND_API_KEY or EMAIL_FROM is not set, nothing is
// sent, the attempt is logged, and the action that wanted to send it carries
// on as before. A failed send never fails the action either.
//
// Environment:
//   RESEND_API_KEY     re_... key from the Resend dashboard
//   EMAIL_FROM         "VerifyChain Africa <notifications@mail.verifychain.africa>",
//                      an address on a domain verified in Resend
//   EMAIL_REPLY_TO     optional, where replies go (default support@verifychain.africa)
//   TEAM_NOTIFY_EMAIL  optional, where staff notifications go (new applications,
//                      contact requests). Comma-separated for several.

export type EmailMessage = {
  to: string | string[]
  subject: string
  text: string
  html: string
  // Resend keeps a key for 24 hours and will not send the same key twice,
  // so a retried request does not send a duplicate. 1 to 256 characters.
  idempotencyKey?: string
}

export type SendResult = { sent: true; id: string } | { sent: false; reason: "not_configured" | "failed" }

const RESEND_URL = "https://api.resend.com/emails"

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

export function teamInbox(): string[] {
  return (process.env.TEAM_NOTIFY_EMAIL ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  const recipients = (Array.isArray(message.to) ? message.to : [message.to]).filter(Boolean)
  if (recipients.length === 0) return { sent: false, reason: "failed" }

  if (!key || !from) {
    console.info(`[email] Not sent (email is not set up): "${message.subject}"`)
    return { sent: false, reason: "not_configured" }
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: message.subject,
        text: message.text,
        html: message.html,
        reply_to: process.env.EMAIL_REPLY_TO || "support@verifychain.africa",
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      // Never log the recipient or the body, only what went wrong.
      const detail = await res.text().catch(() => "")
      console.error(`[email] Resend refused "${message.subject}": ${res.status} ${detail.slice(0, 300)}`)
      return { sent: false, reason: "failed" }
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string }
    return { sent: true, id: data.id ?? "" }
  } catch (error) {
    console.error(`[email] Send failed for "${message.subject}":`, error)
    return { sent: false, reason: "failed" }
  }
}

// Sends after the response has gone to the browser, so a slow email service
// never slows a page down. Outside a request (scripts, tests) it just runs.
export function sendEmailLater(message: EmailMessage | null | undefined): void {
  if (!message) return
  const task = async () => {
    await sendEmail(message)
  }
  try {
    after(task)
  } catch {
    void task()
  }
}
