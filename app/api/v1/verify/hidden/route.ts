import type { NextRequest } from "next/server"
import { handleVerify, preflight } from "@/lib/api-request"

// POST /api/v1/verify/hidden: check a product's hidden code (inside a cap,
// lid, box flap or under a seal). The same endpoint as /api/v1/verify/cap,
// under a neutral name. See /developers.
export const POST = (req: NextRequest) => handleVerify(req, "cap")
export const OPTIONS = preflight
