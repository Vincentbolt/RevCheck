# RevCheck | Precision engineering quality review

2 January 2027 · India · Release branch `deployment/phase-2` · Baseline `e762f44`

## Scope and method

A new owner signed in through the real login form. Tests ran on isolated PostgreSQL 17 with Spring Boot, the React client, local registration and email verification disabled. No customer records, external mail or real payments were used. Browser interactions cover login, navigation, onboarding guidance, customer creation and invoice tax confirmation. Business assertions use the application API and read the resulting records back. The report distinguishes API tests from browser actions. The other four sectors received common-path regression coverage only.

The dominant usability problems were a long open navigation tree, a reassuring empty queue with no setup guidance, unrelated plan shortcuts, and a machining-heavy public story. The updated workspace opens Overview and Commercial by default. Other groups expand on demand. The active industry controls labels, the review prompt and report destination. Workflow links target permitted modules and do not imply that a particular order has completed a step. The public page keeps the existing hero, workflow and tour. Five selectable examples share the same space and show the quoted and requested terms, a product drawing and a manual review action. Examples illustrate decisions and do not claim automatic drawing interpretation.

## Scenario register

Severity refers to the consequence of a defect or outstanding risk. A dash means the case found no outstanding issue. The final status reflects the retest. Each numbered row is one business scenario, often with several assertions. These rows are separate from the count of automated test functions.

| ID | Module and scenario | Expected | Observed | Status | Bug or limitation | Severity | Fix or follow-up |
|---|---|---|---|---|---|---|---|
| 01 | Auth · register via API and log in through UI | Open the correct empty workspace | Owner signed in and saw Your first order | Passed | Previously no setup path | Medium | Added first-order guidance |
| 02 | Subscription · reviewer requests upgrade, owner selects Business | Deny reviewer and bill owner ₹6,750 monthly | 403 for reviewer, ₹6,750 billing record for owner | Passed | — | — | Keep server enforcement |
| 03 | Customers · submit blank form then valid name | Required error, then success and detail | Name error, Customer created notification and matching route ID | Passed | — | — | Retain both assertions |
| 04 | Customers · update and read | Edited name persists | GET returned Spindle Works Ltd | Passed | — | — | — |
| 05 | Customers · delete unused customer and try deleting linked customer | Allow only unused record | Deleted record returned 404, linked customer returned 409 | Passed | — | — | — |
| 06 | Organization boundary · second test organization reads customer | No record exposed | 404 | Passed | One resource sampled | — | Extend isolation tests to all exports |
| 07 | Quotation · send before approval, then submit, send and accept | Refuse early send and persist acceptance | 409 then CUSTOMER_ACCEPTED | Passed | No real delivery tested | — | Exercise mailbox in staging |
| 08 | Purchase order · zero quantity and valid order | Reject zero, calculate 100 × ₹95 | 400 and ₹9,500 respectively | Passed | — | — | — |
| 09 | Order approval · submit before and after verification | Require verification | 409 initially, APPROVED after review under default policy | Passed | No custom approval chain | — | See B1 |
| 10 | Verification · ₹100 quote vs ₹95 PO | Detect ₹500 difference | PRICE_VARIANCE and dashboard exposure both ₹500 | Passed | — | — | — |
| 11 | Findings · filter, resolve and repeat | Find the same ID, clear exposure, reject repeat | ID present, open exposure ₹0, repeat 409 | Passed | Resolution is not recovered revenue | — | Keep separate finance validation |
| 12 | Costing · negative quantity then two inspections at ₹150 | Reject invalid input, cost ₹300 | 400 then ₹300 | Passed | Negative costing previously accepted by service | High | Added server validation |
| 13 | Approval · premature customer decision and manual approval transition | Both denied | Both 409, valid review reached customer decision stage | Passed | Generic status action could bypass decision path | High | Dedicated decision operation only |
| 14 | Change management · waive first request | Retain waiver and exclude charge | COMMERCIALLY_WAIVED persisted | Passed | Waivers previously became rejections | High | Persist separate decision and history |
| 15 | Change management · approve second request | Show ₹500 unbilled and reject manual invoiced state | ₹500 on dashboard and 409 on shortcut | Passed | Manual state was independent of invoice | High | Derive state from billing |
| 16 | Invoice · attempted before approval, without tax, negative tax, reviewer | Refuse each invalid request | 409, 400, 400 and 403 respectively | Passed | Order shortcut omitted tax confirmation | High | Check order and tax on server and in order modal |
| 17 | Invoice UI · blank, negative then ₹1,800 tax | Disable invalid submit, include approved extras once | ₹9,500 + ₹500 + ₹1,800 = ₹11,800 and correct invoice URL | Passed | — | — | Validate tax externally for actual orders |
| 18 | Invoice reconciliation · repeat generation | Reject duplicate and match two lines | 409, two MATCHED lines, no outstanding approved extras | Passed | Full order could be billed repeatedly | High | Lock order and count remaining quantities |
| 19 | Collections · manual paid state, zero and excess payment | Reject all three | 409, 400 and 400 | Passed | Generic status could indicate payment without a receipt | High | Use recorded payments only |
| 20 | Collections · ₹4,000 payment, identical retry and changed retry | One receipt, partial status, altered replay rejected | One payment, PARTIALLY_PAID and 409 | Passed | — | — | Load-test concurrent callbacks separately |
| 21 | Settlement · pay remaining ₹7,800 then close | Invoice and charge paid, closure allowed | Paid amount ₹11,800, both PAID, change CLOSED | Passed | — | — | — |
| 22 | Reporting · reload dashboard and margin report | One order counted and report available | Order count 1 and report API 200 | Passed | Did not independently audit every report formula | — | Compare to accounting exports in pilot |
| 23 | Platform access · owner probes admin route and dashboard API | Hide link, redirect UI, deny API | Link absent, UI returned to dashboard and API returned 403 | Passed | Organization wildcard permission previously showed platform link | Medium | Require platform flag for link and route, preserve server role check |
| 24 | Navigation · expand menu and visit each owner link | Each route renders content, no main overflow | 22 routes visited at 390 and 1,440 px, dashboard also checked at 320 and 768 px | Passed | All groups used to be expanded | Medium | Open two primary groups initially |
| 25 | Reviewer · role visibility and mobile menu | Hide invoicing and new PO, allow order list | Three workflow links, no invoice or new PO action, order list opened at 390 px | Passed | Plan and role filtering differed across screens | Medium | Reuse entitlements for workflow actions |
| 26 | Browser diagnostics · both precision journeys | No page exceptions, console errors or HTTP error responses on page requests | Two Google Fonts errors initially, zero on final runs | Passed | External font requests failed | Low | Bundle licensed variable fonts with the app |
| 27 | Discounted billing · apply line and order discounts | ₹10,000 × 90% × 95% = ₹8,550 | PO and zero-tax invoice both ₹8,550. ₹85.50 net rate reconciled as MATCHED | Passed | Generated lines used the undiscounted unit price | High | Use the net rate for generation and matching. Stop automatic generation if rate rounding changes the full subtotal |
| 28 | Document handling · direct multipart upload twice | Detect duplicate content | Two HTTP 200 responses. Duplicate flag false then true | Passed | Text documents only | — | Test scanned originals with customer samples |
| 29 | Batch intake · invalid extension, two text documents, one simulated 503 | Reject unsupported input. Retry only failed item | Initially 0/2. After backend restart, 1/2 then 2/2 in three POSTs on four consecutive runs | Passed | Initial unexpected server error was not isolated | Medium | Retest on stable build and monitor upload errors. Do not treat cause as fixed |
| B1 | Multi-person policy · approval delegation | Separate assignment and approval history | No configured business approval matrix used | Blocked | Default approval flow tested only | High | Test named approvers, delegation, expiry and rejection in staging |
| B2 | External settlement · gateway and bank | Confirm actual settlement and reconciliation | Internal payment recording only | Blocked | No external transaction in isolated stack | High | Use merchant sandbox and independently reconcile settlements |
| B3 | Outbound delivery · email, ERP and webhook | Verify receipt at destination | No external destinations in test stack | Blocked | No delivery evidence | Medium | Use authorized staging accounts and test retries |
| B4 | Device coverage · Safari, Firefox and physical touch devices | Confirm layout and interaction | Chromium at responsive widths only | Blocked | No cross-engine or physical device evidence | Medium | Test particularly narrow iPhones, Android keyboards and touch targets |
| B5 | Document accuracy · real scanned customer documents | Confirm extracted quantities, tax and price against a labelled set | No representative labelled customer corpus used | Blocked | Text uploads do not establish OCR accuracy | High | Measure field accuracy and route uncertainty to human review |

