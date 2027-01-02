package com.revcheck.demo;

import com.revcheck.approvals.ApprovalService;
import com.revcheck.approvals.entity.ApprovalPolicy;
import com.revcheck.authentication.*;
import com.revcheck.authentication.entity.*;
import com.revcheck.changes.ChangeRequestService;
import com.revcheck.common.service.SequenceService;
import com.revcheck.customer.CustomerRepository;
import com.revcheck.customer.entity.Customer;
import com.revcheck.customer.entity.PricingAgreement;
import com.revcheck.customer.PricingAgreementRepository;
import com.revcheck.documents.DocumentService;
import com.revcheck.financial.BenefitService;
import com.revcheck.orders.PurchaseOrderService;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.organization.DepartmentRepository;
import com.revcheck.organization.entity.Department;
import com.revcheck.product.*;
import com.revcheck.product.entity.*;
import com.revcheck.quotation.QuotationService;
import com.revcheck.quotation.entity.Quotation;
import com.revcheck.recovery.InvoiceService;
import com.revcheck.recovery.entity.BenefitRecord;
import com.revcheck.recovery.BenefitRecordRepository;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.SubscriptionService;
import com.revcheck.verification.BusinessRuleService;
import com.revcheck.verification.VerificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Seeds isolated, clearly-labelled demonstration organizations with logically connected data.
 * Reuses the real services (quotation → order → verification → change request → invoice) so every
 * discrepancy, snapshot and approval in the demo is produced by the production code paths.
 * All names are fictional; demo organizations are flagged is_demo = true.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DemoDataSeeder implements ApplicationRunner {
    public static final String DEMO_PASSWORD = "RevCheck@Demo2026";
    private static final SecureRandom RND = new SecureRandom();
    static { RND.setSeed(42L); }

    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final MembershipRepository memberships;
    private final DepartmentRepository departments;
    private final PasswordEncoder encoder;
    private final SubscriptionService subscriptions;
    private final BusinessRuleService rules;
    private final ApprovalService approvals;
    private final MaterialRepository materials;
    private final ProductRepository products;
    private final ProductCustomerMappingRepository mappings;
    private final CustomerRepository customers;
    private final PricingAgreementRepository agreements;
    private final QuotationService quotations;
    private final PurchaseOrderService orders;
    private final VerificationService verification;
    private final ChangeRequestService changes;
    private final InvoiceService invoices;
    private final BenefitService benefits;
    private final BenefitRecordRepository benefitRecords;
    private final DocumentService documents;
    private final SequenceService sequences;
    private final com.revcheck.orders.PurchaseOrderRepository orderRepository;

    @Value("${revcheck.demo.seed:true}") boolean seedEnabled;
    @Value("${revcheck.demo.generate-samples:true}") boolean generateSamples;
    @Value("${revcheck.demo.samples-dir:../sample-documents}") String samplesDir;
    @Value("${revcheck.bootstrap.platform-admin-email:}") String adminEmail;
    @Value("${revcheck.bootstrap.platform-admin-password:}") String adminPassword;

    record OrgSpec(String name, String slug, String industry, String country, String currency, String tz, String city, int customers, int quotations, int verifiedOrders,
                   List<String[]> extraRoles) {}

    private static final List<OrgSpec> SPECS = List.of(
            new OrgSpec("Ashoka Precision Works Pvt Ltd", "ashoka-precision", "PRECISION_MANUFACTURING", "India", "INR", "Asia/Kolkata", "Coimbatore", 18, 40, 34,
                    List.of(new String[]{"SALES_MANAGER", "Meera Krishnan"}, new String[]{"ESTIMATION_ENGINEER", "Rahul Nair"}, new String[]{"PRODUCTION_MANAGER", "Vijay Kumar"},
                            new String[]{"QUALITY_ENGINEER", "Anjali Menon"}, new String[]{"FINANCE_MANAGER", "Suresh Babu"}, new String[]{"PROCUREMENT_MANAGER", "Deepak Raj"}, new String[]{"AUDITOR", "Lakshmi Narayanan"})),
            new OrgSpec("Thames Packaging (Demo)", "thames-packaging", "PACKAGING_MANUFACTURERS", "United Kingdom", "GBP", "Europe/London", "Sheffield", 6, 7, 5,
                    List.of(new String[]{"SALES_MANAGER", "Oliver Hughes"}, new String[]{"FINANCE_MANAGER", "Emily Carter"}, new String[]{"PRODUCTION_MANAGER", "James O'Neill"})),
            new OrgSpec("Gulf Textile Exports (Demo)", "gulf-textiles", "TEXTILE_EXPORTERS", "United Arab Emirates", "AED", "Asia/Dubai", "Sharjah", 5, 5, 4,
                    List.of(new String[]{"SALES_MANAGER", "Fatima Al Zaabi"}, new String[]{"QUALITY_ENGINEER", "Rohit Sharma"}, new String[]{"ESTIMATION_ENGINEER", "Arun Prasad"})),
            new OrgSpec("Rheinwerk Elektronik GmbH", "rheinwerk-elektronik", "ELECTRICAL_COMPONENTS", "Germany", "EUR", "Europe/Berlin", "Stuttgart", 4, 4, 3,
                    List.of(new String[]{"SALES_MANAGER", "Lena Hoffmann"}, new String[]{"FINANCE_MANAGER", "Markus Weber"}, new String[]{"REVIEWER", "Jonas Becker"})),
            new OrgSpec("Pacific Automotive Components Inc", "pacific-automotive", "AUTOMOTIVE_COMPONENTS", "United States", "USD", "America/Chicago", "Detroit", 3, 3, 2,
                    List.of(new String[]{"SALES_MANAGER", "Sarah Mitchell"}, new String[]{"PRODUCTION_MANAGER", "David Thompson"}, new String[]{"FINANCE_MANAGER", "Karen Lewis"}))
    );

    private final org.springframework.transaction.support.TransactionTemplate tx;

    @Value("${revcheck.bootstrap.enabled:false}") boolean bootstrapEnabled;

    @Override
    public void run(ApplicationArguments args) {
        if (bootstrapEnabled || (seedEnabled && !adminEmail.isBlank() && !adminPassword.isBlank())) {
            tx.executeWithoutResult(st -> bootstrapPlatformAdmin());
        }
        if (!seedEnabled) { log.info("Demo seed disabled"); return; }
        if (organizations.findBySlug("ashoka-precision").isPresent()) { log.info("Demo organizations already present — skipping seed"); return; }
        long start = System.currentTimeMillis();
        AtomicInteger totals = new AtomicInteger();
        for (int i = 0; i < SPECS.size(); i++) seedOrganization(SPECS.get(i), i == 0, totals);
        log.info("Demo data seeded in {} ms (organizations: {})", System.currentTimeMillis() - start, SPECS.size());
    }

    private void bootstrapPlatformAdmin() {
        var existing = users.findByEmailIgnoreCase(adminEmail);
        if (existing.isPresent()) {
            if (!existing.get().isPlatformAdmin()) throw new IllegalStateException("Administrator address already belongs to an ordinary account");
            return;
        }
        if (adminEmail.isBlank() || adminPassword.isBlank()) throw new IllegalStateException("Set platform administrator credentials");
        User admin = new User();
        admin.setEmail(adminEmail.toLowerCase());
        admin.setName("RevCheck Platform Admin");
        admin.setPasswordHash(encoder.encode(adminPassword));
        admin.setPlatformAdmin(true);
        admin.setEmailVerifiedAt(Instant.now());
        users.save(admin);
        log.info("Created platform administrator");
    }

    // ───────────────────────── Organization seeding (each unit commits independently) ─────────────────────────

    private record Ctx(OrgSpec spec, boolean primary, UUID orgId, UUID ownerId, Map<String, UUID> roleUsers, List<Material> mats, List<Product> prods, List<Customer> custs) {}

    private void seedOrganization(OrgSpec spec, boolean primary, AtomicInteger totals) {
        Ctx[] holder = new Ctx[1];
        tx.executeWithoutResult(st -> holder[0] = seedBase(spec, primary, totals));
        Ctx ctx = holder[0];
        seedBusiness(ctx);
    }

    private Ctx seedBase(OrgSpec spec, boolean primary, AtomicInteger totals) {
        Organization org = new Organization();
        org.setName(spec.name());
        org.setSlug(spec.slug());
        org.setIndustry(spec.industry());
        org.setCountry(spec.country());
        org.setCurrency(spec.currency());
        org.setTimezone(spec.tz());
        org.setDemo(true);
        org.setEmployeeCount(primary ? "51-200" : "11-50");
        org.setMonthlyOrderVolume(primary ? "200-500" : "20-100");
        org.setErpSoftware(primary ? "TallyPrime" : "Excel");
        org.setAccountingSoftware(primary ? "TallyPrime" : "QuickBooks");
        org.setOnboardingStep("DONE");
        org.setOnboardingCompletedAt(Instant.now());
        org.setDefaultProfitMarginPct(new BigDecimal(primary ? "18" : "20"));
        org.setSettings(new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode());
        organizations.saveAndFlush(org);
        subscriptions.ensureTrial(org);
        subscriptions.changePlan(org.getId(), primary ? "PROFESSIONAL" : "STARTER", "MONTHLY", null);
        UUID orgId = org.getId();

        User owner = newUser(spec.slug.replace('-', '.') + ".owner@revcheck.demo", primary ? "Arun Prakash" : "Owner " + spec.name(), false);
        Membership om = new Membership();
        om.setUserId(owner.getId()); om.setOrganizationId(orgId); om.setRole("OWNER"); om.setIsOwner(true);
        memberships.save(om);
        Map<String, UUID> dep = new HashMap<>();
        for (String d : List.of("SALES", "ENGINEERING", "QUALITY", "PRODUCTION", "FINANCE", "PROCUREMENT")) {
            Department dept = new Department();
            dept.setOrganizationId(orgId);
            dept.setCode(d); dept.setName(d.charAt(0) + d.substring(1).toLowerCase());
            departments.saveAndFlush(dept);
            dep.put(d, dept.getId());
        }
        Map<String, UUID> roleUsers = new HashMap<>();
        roleUsers.put("OWNER", owner.getId());
        Map<String, String> roleDept = Map.of("SALES_MANAGER", "SALES", "ESTIMATION_ENGINEER", "ENGINEERING", "PRODUCTION_MANAGER", "PRODUCTION", "QUALITY_ENGINEER", "QUALITY", "FINANCE_MANAGER", "FINANCE", "PROCUREMENT_MANAGER", "PROCUREMENT", "AUDITOR", "FINANCE", "REVIEWER", "SALES");
        for (String[] r : spec.extraRoles()) {
            User u = newUser(spec.slug.replace('-', '.') + "." + r[0].toLowerCase().replace('_', '.') + "@revcheck.demo", r[1], false);
            Membership m = new Membership();
            m.setUserId(u.getId()); m.setOrganizationId(orgId); m.setRole(r[0]); m.setDepartmentId(dep.get(roleDept.get(r[0])));
            memberships.save(m);
            roleUsers.put(r[0], u.getId());
            totals.incrementAndGet();
        }

        final List<Material>[] mats = new List[1];
        final List<Product>[] prods = new List[1];
        final List<Customer>[] custs = new List[1];
        asUser(orgId, owner.getId(), Role.OWNER, () -> {
            rules.applyIndustryTemplate(spec.industry());
            seedApprovalPolicies(spec);
            mats[0] = seedMaterials(primary ? 40 : 4, spec.industry());
            prods[0] = seedProducts(primary ? 70 : spec.customers() * 2, spec.industry(), mats[0]);
            custs[0] = seedCustomers(spec, Map.of());
            for (Customer c : custs[0]) for (int k = 0; k < Math.min(3, prods[0].size()); k++) {
                ProductCustomerMapping map = new ProductCustomerMapping();
                map.setProductId(prods[0].get(RND.nextInt(prods[0].size())).getId());
                map.setCustomerId(c.getId());
                map.setCustomerPartNumber(c.getCode() + "-P" + (100 + k));
                map.setCustomerDescription("Customer reference " + (100 + k));
                map.setCurrency(spec.currency());
                mappings.save(map);
            }
        });
        return new Ctx(spec, primary, orgId, owner.getId(), roleUsers, mats[0], prods[0], custs[0]);
    }

    private void seedBusiness(Ctx ctx) {
        OrgSpec spec = ctx.spec();
        List<UUID> quotationIds = new ArrayList<>();
        List<UUID> orderIds = new ArrayList<>();
        for (int i = 0; i < spec.quotations(); i++) {
            final int idx = i;
            runUnit("quotation " + i, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> {
                quotationIds.add(seedQuotation(ctx, idx));
            }));
        }
        int orderCount = ctx.primary() ? 64 : (spec.verifiedOrders() + 3);
        for (int i = 0; i < orderCount && !quotationIds.isEmpty(); i++) {
            final int idx = i;
            runUnit("order " + i, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> {
                UUID id = seedOrder(ctx, quotationIds.get(idx % quotationIds.size()), idx);
                if (id != null) orderIds.add(id);
            }));
        }
        int n = 0;
        for (UUID id : orderIds) {
            final int k = n++;
            runUnit("lifecycle " + k, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> {
                if (k % 7 == 0) { if ("PENDING".equals(orderRepository.findById(id).map(PurchaseOrder::getVerificationStatus).orElse("VERIFIED"))) verification.verify(id); orders.submitForApproval(id); }
                if (k % 4 == 1 && k < 32) seedRevision(ctx, id);
            }));
        }
        int crTarget = ctx.primary() ? 17 : 2;
        int invTarget = ctx.primary() ? 38 : 4;
        int made = 0;
        for (UUID id : orderIds) {
            if (made >= invTarget) break;
            PurchaseOrder po = orderRepository.findById(id).orElse(null);
            if (po == null) continue;
            if (!"VERIFIED".equals(po.getVerificationStatus()) || "UNDER_VERIFICATION".equals(po.getStatus())) continue;
            // Keep pending examples intact. Exercise the real routing and decisions for the invoice fixtures.
            if ("VERIFIED".equals(po.getStatus())) {
                runUnit("approve demo order " + id, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> {
                    orders.submitForApproval(id);
                    for (int step = 0; step < 3; step++) {
                        var next = approvals.flows("PENDING").stream()
                                .flatMap(f -> f.tasks().stream())
                                .filter(t -> id.equals(t.entityId()) && "PENDING".equals(t.status())).findFirst();
                        if (next.isEmpty()) break;
                        approvals.decide(next.get().id(), true, "Sample order reviewed for the invoice walkthrough");
                    }
                }));
            }
            var status = orderRepository.findById(id).map(PurchaseOrder::getStatus).orElse("");
            if (!Set.of("APPROVED", "IN_PRODUCTION", "COMPLETED").contains(status)) continue;
            final int k = made++;
            if (k < crTarget) {
                runUnit("change request " + k, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER,
                        () -> seedChangeRequest(ctx, id, k % 5)));
            }
            runUnit("invoice " + k, () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> seedInvoice(ctx, id, k)));
        }
        UUID finance = ctx.roleUsers().getOrDefault("FINANCE_MANAGER", ctx.ownerId());
        runUnit("benefits", () -> asUser(ctx.orgId(), finance, Role.FINANCE_MANAGER, () -> {
            BenefitRecord b1 = benefits.createManual(ctx.orgId(), "REVENUE_RECOVERED", new BigDecimal(ctx.primary() ? "1250000" : "48000"), null, "Additional charges invoiced and paid on approved change requests (demo)");
            BenefitRecord b2 = benefits.createManual(ctx.orgId(), "PROFIT_PROTECTED", new BigDecimal(ctx.primary() ? "2100000" : "95000"), null, "Price and quantity discrepancies corrected before acceptance (demo)");
            BenefitRecord b3 = benefits.createManual(ctx.orgId(), "HOURS_SAVED", null, new BigDecimal(ctx.primary() ? "640" : "75"), "Manual comparison effort avoided (demo)");
            benefits.createManual(ctx.orgId(), "PROFIT_PROTECTED", new BigDecimal(ctx.primary() ? "640000" : "22000"), null, "Awaiting finance verification (demo)");
            for (BenefitRecord b : List.of(b1, b2, b3)) if (b != null) benefits.decide(b.getId(), true, "DEMO-" + b.getId());
        }));
        if (ctx.primary()) {
            Path dir = generateSampleDocuments(ctx);
            if (dir != null) runUnit("documents", () -> asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> loadSampleDocuments(dir, ctx.custs())));
        }
        log.info("Seeded demo organization {} ({} orders, {} quotations)", spec.name(), orderIds.size(), quotationIds.size());
    }

    /** Runs one unit of work in its own transaction so a failed unit never poisons the others. */
    private void runUnit(String label, Runnable body) {
        try {
            tx.executeWithoutResult(st -> body.run());
        } catch (Exception ex) {
            log.warn("Demo seed unit '{}' skipped: {}", label, ex.getMessage());
        }
    }

    private UUID seedQuotation(Ctx ctx, int i) {
        OrgSpec spec = ctx.spec();
        Customer c = ctx.custs().get(i % ctx.custs().size());
        int lines = 1 + RND.nextInt(3);
        List<QuotationService.LineInput> ql = new ArrayList<>();
        for (int l = 0; l < lines; l++) {
            Product p = ctx.prods().get(RND.nextInt(ctx.prods().size()));
            BigDecimal qty = BigDecimal.valueOf(100 * (1 + RND.nextInt(40)));
            BigDecimal cost = QuotationService.productUnitCost(p);
            BigDecimal margin = new BigDecimal("18").add(BigDecimal.valueOf(RND.nextInt(20)));
            BigDecimal price = cost.multiply(BigDecimal.ONE.add(margin.divide(new BigDecimal("100")))).setScale(2, RoundingMode.HALF_UP);
            ql.add(new QuotationService.LineInput(p.getId(), p.getName(), p.getCode(), c.getCode() + "-P" + (100 + l), materialGrade(p), p.getDrawingNumber(), p.getDrawingRevision(), p.getTolerances(), p.getFinish(), null, qty, p.getUnit(), price, BigDecimal.ZERO, cost));
        }
        QuotationService.VersionInput vi = new QuotationService.VersionInput(spec.currency(), BigDecimal.ZERO, new BigDecimal("18"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, LocalDate.now().plusDays(30), 30, 45, spec.city() + " warehouse", "DAP " + spec.city(), "SELLER", "Standard packing", "Payment 30 days from invoice date. Prices valid for 30 days.", null, new BigDecimal("18"), ql);
        Quotation q = quotations.create(c.getId(), vi);
        quotations.submit(q.getId());
        quotations.send(q.getId());
        quotations.decide(q.getId(), true);
        return q.getId();
    }

    private UUID seedOrder(Ctx ctx, UUID quotationId, int i) {
        OrgSpec spec = ctx.spec();
        var qd = quotations.detail(quotationId);
        Quotation q = qd.quotation();
        Customer c = customers.findById(q.getCustomerId()).orElseThrow();
        List<PurchaseOrderService.LineInput> ol = new ArrayList<>();
        int scenario = i % 10;
        for (var ql : qd.lines()) {
            BigDecimal qty = ql.getQuantity(), price = ql.getUnitPrice(), disc = ql.getDiscountPct();
            String material = ql.getMaterialGrade(), rev = ql.getDrawingRevision(), finish = ql.getFinish();
            if (scenario == 1 && ol.isEmpty()) price = price.multiply(new BigDecimal("0.90")).setScale(2, RoundingMode.HALF_UP);
            if (scenario == 2 && ol.isEmpty()) qty = qty.multiply(new BigDecimal("0.8"));
            if (scenario == 3 && ol.isEmpty()) material = "SS316";
            if (scenario == 4 && ol.isEmpty()) rev = "V" + (1 + RND.nextInt(3));
            if (scenario == 5 && ol.isEmpty()) finish = "Hot-dip galvanised";
            if (scenario == 6 && ol.isEmpty()) disc = new BigDecimal("5");
            if (scenario == 7 && ql == qd.lines().get(0) && qd.lines().size() > 1) continue;
            ol.add(new PurchaseOrderService.LineInput(ql.getProductId(), ql.getDescription(), ql.getPartNumber(), ql.getCustomerPartNumber(), material, ql.getDrawingNumber(), rev, ql.getTolerances(), finish, qty, ql.getUnit(), price, disc, null, null, null, null, null, null, null, null));
        }
        if (scenario == 8 && !ctx.prods().isEmpty()) {
            Product extra = ctx.prods().get(RND.nextInt(ctx.prods().size()));
            ol.add(new PurchaseOrderService.LineInput(extra.getId(), extra.getName(), extra.getCode(), null, materialGrade(extra), extra.getDrawingNumber(), extra.getDrawingRevision(), null, null, BigDecimal.valueOf(250), extra.getUnit(), BigDecimal.valueOf(420), BigDecimal.ZERO, null, null, null, null, null, null, null, null));
        }
        Integer payment = scenario == 1 ? 90 : scenario == 4 ? 60 : 30;
        Integer delivery = scenario == 1 ? 30 : scenario == 5 ? 25 : 45;
        String packaging = scenario == 2 ? "Export-grade seaworthy packing on disposable pallets" : "Standard packing";
        PurchaseOrderService.OrderInput input = new PurchaseOrderService.OrderInput(c.getId(), "PO-" + spec.slug().substring(0, 3).toUpperCase() + "-" + (2026100 + i), null, spec.currency(), LocalDate.now().minusDays(RND.nextInt(60)), payment, null, delivery, spec.city() + " warehouse", scenario == 6 ? "FOB " + spec.city() : "DAP " + spec.city(), scenario == 6 ? "BUYER" : "SELLER", packaging, false, null, BigDecimal.ZERO, new BigDecimal("18"), q.getId(), ol);
        PurchaseOrder po = orders.create(input);
        if (i < spec.verifiedOrders()) verification.verify(po.getId());
        return po.getId();
    }

    private void seedRevision(Ctx ctx, UUID id) {
        var d = orders.detail(id);
        PurchaseOrder po = d.order();
        if (!"ORIGINAL".equals(po.getRevisionLabel())) return;
        List<PurchaseOrderService.LineInput> rl = d.lines().stream().map(l -> new PurchaseOrderService.LineInput(l.getProductId(), l.getDescription(), l.getPartNumber(), l.getCustomerPartNumber(), l.getMaterialGrade(), l.getDrawingNumber(), l.getDrawingRevision(), l.getTolerances(), l.getFinish(), l.getQuantity(), l.getUnit(), l.getUnitPrice().multiply(new BigDecimal("1.02")).setScale(2, RoundingMode.HALF_UP), l.getDiscountPct(), null, null, null, null, null, null, null, null)).toList();
        orders.create(new PurchaseOrderService.OrderInput(po.getCustomerId(), po.getNumber(), "R1", po.getCurrency(), po.getOrderDate(), po.getPaymentTermsDays(), po.getDeliveryDate(), po.getDeliveryDays(), po.getDeliveryLocation(), po.getIncoterms(), po.getFreightResponsibility(), po.getPackagingInstructions(), false, po.getNotes(), po.getDiscountPct(), po.getTaxPct(), po.getQuotationId(), rl));
    }

    private void seedChangeRequest(Ctx ctx, UUID id, int stage) {
        PurchaseOrder po = orders.require(id);
        orders.updateProduction(id, "IN_PROGRESS", BigDecimal.valueOf(35));
        List<ChangeRequestService.ItemInput> items = List.of(
                new ChangeRequestService.ItemInput("COATING", "Additional zinc-nickel coating on all units", BigDecimal.ONE, new BigDecimal("32000"), null),
                new ChangeRequestService.ItemInput("PACKAGING", "Revised export packaging with VCI bags", BigDecimal.ONE, new BigDecimal("18000"), null),
                new ChangeRequestService.ItemInput("INSPECTION", "Additional third-party inspection certificate", BigDecimal.ONE, new BigDecimal("22000"), null),
                new ChangeRequestService.ItemInput("CERTIFICATION", "EN 10204 3.1 material certificates", BigDecimal.ONE, new BigDecimal("13000"), null));
        var created = changes.create(new ChangeRequestService.CreateRequest(id, "Customer requested additional coating, packaging and certification", "Received by email on " + LocalDate.now().minusDays(3) + ": add coating, export packaging, inspection certificate and earlier delivery.", "CUSTOMER_EMAIL", null, items, "All units on " + po.getNumber(), true));
        changes.cost(created.getId(), new ChangeRequestService.Costing(items, null, "Please find the commercial proposal for the additional requirements."));
        if (stage >= 1) changes.transition(created.getId(), "PENDING_INTERNAL_APPROVAL", "Costing complete");
        if (stage >= 2) {
            var detail = changes.detail(created.getId());
            if ("PENDING_INTERNAL_APPROVAL".equals(detail.request().getStatus())) {
                var flows = approvals.flowsFor("CHANGE_REQUEST", created.getId());
                for (var f : flows) if ("PENDING".equals(f.getStatus())) approvals.flows(null).stream().filter(v -> v.id().equals(f.getId())).flatMap(v -> v.tasks().stream()).filter(t -> "PENDING".equals(t.status())).forEach(t -> { asUser(ctx.orgId(), ctx.ownerId(), Role.OWNER, () -> approvals.decide(t.id(), true, "Approved for demo")); });
            }
            var after = changes.detail(created.getId()).request().getStatus();
            if ("CUSTOMER_APPROVAL_PENDING".equals(after)) changes.customerDecision(created.getId(), new ChangeRequestService.Decision(true, "Approved by email — please proceed."));
        }
        if (stage == 4) changes.transition(created.getId(), "IMPLEMENTED", "Production completed the additional work");
    }

    private void seedInvoice(Ctx ctx, UUID id, int k) {
        PurchaseOrder po = orders.require(id);
        if (k % 5 == 0) orders.updateProduction(id, "IN_PROGRESS", BigDecimal.valueOf(20 + RND.nextInt(70)));
        else if (k % 4 == 3) orders.updateProduction(id, "COMPLETED", BigDecimal.valueOf(100));
        var inv = invoices.createFromOrder(id, po.getTotal().multiply(new BigDecimal("0.18")).setScale(2, RoundingMode.HALF_UP), k % 3 != 0);
        if (inv.balance().signum() <= 0) return;
        if (k % 4 == 0) invoices.recordPayment(inv.getId(), inv.balance(), "BANK_TRANSFER", "NEFT-" + (9000 + k));
        else if (k % 4 == 1) invoices.recordPayment(inv.getId(), inv.balance().multiply(new BigDecimal("0.5")).setScale(2, RoundingMode.HALF_UP), "BANK_TRANSFER", "NEFT-" + (9000 + k));
    }


    private void seedApprovalPolicies(OrgSpec spec) {
        BigDecimal threshold = switch (spec.currency()) { case "GBP" -> new BigDecimal("1000"); case "EUR" -> new BigDecimal("1200"); case "AED" -> new BigDecimal("4500"); case "USD" -> new BigDecimal("1300"); default -> new BigDecimal("100000"); };
        savePolicy("High-risk orders", "ORDER", "riskLevel", "IN", null, "CRITICAL,HIGH", List.of(step("SALES_MANAGER", 48), step("FINANCE_MANAGER", 24)));
        savePolicy("Margin below target", "ORDER", "marginPct", "LT", new BigDecimal("15"), null, List.of(step("FINANCE_MANAGER", 24)));
        savePolicy("Quotation margin below target", "QUOTATION", "marginPct", "LT", new BigDecimal("15"), null, List.of(step("SALES_MANAGER", 48)));
        savePolicy("Large additional costs", "CHANGE_REQUEST", "additionalCost", "GTE", threshold, null, List.of(step("SALES_MANAGER", 24), step("OWNER", 72)));
        savePolicy("Price variance over 5%", "ORDER", "priceVariancePct", "GT", new BigDecimal("5"), null, List.of(step("SALES_MANAGER", 24)));
        savePolicy("Material change", "ORDER", "materialChanged", "EQ", null, "true", List.of(step("ESTIMATION_ENGINEER", 48), step("QUALITY_ENGINEER", 24)));
        savePolicy("Drawing revision change", "ORDER", "drawingChanged", "EQ", null, "true", List.of(step("QUALITY_ENGINEER", 24)));
        savePolicy("Delivery reduction over 10 days", "ORDER", "deliveryReductionDays", "GT", new BigDecimal("10"), null, List.of(step("PRODUCTION_MANAGER", 24)));
    }

    private Map<String, Object> step(String role, int sla) { Map<String, Object> m = new LinkedHashMap<>(); m.put("role", role); m.put("slaHours", sla); return m; }

    private void savePolicy(String name, String entity, String field, String op, BigDecimal value, String text, List<Map<String, Object>> steps) {
        ApprovalPolicy p = new ApprovalPolicy();
        p.setName(name); p.setEntityType(entity); p.setConditionField(field); p.setConditionOp(op); p.setConditionValue(value); p.setConditionText(text);
        p.setSteps(new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(steps));
        approvals.savePolicy(p);
    }

    private List<Material> seedMaterials(int n, String industry) {
        String[] grades = {"SS304", "SS316", "SS316L", "EN19", "EN24", "EN8", "MS IS2062", "Al 6061", "Al 7075", "Brass CZ121", "Copper C110", "EN353", "SAE 4140", "20MnCr5", "SS410", "Ti-6Al-4V", "Duplex 2205", "ABS", "POM", "Nylon 6", "PP", "PC", "FR4", "CRCA", "GI", "HSLA", "EN9", "SS202", "Al 5083", "Al 6082", "Bronze", "EN31", "EN36", "SS431", "EN47", "IS 5986", "Al 6063", "Copper C101", "MS IS1079", "SAE 8620"};
        grades = switch (industry) {
            case "PACKAGING_MANUFACTURERS" -> new String[]{"Kraft 180 GSM", "FBB 300 GSM", "B flute", "Duplex board"};
            case "TEXTILE_EXPORTERS" -> new String[]{"Cotton 180 GSM", "Cotton 220 GSM", "Linen", "Cotton blend"};
            case "ELECTRICAL_COMPONENTS" -> new String[]{"Cu C110", "Al 6061", "XLPE", "Copper"};
            default -> grades;
        };
        List<Material> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            Material m = new Material();
            m.setCode("MAT-" + String.format("%03d", i + 1));
            m.setName(grades[i % grades.length] + (i >= grades.length ? " variant " + (i / grades.length + 1) : ""));
            m.setGrade(grades[i % grades.length]);
            m.setSpecification("Material: " + grades[i % grades.length]);
            m.setUnit(grades[i % grades.length].contains("Al") || grades[i % grades.length].startsWith("PP") ? "KG" : "KG");
            m.setStandardCost(BigDecimal.valueOf(120 + RND.nextInt(900)).setScale(2, RoundingMode.HALF_UP));
            materials.save(m);
            out.add(m);
        }
        return out;
    }

    private List<Product> seedProducts(int n, String industry, List<Material> mats) {
        String[] names = {"Flange DN50", "Shaft 25x200", "Mounting bracket", "Gear housing", "Spacer ring", "CNC turned pin", "Weldment frame", "Bearing block", "Shaft coupling", "Pump casing",
                "Valve body", "Heat sink", "Terminal block", "Connector plate", "Shaft sleeve", "Hub assembly", "Lever arm", "Spring seat", "Pivot pin", "Drive collar"};
        String[] finishes = {"Pickled", "Hot-dip galvanised", "Zinc-nickel plated", "Anodised", "Passivated", "Powder coated black", "Machined as-is"};
        names = switch (industry) {
            case "PACKAGING_MANUFACTURERS" -> new String[]{"Mailer", "Printed carton", "Shipping box", "Display sleeve"};
            case "TEXTILE_EXPORTERS" -> new String[]{"Crew neck tee", "Jersey top", "Woven shirt", "Polo shirt"};
            case "ELECTRICAL_COMPONENTS" -> new String[]{"Busbar", "Control panel", "Cable harness", "Terminal block"};
            case "AUTOMOTIVE_COMPONENTS" -> new String[]{"Drive gear", "Hub", "Brake pin", "Axle spacer"};
            default -> names;
        };
        List<Product> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            Product p = new Product();
            p.setCode("PRD-" + String.format("%04d", i + 1));
            String nm = names[i % names.length] + (i >= names.length ? " " + (i / names.length + 1) : "");
            p.setName(nm);
            p.setDescription("Manufactured component: " + nm);
            p.setCategory(industry.replace('_', ' '));
            p.setUnit("PCS");
            if (!mats.isEmpty()) p.setMaterialId(mats.get(i % mats.size()).getId());
            p.setStandardCost(BigDecimal.valueOf(180 + RND.nextInt(600)).setScale(2, RoundingMode.HALF_UP));
            p.setLabourCost(BigDecimal.valueOf(40 + RND.nextInt(160)).setScale(2, RoundingMode.HALF_UP));
            p.setMachineCost(BigDecimal.valueOf(30 + RND.nextInt(140)).setScale(2, RoundingMode.HALF_UP));
            p.setToolingCost(BigDecimal.valueOf(RND.nextInt(4) == 0 ? 25 : 0));
            p.setPackagingCost(BigDecimal.valueOf(5 + RND.nextInt(20)));
            p.setOverheadPct(new BigDecimal("12"));
            p.setDrawingNumber("DRG-" + String.format("%04d", 100 + i));
            p.setDrawingRevision("V" + (1 + RND.nextInt(3)));
            p.setSpecification("Material: " + (mats.isEmpty() ? "SS304" : mats.get(i % mats.size()).getGrade()));
            p.setTolerances(switch (industry) {
                case "TEXTILE_EXPORTERS" -> "Size chart ±1 cm";
                case "PACKAGING_MANUFACTURERS" -> "Die cut ±1 mm";
                default -> "±0.05 mm on critical dimensions";
            });
            p.setFinish(switch (industry) {
                case "TEXTILE_EXPORTERS" -> "Prewashed";
                case "PACKAGING_MANUFACTURERS" -> "Matte print";
                default -> finishes[i % finishes.length];
            });
            p.setMinOrderQty(BigDecimal.valueOf(50));
            products.save(p);
            out.add(p);
        }
        return out;
    }

    private List<Customer> seedCustomers(OrgSpec spec, Map<String, UUID> dep) {
        List<Customer> out = new ArrayList<>();
        for (int i = 0; i < spec.customers(); i++) {
            Customer c = new Customer();
            c.setCode("CUST-" + String.format("%03d", i + 1));
            String label = "Sample buyer " + spec.city() + " " + (i + 1);
            c.setName(label);
            c.setLegalName(label);
            c.setEmail("buyer-" + (i+1) + "@" + spec.slug() + ".example");
            c.setBillingAddress(new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode().put("line1", (12 + i) + " Industrial Estate Road").put("city", spec.city()).put("country", spec.country()));
            c.setShippingAddress(new com.fasterxml.jackson.databind.ObjectMapper().createObjectNode().put("line1", "Stores, Gate " + (1 + i % 4)).put("city", spec.city()).put("country", spec.country()));
            c.setCurrency(spec.currency());
            c.setPaymentTermsDays(30 + (i % 4) * 15);
            c.setNotes("Demo customer record");
            customers.save(c);
            for (int k = 0; k < 2; k++) {
                PricingAgreement a = new PricingAgreement();
                a.setCustomerId(c.getId());
                a.setAgreementNumber("PA-" + c.getCode() + "-" + k);
                a.setPrice(BigDecimal.valueOf(150 + k * 40));
                a.setCurrency(spec.currency());
                a.setMinQty(k == 0 ? BigDecimal.ONE : new BigDecimal("1000"));
                a.setDiscountPct(BigDecimal.valueOf(k));
                a.setPaymentTermsDays(30);
                a.setValidFrom(LocalDate.now().minusDays(90));
                a.setValidTo(LocalDate.now().plusDays(180));
                a.setNotes("Quantity-break pricing agreed in annual contract (demo)");
                agreements.save(a);
            }
            out.add(c);
        }
        return out;
    }

    private User newUser(String email, String name, boolean platformAdmin) {
        User u = new User();
        u.setEmail(email.toLowerCase());
        u.setName(name);
        u.setPasswordHash(encoder.encode(DEMO_PASSWORD));
        u.setEmailVerifiedAt(Instant.now());
        u.setPlatformAdmin(platformAdmin);
        users.save(u);
        return u;
    }

    private static String materialGrade(Product p) { return p.getSpecification() == null || !p.getSpecification().startsWith("Material:") ? null : p.getSpecification().substring(9).trim(); }

    /** Runs a block as a specific organization user so the real services record audit trails and notifications. */
    private void asUser(UUID orgId, UUID userId, Role role, Runnable body) {
        UserPrincipal p = new UserPrincipal(userId, orgId, role, null, null, true);
        var auth = new UsernamePasswordAuthenticationToken(p, "seed", p.authorities().stream().map(a -> new SimpleGrantedAuthority(a.getAuthority())).toList());
        SecurityContextHolder.getContext().setAuthentication(auth);
        com.revcheck.common.context.TenantContext.set(orgId);
        try { body.run(); } finally { SecurityContextHolder.clearContext(); com.revcheck.common.context.TenantContext.clear(); }
    }

    // ───────────────────────── Sample documents ─────────────────────────

    /** Writes realistic fictional PDFs (quotations, purchase orders, revised POs, invoices) into sample-documents/. */
    private Path generateSampleDocuments(Ctx ctx) {
        OrgSpec spec = ctx.spec();
        List<Customer> custs = ctx.custs();
        List<Product> prods = ctx.prods();
        if (!generateSamples) return null;
        try {
            Path dir = Paths.get(samplesDir).toAbsolutePath().normalize();
            Files.createDirectories(dir);
            Customer c = custs.get(0);
            // The acceptance-test scenario from the product specification
            writePdf(dir.resolve("Ashoka_QT-2026-000042_quotation.pdf"), List.of("QUOTATION", "Quotation Number: QT-2026-000042", "Quotation Date: 02-Jan-2026", "Currency: INR", "Payment Terms: 30 days", "Delivery: Within 45 days", "Delivery Location: Coimbatore warehouse", "Incoterms: DAP Coimbatore", "Freight: Seller", "Packaging: Standard packing", "Customer: Tata Motors Auxiliary Unit", "Valid Until: 01-Feb-2026", "",
                    "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0001  Precision flange DN50 SS304                   10000     PCS  150.00      SS304     DRG-0101     V3   Pickled", "", "Subtotal: 1500000.00", "GST 18%: 270000.00", "Total: 1770000.00"));
            writePdf(dir.resolve("Tata_PO-ASH-2026107_purchase-order.pdf"), List.of("PURCHASE ORDER", "PO Number: PO-ASH-2026107", "PO Date: 12-Jan-2026", "Currency: INR", "Payment Terms: 90 days", "Delivery: Within 30 days", "Delivery Location: Coimbatore warehouse", "Incoterms: DAP Coimbatore", "Freight: Seller", "Packaging: Export-grade seaworthy packing on disposable pallets", "Customer: Tata Motors Auxiliary Unit", "Customer Reference: TMAU-PO-8841", "",
                    "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0001  Precision flange DN50 SS304                   10000     PCS  135.00      SS316     DRG-0101     V4   Pickled", "", "Subtotal: 1350000.00", "GST 18%: 243000.00", "Total: 1593000.00"));
            writePdf(dir.resolve("Tata_PO-ASH-2026107_revised-R1.pdf"), List.of("REVISED PURCHASE ORDER", "PO Number: PO-ASH-2026107", "Revision: R1", "PO Date: 20-Jan-2026", "Currency: INR", "Payment Terms: 60 days", "Delivery: Within 40 days", "Delivery Location: Coimbatore warehouse", "Incoterms: DAP Coimbatore", "Freight: Seller", "Packaging: Export-grade seaworthy packing on disposable pallets", "Customer: Tata Motors Auxiliary Unit", "",
                    "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0001  Precision flange DN50 SS304                   10000     PCS  148.00      SS304     DRG-0101     V4   Pickled", "2  PRD-0002  Shaft 25x200                                   500       PCS  420.00      EN19      DRG-0102     V2   Machined as-is", "", "Subtotal: 1510000.00", "GST 18%: 271800.00", "Total: 1781800.00"));
            writePdf(dir.resolve("Ashoka_INV-2026-000038_invoice.pdf"), List.of("INVOICE", "Invoice Number: INV-2026-000038", "Invoice Date: 15-Mar-2026", "Currency: INR", "Payment Terms: 30 days", "Customer: Tata Motors Auxiliary Unit", "", "Line  Part Number  Description                                     Qty       Unit  Unit Price  Amount", "1  PRD-0001  Precision flange DN50 SS304                   10000     PCS  150.00      1500000.00", "2  PRD-0002  Shaft 25x200                                   500       PCS  420.00      210000.00", "", "Subtotal: 1710000.00", "GST 18%: 307800.00", "Total: 2017800.00"));
            writePdf(dir.resolve("Tata_customer-amendment-email.txt"), List.of("From: purchase@tatamotorsauxiliary.example", "Subject: PO-ASH-2026107 - Additional requirements", "Customer: Tata Motors Auxiliary Unit", "PO Number: PO-ASH-2026107", "Date: 18-Jan-2026", "", "Dear Arun, please add the following to the above order:", "- Additional zinc-nickel coating on all units", "- Export-grade packaging with VCI bags", "- Third-party inspection certificate before dispatch", "- Delivery brought forward by 10 days", "Kindly confirm the commercial impact. Regards, Procurement Team"));
            writeCsv(dir.resolve("Ashoka_products_import.csv"), "code,name,category,unit,standard_cost,labour_cost,machine_cost,drawing_number,drawing_revision,material_grade\n" +
                    "PRD-9001,Connector plate,Sheet metal,PCS,210.50,95.00,60.00,DRG-9001,V1,CRCA\nPRD-9002,Torque tube,Weldments,PCS,340.00,140.00,80.00,DRG-9002,V3,EN19\nPRD-9003,Sensor bracket,Machined components,PCS,95.25,45.00,30.00,DRG-9003,V2,Al 6061\n");
            writeCsv(dir.resolve("Ashoka_customers_import.csv"), "code,name,email,currency\nCUST-9001,Demo Automotive Supplier,purchase@demoauto.example,INR\nCUST-9002,Demo Industrial Buyer,buying@demoindustrial.example,USD\n");
            writePdf(dir.resolve("Bharat_PO-ASH-2026142_scanned.pdf"), List.of("PURCHASE ORDER", "PO Number: PO-ASH-2026142", "PO Date: 20-Feb-2026", "Currency: INR", "Payment Terms: 45 days", "Delivery: Within 30 days", "Customer: Bharat Forge Limited", "", "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0003  Mounting bracket                               2500      PCS  98.50       SS304     DRG-0103     V1   Pickled"));
            // A second quotation/PO pair with several lines for the comparison workspace
            Customer c2 = custs.size() > 1 ? custs.get(1) : c;
            writePdf(dir.resolve("Ashoka_QT-2026-000057_quotation.pdf"), List.of("QUOTATION", "Quotation Number: QT-2026-000057", "Quotation Date: 10-Feb-2026", "Currency: INR", "Payment Terms: 30 days", "Delivery: Within 45 days", "Delivery Location: Coimbatore warehouse", "Incoterms: DAP Coimbatore", "Freight: Seller", "Packaging: Standard packing", "Customer: " + c2.getName(), "Valid Until: 12-Mar-2026", "",
                    "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0001  Precision flange DN50 SS304                   5000      PCS  150.00      SS304     DRG-0101     V3   Pickled", "2  PRD-0002  Shaft 25x200                                   500       PCS  420.00      EN19      DRG-0102     V2   Machined as-is", "3  PRD-0003  Mounting bracket                               2500      PCS  98.50       SS304     DRG-0103     V1   Pickled", "", "Subtotal: 1206250.00", "GST 18%: 217125.00", "Total: 1423375.00"));
            writePdf(dir.resolve(c2.getName().replaceAll("[^A-Za-z0-9]+", "") + "_PO-ASH-2026158_purchase-order.pdf"), List.of("PURCHASE ORDER", "PO Number: PO-ASH-2026158", "PO Date: 25-Feb-2026", "Currency: INR", "Payment Terms: 60 days", "Delivery: Within 30 days", "Delivery Location: Chennai warehouse", "Incoterms: FOB Chennai", "Freight: Buyer", "Packaging: Export-grade seaworthy packing on disposable pallets", "Customer: " + c2.getName(), "",
                    "Line  Part Number  Description                                     Qty       Unit  Unit Price  Material  Drawing      Rev  Finish", "1  PRD-0001  Precision flange DN50 SS304                   5000      PCS  142.00      SS304     DRG-0101     V4   Pickled", "2  PRD-0002  Shaft 25x200                                   400       PCS  420.00      EN19      DRG-0102     V2   Machined as-is", "3  PRD-0003  Mounting bracket                               2500      PCS  98.50       SS316     DRG-0103     V1   Pickled", "4  PRD-0004  Gear housing                                      20      PCS  2600.00     SS304     DRG-0104     V1   Machined as-is", "", "Subtotal: 1229000.00", "GST 18%: 221220.00", "Total: 1450220.00"));
            return dir;
        } catch (Exception e) {
            log.warn("Sample document generation failed: {}", e.getMessage());
            return null;
        }
    }

    private void loadSampleDocuments(Path dir, List<Customer> custs) {
        if (dir == null || !Files.isDirectory(dir)) return;
        Customer c = custs.get(0);
        try (var stream = Files.list(dir)) {
            for (Path p : stream.filter(x -> x.getFileName().toString().startsWith("Ashoka_") || x.getFileName().toString().startsWith("Tata_")).toList()) {
                byte[] bytes = Files.readAllBytes(p);
                String name = p.getFileName().toString();
                String category = name.contains("purchase-order") ? "PURCHASE_ORDER" : name.contains("revised") ? "REVISED_PURCHASE_ORDER" : name.contains("quotation") ? "QUOTATION" : name.contains("invoice") ? "INVOICE" : name.contains("amendment") ? "CUSTOMER_AMENDMENT" : null;
                try {
                    documents.upload(new InMemoryFile(name, bytes, contentTypeFor(name)), category, name.replace('_', ' ').replace(".pdf", "").replace(".txt", ""), c.getId(), null, null);
                } catch (Exception ex) {
                    log.debug("Sample document {} not loaded: {}", name, ex.getMessage());
                }
            }
        } catch (Exception e) {
            log.warn("Could not load sample documents: {}", e.getMessage());
        }
    }

    private void writePdf(Path path, List<String> lines) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var page = new org.apache.pdfbox.pdmodel.PDPage(PDRectangle.A4);
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                var font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
                var bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
                float y = 780;
                for (String line : lines) {
                    if (line.isBlank()) { y -= 14; continue; }
                    boolean heading = line.equals(lines.get(0));
                    String[] cells = line.split("\\s{2,}");
                    if (cells.length > 3 && !line.startsWith("Subtotal") && !line.startsWith("GST") && !line.startsWith("Total")) {
                        float x = 50;
                        float[] widths = {0, 90, 260, 330, 380, 440, 520, 590, 640, 690};
                        for (int i = 0; i < cells.length && i < widths.length; i++) { cs.beginText(); cs.setFont(cells[0].equals("Line") ? bold : font, 10); cs.newLineAtOffset(x + widths[i], y); cs.showText(cells[i]); cs.endText(); }
                    } else {
                        cs.beginText(); cs.setFont(heading ? bold : font, heading ? 16 : 10); cs.newLineAtOffset(50, y); cs.showText(line); cs.endText();
                    }
                    y -= 20;
                }
                cs.beginText(); cs.setFont(font, 8); cs.newLineAtOffset(50, 40); cs.showText("Fictional sample document generated for the RevCheck demonstration. Not a real commercial document."); cs.endText();
            }
            doc.save(out);
            Files.write(path, out.toByteArray());
        }
    }

    private void writeCsv(Path path, String content) throws Exception { Files.writeString(path, content); }

    /** Minimal MultipartFile implementation for in-memory uploads. */
    record InMemoryFile(String name, byte[] bytes, String contentType) implements MultipartFile {
        public String getName() { return "file"; }
        public String getOriginalFilename() { return name; }
        public String getContentType() { return contentType; }
        public boolean isEmpty() { return bytes.length == 0; }
        public long getSize() { return bytes.length; }
        public byte[] getBytes() { return bytes; }
        public java.io.InputStream getInputStream() { return new java.io.ByteArrayInputStream(bytes); }
        public void transferTo(java.io.File dest) throws java.io.IOException { Files.write(dest.toPath(), bytes); }
    }

    private static String contentTypeFor(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".txt") || n.endsWith(".eml")) return "text/plain";
        if (n.endsWith(".csv")) return "text/csv";
        if (n.endsWith(".xlsx") || n.endsWith(".xls")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (n.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        return "application/pdf";
    }
}
