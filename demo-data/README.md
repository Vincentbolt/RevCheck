# Demo data

All demo content is **fictional** and exists only to demonstrate RevCheck. It is not a customer list, revenue
statement or reference. Never present it as a commercial achievement.

## Organisations (seeded on first start when `DEMO_SEED=true`)

| Organisation | Currency | Industry | Notes |
|---|---|---|---|
| Ashoka Precision Works Pvt Ltd (`ashoka-precision`) | INR | Precision manufacturing | Primary demo: 40 quotations, 70+ orders, discrepancies, change requests, invoices, recovery scenarios, sample documents |
| Thames Fabrication Ltd (`thames-fabrication`) | GBP | Metal fabrication | Compact data set |
| Gulf Industrial Machinery LLC (`gulf-industrial`) | AED | Industrial machinery | Compact data set |
| Rheinwerk Elektronik GmbH (`rheinwerk-elektronik`) | EUR | Electrical components | Compact data set |
| Pacific Automotive Components Inc (`pacific-automotive`) | USD | Automotive components | Compact data set |

Sign-in: `<slug-with-dots>.<role>@revcheck.demo` / `RevCheck@Demo2026`
(for example `ashoka.precision.owner@revcheck.demo`, `ashoka.precision.sales.manager@revcheck.demo`,
`ashoka.precision.finance.manager@revcheck.demo`). Platform administrator: `admin@revcheck.demo` / `RevCheck@Admin2026`.

## Sample documents

`sample-documents/` contains generated PDFs, CSVs and an email text (purchase order, revised purchase order R1,
quotation, invoice, scanned PO, import files). The seeder generates them with PDFBox when `DEMO_GENERATE_SAMPLES=true`
and uploads them to the Ashoka organisation for the Document Intelligence Centre.

## Reset

Stop the backend, drop and recreate the database, delete `backend/data/documents`, start the backend: the schema is
re-created by Flyway and the demo data is seeded again through the real service layer.