## Results and limits

**29 executed business scenarios, 29 passed on retest, 0 still failing and 5 additional scenarios blocked.** No critical blocker remained in the tested path. Do not interpret these scenarios as full feature coverage. The server and front-end unit suites, browser test functions, repeat runs and the scenario register use different units and should not be added together.

- Successful backend package with 58 tests. TypeScript, Vite production build and 33 frontend tests passed.
- Precision owner navigation covered Dashboard, My Workspace, Purchase Orders, Customers, Products, Materials, Quotations, Document Intelligence, Discrepancies, Risk Overview, Change Requests, Revenue Recovery, Invoice Reconciliation, Approval Centre, Reports, Copilot, Notifications, Activity History, Integrations, Team & Roles, Business Rules and Organization Settings. This verified route rendering and main-container widths, not every action inside each module.
- Sixteen browser checks covered the industry explorer, public homepage, guided animation, video and five shared quote-to-verification flows with plan changes. Six production-preview checks covered the sector selector and pricing. Sector tests used separate disposable organizations and a 0.4% unit rate difference to check the different default tolerances.
- The new tests live in `frontend/e2e/precision.spec.ts` and `frontend/e2e/explorer.spec.ts`. Run the precision and sector suites only with `REVCHECK_LOCAL_QA=1`, loopback Vite on port 5173 and an isolated stack. Use `workspace.spec.ts -g "batch intake"` with the same local flag to exercise partial failure. That test intentionally returns one 503 from Playwright. Successful uploads go to the real local API.
- The release changes application behavior without a schema migration. Historical invoices and change states were not rewritten. Before broader rollout, reconcile previously issued invoices against discounted POs and check pre-existing paid or waived statuses against supporting records. Direct clients of order-based invoice generation must pass an explicit tax amount. Status-only clients must use the customer decision, invoice and payment operations.
- Priority next steps include custom policy testing, concurrent invoice requests, partial-quantity rounding, disabled accounts, every role and report export, load testing and a second deep sector pass. The cost-saving impact of issue detection should be confirmed with customer records. A resolved finding is not proof of cash recovery.

**Readiness** · Suitable for a supervised pilot of the tested workflow. Broader enterprise rollout requires the outstanding checks and an explanation or monitored resolution of the intermittent upload error.
