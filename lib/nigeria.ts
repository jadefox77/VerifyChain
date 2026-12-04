// Nigerian states used for distribution regions and batch target regions.
// The FCT is stored as "Abuja" so it lines up with the coordinates the
// fraud checks use for supply chain drift.
export const NIGERIAN_STATES: { value: string; label: string }[] = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa",
  "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo",
  "Ekiti", "Enugu", "Abuja", "Gombe", "Imo", "Jigawa",
  "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara",
  "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun",
  "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
].map((s) => ({ value: s, label: s === "Abuja" ? "FCT (Abuja)" : s }))

// Industries a company can choose at registration. Industry is free text in
// the database, so older values ("Beer", "Soft drinks"...) still display.
export const INDUSTRY_TYPES = [
  "Food and beverages",
  "Bottled water and drinks",
  "Alcoholic drinks",
  "Cosmetics, skincare and beauty",
  "Pharmaceutical and health products",
  "Household and personal care",
  "Agricultural and agro-processed products",
  "Fashion, clothing and footwear",
  "Electronics and accessories",
  "Industrial products and equipment",
  "Other",
]

// Accepted at registration so the business is not turned away, but these
// products are checked more than once (in the shop, at home, at resale), which
// needs a re-checkable verification mode VerifyChain does not have yet.
export const INDUSTRIES_AWAITING_RECHECK_MODE = [
  "Fashion, clothing and footwear",
  "Electronics and accessories",
  "Industrial products and equipment",
]
