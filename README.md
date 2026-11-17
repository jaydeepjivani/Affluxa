# AFFLUXA
**Affiliate Performance & Lead Distribution Platform**  
Tagline: **Connect. Track. Optimize. Grow.**

Working brand name only; trademark, company-name and domain availability are not verified.

## Start here
1. `docs/00_MASTER_PRODUCT_SPEC.md`
2. `docs/01_ARCHITECTURE.md`
3. `docs/02_ROADMAP.md`
4. `tracking/IMPLEMENTATION_TRACKER.md`
5. Use `prompts/Implementation.md`, `prompts/Review.md`, and `prompts/Closeout.md` for every task.

## Nine major modules
| ID | Module |
|---|---|
| M01 | Platform Foundation & System Configuration |
| M02 | Admin Management |
| M03 | Lead & Tracking Management |
| M04 | Dynamic Link Rotator |
| M05 | Affiliate Portal |
| M06 | WhatsApp Notification System |
| M07 | Invoice & Payment Management |
| M08 | Analytics, Reporting & Audit |
| M09 | Lead Ingestion API & CI4 Integration |

**Core rule:** Existing CI4 remains authoritative for lead submission, validation, buyer distribution and existing business rules. AFFLUXA receives events through a secure API and stores synchronized data in Supabase. CI4 lead acceptance must not depend on AFFLUXA availability.
