import crypto from "crypto"
import { prisma } from "@/lib/prisma"

// One-time links for confirming an email address and resetting a password.
// Stored in the NextAuth VerificationToken table: identifier is
// "<purpose>:<email>", token is a SHA-256 hash of the random value in the
// link, so a database leak does not reveal working links.

export type TokenPurpose = "verify" | "reset"

export const TOKEN_TTL_MS: Record<TokenPurpose, number> = {
  verify: 24 * 60 * 60 * 1000, // 24 hours
  reset: 60 * 60 * 1000, // 1 hour
}

const hash = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex")

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

// Creates a new link token. Earlier unused tokens for the same purpose and
// email stop working, so only the newest link in someone's inbox is valid.
export async function createEmailToken(purpose: TokenPurpose, email: string): Promise<string> {
  const identifier = `${purpose}:${normaliseEmail(email)}`
  const raw = crypto.randomBytes(32).toString("base64url")
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: { identifier, token: hash(raw), expires: new Date(Date.now() + TOKEN_TTL_MS[purpose]) },
    }),
  ])
  return raw
}

// Looks a token up without using it, for showing the right page.
export async function peekEmailToken(purpose: TokenPurpose, raw: string): Promise<string | null> {
  if (!raw || raw.length > 100) return null
  const row = await prisma.verificationToken.findUnique({ where: { token: hash(raw) } })
  if (!row || row.expires < new Date() || !row.identifier.startsWith(`${purpose}:`)) return null
  return row.identifier.slice(purpose.length + 1)
}

// Uses a token up. Returns the email it was for, or null if it is unknown,
// expired or for another purpose. Deleting it first means a link can only be
// used once, even if it is opened twice at the same moment.
export async function consumeEmailToken(purpose: TokenPurpose, raw: string): Promise<string | null> {
  if (!raw || raw.length > 100) return null
  const token = hash(raw)
  const row = await prisma.verificationToken.findUnique({ where: { token } })
  if (!row || !row.identifier.startsWith(`${purpose}:`)) return null
  const deleted = await prisma.verificationToken.deleteMany({ where: { token } })
  if (deleted.count !== 1 || row.expires < new Date()) return null
  return row.identifier.slice(purpose.length + 1)
}

// Finds a user by email, ignoring case. Older accounts may have been stored
// with capitals.
export function findUserByEmail(email: string) {
  return prisma.user.findFirst({
    where: { email: { equals: normaliseEmail(email), mode: "insensitive" } },
    select: {
      id: true,
      email: true,
      name: true,
      password: true,
      emailVerified: true,
      emailSignupAt: true,
      role: true,
      teamManufacturerId: true,
      manufacturer: { select: { id: true } },
      _count: { select: { accounts: true } },
    },
  })
}

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 200
