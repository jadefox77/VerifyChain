import { afterEach, describe, expect, it, vi } from "vitest"
import JSZip from "jszip"
import { checkBatchFacts, cleanLotNumber, formatDay, isExpired, parseDay } from "@/lib/batch-facts"
import { checkPilotBatch, isLiveOrPilot, PILOT_MAX_UNITS } from "@/lib/pilot"
import { qrSvg, readPrintOptions, printGuide, DEFAULT_PRINT_OPTIONS } from "@/lib/print-kit"
import { ZipStreamWriter, crc32 } from "@/lib/zip-stream"
import { profileCompletion } from "@/lib/company-profile"
import { batchDetailRows } from "@/lib/verify-copy"
import * as templates from "@/lib/email-templates"

describe("batch dates and lot number (P-06)", () => {
  const today = new Date("2026-12-04T10:00:00Z")

  it("accepts blanks", () => {
    expect(checkBatchFacts({}, today)).toEqual({ ok: true, productionDate: null, expiryDate: null, lotNumber: null })
  })

  it("parses calendar days without shifting them", () => {
    expect(parseDay("2026-02-28")?.toISOString()).toBe("2026-02-28T00:00:00.000Z")
    expect(parseDay("2026-02-30")).toBeNull()
    expect(parseDay("04/12/2026")).toBeNull()
    expect(formatDay(parseDay("2026-12-04")!)).toBe("4 Dec 2026")
  })

  it("rejects an expiry on or before the manufacture date", () => {
    const r = checkBatchFacts({ productionDate: "2026-11-01", expiryDate: "2026-11-01" }, today)
    expect(r).toEqual({ ok: false, error: "expiry_before_production" })
  })

  it("rejects a manufacture date in the future", () => {
    expect(checkBatchFacts({ productionDate: "2026-12-10" }, today)).toEqual({ ok: false, error: "production_in_future" })
  })

  it("keeps lot numbers printable", () => {
    expect(cleanLotNumber("  LOT  24-118 ")).toBe("LOT 24-118")
    expect(cleanLotNumber("<script>")).toBeNull()
    expect(checkBatchFacts({ lotNumber: "bad;lot" }, today)).toEqual({ ok: false, error: "bad_lot" })
  })

  it("treats the expiry day itself as still in date, in Lagos time", () => {
    const exp = parseDay("2026-12-04")
    expect(isExpired(exp, new Date("2026-12-04T22:30:00Z"))).toBe(false) // 23:30 in Lagos
    expect(isExpired(exp, new Date("2026-12-04T23:30:00Z"))).toBe(true) // 00:30 on the 5th in Lagos
    expect(isExpired(null)).toBe(false)
  })

  it("only shows the details that were filled in", () => {
    expect(batchDetailRows({ lotNumber: "L1", productionDate: null, expiryDate: null }, formatDay)).toEqual([
      { label: "Lot", value: "L1" },
    ])
    expect(batchDetailRows(null, formatDay)).toEqual([])
  })
})

describe("pilot batch (U-04)", () => {
  it("allows one batch of up to 100 units", () => {
    expect(checkPilotBatch(0, PILOT_MAX_UNITS).ok).toBe(true)
    expect(checkPilotBatch(0, PILOT_MAX_UNITS + 1)).toEqual({ ok: false, reason: "too_many_units" })
    expect(checkPilotBatch(1, 10)).toEqual({ ok: false, reason: "pilot_used" })
  })

  it("lets pilot and live companies use the brand page and API", () => {
    expect(isLiveOrPilot("PILOT_APPROVAL")).toBe(true)
    expect(isLiveOrPilot("ACTIVE_PRODUCTION")).toBe(true)
    expect(isLiveOrPilot("TECHNICAL_INTEGRATION")).toBe(false)
    expect(isLiveOrPilot("SUSPENDED")).toBe(false)
  })
})

describe("print kit (U-07, U-08)", () => {
  it("reads options, with labels only for SVG", () => {
    expect(readPrintOptions(new URLSearchParams(""))).toEqual(DEFAULT_PRINT_OPTIONS)
    expect(readPrintOptions(new URLSearchParams("format=png&label=1&ecc=M"))).toEqual({ format: "png", ecc: "M", label: false })
    expect(readPrintOptions(new URLSearchParams("kit=svg-label&ecc=Q"))).toEqual({ format: "svg", ecc: "Q", label: true })
    expect(readPrintOptions(new URLSearchParams("ecc=Z")).ecc).toBe("H")
  })

  it("adds the code and caption under an SVG QR", async () => {
    const svg = await qrSvg("https://example.com/verify/ABCD1234EFGH?sig=x", { format: "svg", ecc: "H", label: true }, {
      id: "ABCD1234EFGH",
      caption: "Scan to check it is genuine",
    })
    expect(svg).toContain("ABCD-1234-EFGH")
    expect(svg).toContain("Scan to check it is genuine")
    expect(svg.match(/<svg/g)?.length).toBe(1)
  })

  it("leaves a plain SVG alone without labels", async () => {
    const svg = await qrSvg("https://example.com/x", { format: "svg", ecc: "M", label: false })
    expect(svg).not.toContain("<text")
  })

  it("mentions top codes only when the packaging has them", () => {
    const base = { opts: DEFAULT_PRINT_OPTIONS, twoCodes: true, unit: "box", where: "inside the box flap" }
    expect(printGuide({ ...base, hasTopCodes: false })).not.toContain("top-codes.csv")
    expect(printGuide({ ...base, hasTopCodes: true })).toContain("top-codes.csv")
    expect(printGuide({ ...base, hasTopCodes: false })).toContain("inside the box flap")
  })
})

