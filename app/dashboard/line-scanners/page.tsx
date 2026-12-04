import type { Metadata } from "next"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { Factory, KeyRound } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { requireWorkspace } from "@/lib/workspace"
import { factoryKeysConfigured, factorySecretFor, newFactoryKeyId } from "@/lib/factory-keys"
import { PageHeader } from "@/components/ui/page-header"
import { Notice } from "@/components/ui/auth-shell"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { SubmitButton } from "@/components/ui/submit-button"
import { formatDate, timeAgo } from "@/lib/format"
import { buttonPrimary, buttonSecondary, card, cardHeader, cardTitle, fieldHint, fieldLabel, inputBase } from "@/lib/ui"

export const metadata: Metadata = { title: "Line scanners" }

// The new secret is handed from the server action to the page in a
// short-lived httpOnly cookie, so it never appears in the URL, history or
// logs. It is not stored anywhere, so this is the one time it is shown.
const NEW_KEY_COOKIE = "vc_new_factory_key"
const PATH = "/dashboard/line-scanners"
const MAX_ACTIVE_KEYS = 10

const ERRORS: Record<string, string> = {
  missing_name: "Give the key a name, such as \"Line 2 scanner\".",
  too_many: `You can have up to ${MAX_ACTIVE_KEYS} active factory keys. Revoke one you no longer use first.`,
  not_found: "That key was not found.",
  not_configured: "Factory keys are not switched on yet. Contact VerifyChain support.",
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://your-verifychain-domain").replace(/\/$/, "")
}

async function readNewKey(): Promise<{ keyId: string; secret: string } | null> {
  const raw = (await cookies()).get(NEW_KEY_COOKIE)?.value
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed?.keyId === "string" && typeof parsed?.secret === "string") return parsed
  } catch {
    // Ignore a malformed cookie
  }
  return null
}

