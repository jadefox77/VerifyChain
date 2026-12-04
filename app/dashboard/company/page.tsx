import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requireWorkspace } from "@/lib/workspace"
import { PageHeader } from "@/components/ui/page-header"
import { Notice } from "@/components/ui/auth-shell"
import { SubmitButton } from "@/components/ui/submit-button"
import { buttonPrimary, card, cardHeader, cardTitle, fieldHint, fieldLabel, inputBase } from "@/lib/ui"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { LINE_TYPES, profileCompletion } from "@/lib/company-profile"

export const metadata: Metadata = { title: "Company profile" }

function Text({
  id,
  label,
  hint,
  defaultValue,
  placeholder,
  type = "text",
  max = 200,
}: {
  id: string
  label: string
  hint?: string
  defaultValue?: string | number | null
  placeholder?: string
  type?: string
  max?: number
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        maxLength={type === "number" ? undefined : max}
        min={type === "number" ? 0 : undefined}
        inputMode={type === "number" ? "numeric" : undefined}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={inputBase}
      />
      {hint && (
        <p id={`${id}-hint`} className={fieldHint}>
          {hint}
        </p>
      )}
    </div>
  )
}

function Fixed({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1 px-5 py-2.5 text-sm sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="break-words text-gray-900 dark:text-gray-100">{value || "Not given"}</dd>
    </div>
  )
}

export default async function CompanyProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { manufacturer: m } = await requireWorkspace("manageCompany")
  const { saved } = await searchParams
  const completion = profileCompletion(m)
  const regions = (m.distributionRegions ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <div className="space-y-8">
      <PageHeader
        title="Company profile"
        description={`The details we did not ask for when you applied. ${completion.filled} of ${completion.total} filled in.`}
      />

      {saved && <Notice tone="success">Company profile saved.</Notice>}

      <section className={card} aria-labelledby="reviewed">
        <div className={cardHeader}>
          <div>
            <h2 id="reviewed" className={cardTitle}>
              Checked during review
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              To change these, email support@verifychain.africa, since we check them before a company goes live.
            </p>
          </div>
        </div>
        <dl className="divide-y divide-gray-100 py-1 dark:divide-gray-800">
          <Fixed label="Registered name" value={m.companyName} />
          <Fixed label="RC number" value={m.rcNumber} />
          <Fixed label="Industry" value={m.industryType} />
          <Fixed label="NAFDAC numbers" value={m.nafdacNumbers} />
          <Fixed label="Other approvals" value={m.otherApprovals} />
        </dl>
      </section>

      <form action={saveProfile} className={card}>
        <div className={cardHeader}>
          <h2 className={cardTitle}>Contacts and operations</h2>
        </div>
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <Text id="primaryContact" label="Main contact name" defaultValue={m.primaryContact} max={120} />
          <Text id="phone" label="Phone number" type="tel" defaultValue={m.phone} max={40} />
          <Text
            id="technicalContact"
            label="Technical contact"
            hint="Name and email of the person who manages your IT or production systems."
            placeholder="e.g. Ada Obi, ada@company.com"
            defaultValue={m.technicalContact}
          />
          <Text
            id="complianceOfficer"
            label="Compliance contact"
            hint="Name and email of your regulatory contact, if you have one."
            placeholder="e.g. Tunde Bello, tunde@company.com"
            defaultValue={m.complianceOfficer}
          />
          <Text id="taxId" label="Tax ID (TIN)" placeholder="e.g. 12345678-0001" defaultValue={m.taxId} max={40} />
          <Text id="brandPortfolio" label="Brands" hint="Separate brand names with commas." defaultValue={m.brandPortfolio} />
          <Text
            id="factoryLocations"
            label="Factory locations"
            hint="States or cities where you make your products."
            placeholder="e.g. Lagos, Ogun"
            defaultValue={m.factoryLocations}
          />
          <Text
            id="productionCapacity"
            label="Production capacity"
            hint="Maximum units per day."
            type="number"
            defaultValue={m.productionCapacity}
          />
          <Text
            id="capSupplier"
            label="Packaging or label supplier"
            hint="The company that prints your labels or makes your packaging."
            defaultValue={m.capSupplier}
          />
          <div className="space-y-1.5">
            <label htmlFor="bottlingLineType" className={fieldLabel}>
              Packaging line
            </label>
            <select id="bottlingLineType" name="bottlingLineType" defaultValue={m.bottlingLineType ?? ""} className={inputBase}>
              <option value="">Not given</option>
              {LINE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <Text
            id="erpSystem"
            label="ERP system"
            hint="For example SAP or Odoo. Leave blank if you do not use one."
            defaultValue={m.erpSystem}
            max={80}
          />
        </div>
        <fieldset className="border-t border-gray-200 p-5 dark:border-gray-800">
          <legend className="sr-only">Where your products are sold</legend>
          <p className={fieldLabel}>Where your products are sold</p>
          <p className={`${fieldHint} mb-2 mt-1`}>Choose every state you distribute to.</p>
          <div className="grid max-h-64 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg border border-gray-300 p-3 sm:grid-cols-3 lg:grid-cols-4 dark:border-gray-700">
            {NIGERIAN_STATES.map(({ value, label }) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <input
                  type="checkbox"
                  name="distributionRegions"
                  value={value}
                  defaultChecked={regions.includes(value)}
                  className="h-4 w-4 rounded accent-brand-600"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end border-t border-gray-200 px-5 py-4 dark:border-gray-800">
          <SubmitButton className={buttonPrimary} pendingLabel="Saving">
            Save company profile
          </SubmitButton>
        </div>
      </form>
    </div>
  )
}

async function saveProfile(formData: FormData) {
  "use server"

  const { manufacturer } = await requireWorkspace("manageCompany")
  const text = (k: string, max = 200) => {
    const v = String(formData.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max)
    return v || null
  }
  const capacity = parseInt(String(formData.get("productionCapacity") ?? ""), 10)
  const stateValues = new Set(NIGERIAN_STATES.map((s) => s.value))
  const regions = formData
    .getAll("distributionRegions")
    .map(String)
    .filter((r) => stateValues.has(r))
  const line = String(formData.get("bottlingLineType") ?? "")

  await prisma.manufacturer.update({
    where: { id: manufacturer.id },
    data: {
      // The contact name and phone were required at sign-up, so blanks keep the old value.
      primaryContact: text("primaryContact", 120) ?? manufacturer.primaryContact,
      phone: text("phone", 40) ?? manufacturer.phone,
      technicalContact: text("technicalContact"),
      complianceOfficer: text("complianceOfficer"),
      taxId: text("taxId", 40),
      brandPortfolio: text("brandPortfolio"),
      factoryLocations: text("factoryLocations"),
      productionCapacity: Number.isFinite(capacity) && capacity >= 0 ? capacity : null,
      capSupplier: text("capSupplier"),
      bottlingLineType: LINE_TYPES.includes(line) ? line : null,
      erpSystem: text("erpSystem", 80),
      distributionRegions: regions.length ? regions.join(", ") : null,
    },
  })

  redirect("/dashboard/company?saved=1")
}