describe("streamed ZIP", () => {
  it("writes an archive that a standard ZIP reader opens", async () => {
    const chunks: Uint8Array[] = []
    const zip = new ZipStreamWriter((c) => chunks.push(c))
    zip.addFile("README.txt", "hello")
    zip.addFile("outer-codes/UNIT_1.png", new Uint8Array([1, 2, 3, 255]))
    zip.finish()
    const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)))
    const read = await JSZip.loadAsync(buf, { checkCRC32: true })
    expect(await read.file("README.txt")!.async("string")).toBe("hello")
    expect(Array.from(await read.file("outer-codes/UNIT_1.png")!.async("uint8array"))).toEqual([1, 2, 3, 255])
  })

  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926")
  })
})

describe("company profile (O-09)", () => {
  it("counts the details left out of the short application", () => {
    expect(profileCompletion({}).filled).toBe(0)
    const r = profileCompletion({ taxId: "1", productionCapacity: 0, erpSystem: " " })
    expect(r.filled).toBe(2)
    expect(r.complete).toBe(false)
  })
})

describe("email content (U-03)", () => {
  const all = [
    templates.verifyEmailContent({ name: "Ada", link: "https://x.test/a", hours: 24 }),
    templates.passwordResetContent({ link: "https://x.test/b", minutes: 60 }),
    templates.applicationReceivedContent({ name: null, company: "Acme <Ltd>", statusUrl: "https://x.test/c" }),
    templates.approvedContent({ company: "Acme", dashboardUrl: "https://x.test/d" }),
    templates.rejectedContent({ company: "Acme" }),
    templates.suspendedContent({ company: "Acme" }),
    templates.usageNearContent({ company: "Acme", used: 4100, limit: 5000, resetsOn: "1 Jan 2027", billingUrl: "https://x.test/e" }),
    templates.paymentDueContent({ company: "Acme", plan: "Starter", billingUrl: "https://x.test/f" }),
    templates.contactAckContent({ name: "Ada" }),
    templates.stageChangedContent({ company: "Acme", stage: "PILOT_APPROVAL", url: "https://x.test/g" })!,
  ]

  it("follows the copy rules: no em dashes", () => {
    for (const e of all) {
      expect(e.subject + e.text + e.html).not.toMatch(/—/)
    }
  })

  it("escapes names in the HTML", () => {
    expect(all[2].html).toContain("Acme &lt;Ltd&gt;")
    expect(all[2].html).not.toContain("Acme <Ltd>")
  })

  it("has no email for stages with nothing to say", () => {
    expect(templates.stageChangedContent({ company: "A", stage: "PENDING_REVIEW", url: "u" })).toBeNull()
  })

  it("says 82% when 4,100 of 5,000 units are used", () => {
    expect(all[6].subject).toContain("82%")
  })
})

describe("sendEmail", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it("sends nothing and reports it when Resend is not set up", async () => {
    vi.stubEnv("RESEND_API_KEY", "")
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const { sendEmail } = await import("@/lib/email")
    const r = await sendEmail({ to: "a@b.test", subject: "s", text: "t", html: "h" })
    expect(r).toEqual({ sent: false, reason: "not_configured" })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("posts to Resend with the key and an idempotency key", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test")
    vi.stubEnv("EMAIL_FROM", "VerifyChain <n@mail.example.com>")
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    const { sendEmail } = await import("@/lib/email")
    const r = await sendEmail({ to: "a@b.test", subject: "s", text: "t", html: "h", idempotencyKey: "k/1" })
    expect(r).toEqual({ sent: true, id: "em_1" })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("https://api.resend.com/emails")
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toBe("Bearer re_test")
    expect(headers["Idempotency-Key"]).toBe("k/1")
    const body = JSON.parse(String(init.body))
    expect(body).toMatchObject({ from: "VerifyChain <n@mail.example.com>", to: ["a@b.test"], subject: "s" })
  })

  it("never throws when Resend fails", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test")
    vi.stubEnv("EMAIL_FROM", "n@mail.example.com")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad", { status: 422 })))
    const { sendEmail } = await import("@/lib/email")
    expect(await sendEmail({ to: "a@b.test", subject: "s", text: "t", html: "h" })).toEqual({ sent: false, reason: "failed" })
  })
})
