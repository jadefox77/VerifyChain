import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { SiteFooter, SiteHeader } from "@/components/home/chrome"
import { AudienceStrip, Hero } from "@/components/home/hero"
import { HowItWorks, PackagingProblem, Safeguards } from "@/components/home/how-it-works"
import { FraudChecks, Platform } from "@/components/home/platform"
import { BrandPages, DeveloperApi } from "@/components/home/brand-and-api"
import { ClosingCta, Faq, Onboarding, People } from "@/components/home/people"
import { WhoItsFor } from "@/components/home/who-its-for"

// The public homepage. Each section lives in components/home and states only
// what the product does today; numbers come from the same constants the code
// uses (lib/recent-bottles, lib/regions, lib/nigeria, lib/permissions).
export default async function HomePage() {
  const session = await auth()
  if (session) redirect("/dashboard")

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <SiteHeader />
      <main id="main">
        <Hero />
        <AudienceStrip />
        <PackagingProblem />
        <WhoItsFor />
        <HowItWorks />
        <Safeguards />
        <Platform />
        <FraudChecks />
        <BrandPages />
        <DeveloperApi />
        <People />
        <Onboarding />
        <Faq />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  )
}
