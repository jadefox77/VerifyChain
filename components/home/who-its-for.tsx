import { GlassWater, Pill, Sparkles, SprayCan, Sprout, UtensilsCrossed } from "lucide-react"
import { SectionHeading } from "./chrome"

// Only industries whose packaging works with today's two verification modes.
// Fashion, footwear and electronics are checked more than once (in the shop,
// at home, at resale), which needs a re-checkable mode. Add them here only
// once that mode ships.
const INDUSTRIES = [
  {
    icon: GlassWater,
    title: "Drinks and bottled water",
    body: "A code on the label and a hidden code inside the cap.",
  },
  {
    icon: UtensilsCrossed,
    title: "Packaged food",
    body: "A code on the pack. For cartons and jars, a hidden code inside. Shoppers also see the expiry date and lot number.",
  },
  {
    icon: Sparkles,
    title: "Cosmetics and skincare",
    body: "A code on the box and a hidden code inside the flap, under the lid or under the seal.",
  },
  {
    icon: Pill,
    title: "Pharmaceutical and health products",
    body: "A code on the carton and a hidden code inside it, or a code under a scratch-off panel, plus expiry and lot on the check screen.",
  },
  {
    icon: SprayCan,
    title: "Household and consumer goods",
    body: "One code per pack, or a hidden code under the seal.",
  },
  {
    icon: Sprout,
    title: "Agro-processed products",
    body: "A code on every sealed bag, tin or bottle.",
  },
]

export function WhoItsFor() {
  return (
    <section
      id="who-its-for"
      aria-labelledby="who-heading"
      className="scroll-mt-20 border-t border-gray-200 dark:border-gray-800"
    >
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-24">
        <SectionHeading id="who-heading" eyebrow="Who it is for" title="Built for products you put your name on">
          Each code is printed on the packaging you already use. Here is how it fits the products we serve today.
        </SectionHeading>

        <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-gray-200 bg-gray-200 sm:grid-cols-2 lg:grid-cols-3 dark:border-gray-800 dark:bg-gray-800">
          {INDUSTRIES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="vc-reveal bg-white p-6 dark:bg-gray-950">
              <Icon className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <h3 className="mt-4 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>

        <p className="mt-8 max-w-2xl text-base font-medium text-gray-900 dark:text-white">
          If it is sealed or packed one unit at a time, it can carry a VerifyChain code.
        </p>
      </div>
    </section>
  )
}