export default async function LineScannersPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string; saved?: string }>
}) {
  const { manufacturer } = await requireWorkspace("manageApi")
  const params = await searchParams
  const newKey = params.created === "true" ? await readNewKey() : null
  const errorMessage = params.error ? (ERRORS[params.error] ?? "That did not work. Please try again.") : null
  const configured = factoryKeysConfigured()

  const keys = await prisma.factoryKey.findMany({
    where: { manufacturerId: manufacturer.id },
    orderBy: [{ revokedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    select: { id: true, name: true, keyId: true, createdAt: true, lastUsedAt: true, revokedAt: true },
  })
  const activeCount = keys.filter((k) => !k.revokedAt).length
  const base = appUrl()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Line scanners"
        description={"Connect a scanner on your production line so it can link bottle and cap codes for batches made with \"Matched on the production line\". Each key only works for your own products."}
      />

      {!configured && (
        <Notice tone="info">
          Factory keys are not switched on for this VerifyChain installation yet. Contact VerifyChain support before
          setting up a scanner.
        </Notice>
      )}

      {newKey && (
        <section className="space-y-4 rounded-xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-500/30 dark:bg-brand-500/10">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-700 dark:text-brand-300" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-brand-900 dark:text-brand-200">Copy the signing secret now</h2>
          </div>
          <p className="text-sm text-brand-900/80 dark:text-brand-100/80">
            This is the only time the secret is shown. Put the key id and the secret into the scanner&apos;s settings. If
            the secret is lost, revoke the key and create a new one. It disappears from this page within two minutes.
          </p>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs font-medium text-brand-900/70 dark:text-brand-100/70">Key id (X-Factory-Key)</dt>
              <dd className="break-all rounded-lg border border-gray-200 bg-white px-4 py-3 font-mono text-gray-900 dark:border-gray-800 dark:bg-gray-950/60 dark:text-white">
                {newKey.keyId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-brand-900/70 dark:text-brand-100/70">Signing secret</dt>
              <dd className="break-all rounded-lg border border-gray-200 bg-white px-4 py-3 font-mono text-gray-900 dark:border-gray-800 dark:bg-gray-950/60 dark:text-white">
                {newKey.secret}
              </dd>
            </div>
          </dl>
          <form action={clearNewKey}>
            <button type="submit" className={buttonPrimary}>
              I have saved this secret
            </button>
          </form>
        </section>
      )}
      {params.created === "true" && !newKey && (
        <Notice tone="info">
          The key was created. For security, its secret is no longer shown. If it was not saved, revoke the key and create
          another.
        </Notice>
      )}
      {params.saved === "true" && <Notice tone="success">Saved.</Notice>}
      {errorMessage && <Notice tone="error">{errorMessage}</Notice>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_1fr]">
        <section className={card} aria-labelledby="create-factory-key">
          <div className={cardHeader}>
            <h2 id="create-factory-key" className={cardTitle}>
              Create a factory key
            </h2>
          </div>
          <form action={createKey} className="space-y-5 p-5">
            <div className="space-y-1.5">
              <label htmlFor="name" className={fieldLabel}>
                Name
              </label>
              <input id="name" name="name" required maxLength={60} placeholder="Line 2 scanner" className={inputBase} />
              <p className={fieldHint}>Use one key per scanner or line, so you can revoke one without stopping the others.</p>
            </div>
            <SubmitButton className={`${buttonPrimary} w-full`} pendingLabel="Creating" disabled={!configured}>
              Create key
            </SubmitButton>
          </form>
        </section>

        <section className={card} aria-labelledby="factory-key-list">
          <div className={cardHeader}>
            <h2 id="factory-key-list" className={cardTitle}>
              Your factory keys
            </h2>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {activeCount} active of {MAX_ACTIVE_KEYS}
            </span>
          </div>
          {keys.length === 0 ? (
            <EmptyState
              icon={Factory}
              title="No factory keys yet"
              description="Create a key for each scanner that will link codes on your production line."
            />
          ) : (
            <ul className="divide-y divide-gray-200 dark:divide-gray-800">
              {keys.map((k) => (
                <li key={k.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${k.revokedAt ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{k.name}</p>
                    <p className="mt-0.5 break-all font-mono text-xs text-gray-500 dark:text-gray-400">{k.keyId}</p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Created {formatDate(k.createdAt)} · {k.lastUsedAt ? `Last used ${timeAgo(k.lastUsedAt)}` : "Never used"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {k.revokedAt ? (
                      <Badge tone="bad">Revoked {formatDate(k.revokedAt)}</Badge>
                    ) : (
                      <form action={revokeKey}>
                        <input type="hidden" name="id" value={k.id} />
                        <SubmitButton className={`${buttonSecondary} py-1.5 text-red-700 dark:text-red-300`} pendingLabel="Revoking">
                          Revoke
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={card} aria-labelledby="scanner-setup">
        <div className={cardHeader}>
          <h2 id="scanner-setup" className={cardTitle}>
            How the scanner sends a pairing
          </h2>
        </div>
        <div className="space-y-3 p-5 text-sm text-gray-700 dark:text-gray-300">
          <p>
            For each unit, the scanner reads the bottle label code and the hidden code inside the cap, and sends them to{" "}
            <code className="font-mono text-xs">POST {base}/api/factory/pairing</code>.
          </p>
          <p>
            Every request carries four headers: <code className="font-mono text-xs">X-Factory-Key</code> (the key id),{" "}
            <code className="font-mono text-xs">X-Factory-Timestamp</code> (Unix time in seconds),{" "}
            <code className="font-mono text-xs">X-Factory-Nonce</code> (a new random value each time, 16 to 64 letters, digits,
            - or _) and <code className="font-mono text-xs">X-Factory-Token</code> (HMAC-SHA256 in hex of{" "}
            <code className="font-mono text-xs">timestamp.nonce.body</code>, keyed with the signing secret). Requests more
            than 5 minutes old, or with a nonce already used, are refused.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-4 font-mono text-xs text-gray-800 dark:border-gray-800 dark:bg-gray-950/60 dark:text-gray-200">{`// Node.js example
const crypto = require('crypto')

const body = JSON.stringify({
  bottleSerialId: 'K7L9PQ2X4MNA',      // code on the bottle label QR
  hiddenSerialId: 'R8T2...',           // code on the QR inside the cap
  topCapCode: 'X7P2A9',                // optional: code printed on top of the cap
  lineId: 'LINE-2',                    // optional
})
const timestamp = String(Math.floor(Date.now() / 1000))
const nonce = crypto.randomBytes(16).toString('hex')
const token = crypto
  .createHmac('sha256', process.env.VC_FACTORY_SECRET)
  .update(\`\${timestamp}.\${nonce}.\${body}\`)
  .digest('hex')

await fetch('${base}/api/factory/pairing', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Factory-Key': process.env.VC_FACTORY_KEY_ID,
    'X-Factory-Timestamp': timestamp,
    'X-Factory-Nonce': nonce,
    'X-Factory-Token': token,
  },
  body,
})`}</pre>
          <p className={fieldHint}>
            A 200 response means the unit is linked and shoppers can now check it. Sending the same pairing again returns
            200 with ALREADY_RECORDED. A 409 means the codes did not fit (for example a cap from another batch, or a bottle
            that already has a cap) and an alert appears under Fraud alerts.
          </p>
        </div>
      </section>
    </div>
  )
}

async function clearNewKey() {
  "use server"
  ;(await cookies()).delete({ name: NEW_KEY_COOKIE, path: PATH })
  redirect(PATH)
}

async function createKey(formData: FormData) {
  "use server"
  const { manufacturer, userId } = await requireWorkspace("manageApi")

  if (!factoryKeysConfigured()) redirect(`${PATH}?error=not_configured`)
  const name = String(formData.get("name") ?? "").trim().slice(0, 60)
  if (!name) redirect(`${PATH}?error=missing_name`)

  const active = await prisma.factoryKey.count({ where: { manufacturerId: manufacturer.id, revokedAt: null } })
  if (active >= MAX_ACTIVE_KEYS) redirect(`${PATH}?error=too_many`)

  const keyId = newFactoryKeyId()
  const secret = factorySecretFor(keyId)
  if (!secret) redirect(`${PATH}?error=not_configured`)

  await prisma.$transaction(async (tx) => {
    const created = await tx.factoryKey.create({
      data: { manufacturerId: manufacturer.id, name, keyId, createdById: userId },
      select: { id: true },
    })
    await tx.auditLog.create({
      data: {
        userId,
        action: "FACTORY_KEY_CREATED",
        targetType: "FactoryKey",
        targetId: created.id,
        after: JSON.stringify({ name, keyId }),
      },
    })
  })

  ;(await cookies()).set(NEW_KEY_COOKIE, JSON.stringify({ keyId, secret }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: PATH,
    maxAge: 120,
  })
  redirect(`${PATH}?created=true`)
}

// Takes effect on the scanner's next request: every request looks the key up.
async function revokeKey(formData: FormData) {
  "use server"
  const { manufacturer, userId } = await requireWorkspace("manageApi")
  const id = String(formData.get("id") ?? "")
  const key = await prisma.factoryKey.findFirst({
    where: { id, manufacturerId: manufacturer.id, revokedAt: null },
    select: { id: true },
  })
  if (!key) redirect(`${PATH}?error=not_found`)

  await prisma.$transaction([
    prisma.factoryKey.update({ where: { id: key.id }, data: { revokedAt: new Date(), revokedById: userId } }),
    prisma.auditLog.create({
      data: { userId, action: "FACTORY_KEY_REVOKED", targetType: "FactoryKey", targetId: key.id },
    }),
  ])
  redirect(`${PATH}?saved=true`)
}
