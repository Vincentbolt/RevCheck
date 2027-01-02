package com.revcheck.verification;

import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.orders.entity.PurchaseOrderLine;
import com.revcheck.quotation.entity.QuotationLine;
import com.revcheck.quotation.entity.QuotationVersion;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Rule-driven verification: every finding carries expected/received values and a typed impact. */
class VerificationEngineTest {

    private static QuotationVersion quotation(int paymentDays, int deliveryDays) {
        QuotationVersion v = new QuotationVersion();
        v.setStatus("CUSTOMER_ACCEPTED");
        v.setCurrency("INR");
        v.setPaymentTermsDays(paymentDays);
        v.setDeliveryDays(deliveryDays);
        v.setValidUntil(LocalDate.now().plusDays(30));
        v.setSubtotal(new BigDecimal("587112.00"));
        v.setTotal(new BigDecimal("692792.16"));
        return v;
    }

    private static QuotationLine qLine(String id, String desc, String qty, String price, String material) {
        QuotationLine l = new QuotationLine();
        l.setId(UUID.fromString(id));
        l.setDescription(desc);
        l.setPartNumber("PN-" + desc.toUpperCase().charAt(0));
        l.setQuantity(new BigDecimal(qty));
        l.setUnitPrice(new BigDecimal(price));
        l.setUnit("PCS");
        l.setMaterialGrade(material);
        l.setLineTotal(new BigDecimal(qty).multiply(new BigDecimal(price)));
        return l;
    }

    private static PurchaseOrder order(int paymentDays, int deliveryDays, String subtotal) {
        PurchaseOrder o = new PurchaseOrder();
        o.setNumber("PO-1");
        o.setCurrency("INR");
        o.setStatus("RECEIVED");
        o.setPaymentTermsDays(paymentDays);
        o.setDeliveryDays(deliveryDays);
        o.setSubtotal(new BigDecimal(subtotal));
        o.setTotal(new BigDecimal(subtotal));
        return o;
    }

    private static PurchaseOrderLine poLine(String id, String desc, String qty, String price, String material) {
        PurchaseOrderLine l = new PurchaseOrderLine();
        l.setId(UUID.fromString(id));
        l.setDescription(desc);
        l.setPartNumber("PN-" + desc.toUpperCase().charAt(0));
        l.setQuantity(new BigDecimal(qty));
        l.setUnitPrice(new BigDecimal(price));
        l.setUnit("PCS");
        l.setMaterialGrade(material);
        l.setLineTotal(new BigDecimal(qty).multiply(new BigDecimal(price)));
        return l;
    }

    private static VerificationEngine.Input input(QuotationVersion q, List<QuotationLine> ql, PurchaseOrder o, List<PurchaseOrderLine> pl) {
        List<Map.Entry<LineMatcher.Candidate, QuotationLine>> qc = new ArrayList<>();
        for (QuotationLine l : ql) qc.add(new AbstractMap.SimpleEntry<>(new LineMatcher.Candidate(null, l.getPartNumber(), null, l.getDescription()), l));
        List<Map.Entry<LineMatcher.Candidate, PurchaseOrderLine>> rc = new ArrayList<>();
        for (PurchaseOrderLine l : pl) rc.add(new AbstractMap.SimpleEntry<>(new LineMatcher.Candidate(null, l.getPartNumber(), null, l.getDescription()), l));
        return new VerificationEngine.Input(q, ql, o, pl, Map.of(), Map.of(), Map.of(), Map.of(), new BigDecimal("18.00"), Map.of(), LineMatcher.match(qc, rc));
    }

    @Test
    @DisplayName("A lower unit price is a critical commercial finding with a calculated exposure")
    void priceVariance() {
        List<VerificationEngine.Finding> findings = VerificationEngine.run(input(
                quotation(30, 45), List.of(qLine("00000000-0000-0000-0000-000000000001", "Lever arm", "600", "978.52", "SS316")),
                order(30, 45, "525612.00"), List.of(poLine("00000000-0000-0000-0000-000000000011", "Lever arm", "600", "876.02", "SS316"))));
        VerificationEngine.Finding price = findings.stream().filter(f -> f.fieldName().equals("unitPrice")).findFirst().orElseThrow(() -> new AssertionError("unitPrice finding missing: " + findings));
        assertEquals("COMMERCIAL", price.category());
        assertEquals("CRITICAL", price.severity());
        assertEquals("CALCULATED", price.impactType());
        assertEquals(new BigDecimal("978.52"), new BigDecimal(price.expected()));
        assertEquals(new BigDecimal("876.02"), new BigDecimal(price.received()));
        assertEquals(new BigDecimal("61500.00"), price.financialImpact(), "600 × (978.52 − 876.02)");
        assertEquals("SALES_MANAGER", price.approverRole());
        assertNotNull(price.recommendedAction());
        assertEquals(UUID.fromString("00000000-0000-0000-0000-000000000001"), price.quotationLineId());
    }

    @Test
    @DisplayName("Longer payment terms and shorter delivery are reported without invented financing cost")
    void termsChange() {
        List<VerificationEngine.Finding> findings = VerificationEngine.run(input(
                quotation(30, 45), List.of(qLine("00000000-0000-0000-0000-000000000001", "Lever arm", "600", "978.52", "SS316")),
                order(90, 30, "587112.00"), List.of(poLine("00000000-0000-0000-0000-000000000011", "Lever arm", "600", "978.52", "SS316"))));
        VerificationEngine.Finding payment = findings.stream().filter(f -> f.fieldName().equals("paymentTermsDays")).findFirst().orElseThrow();
        assertEquals("30", payment.expected());
        assertEquals("90", payment.received());
        assertNotEquals("CALCULATED", payment.impactType(), "financing cost is not calculated without an input rate");
        VerificationEngine.Finding delivery = findings.stream().filter(f -> f.fieldName().equals("deliveryDays")).findFirst().orElseThrow();
        assertEquals("HIGH", delivery.severity());
        assertTrue(findings.stream().noneMatch(f -> f.financialImpact() != null && f.financialImpact().signum() > 0), "no monetary impact is invented for term changes");
    }

    @Test
    @DisplayName("Technical changes (material grade) are critical and routed to engineering")
    void technicalChange() {
        List<VerificationEngine.Finding> findings = VerificationEngine.run(input(
                quotation(30, 45), List.of(qLine("00000000-0000-0000-0000-000000000001", "Lever arm", "600", "978.52", "DUPLEX 2205")),
                order(30, 45, "587112.00"), List.of(poLine("00000000-0000-0000-0000-000000000011", "Lever arm", "600", "978.52", "SS316"))));
        VerificationEngine.Finding material = findings.stream().filter(f -> f.fieldName().equals("materialGrade")).findFirst().orElseThrow();
        assertEquals("TECHNICAL", material.category());
        assertEquals("CRITICAL", material.severity());
        assertEquals("ENGINEERING", material.departmentCode());
    }

    @Test
    @DisplayName("Unquoted lines and missing quoted lines are both reported with their line totals")
    void lineCoverage() {
        List<VerificationEngine.Finding> findings = VerificationEngine.run(input(
                quotation(30, 45), List.of(
                        qLine("00000000-0000-0000-0000-000000000001", "Lever arm", "600", "978.52", "SS316"),
                        qLine("00000000-0000-0000-0000-000000000002", "Bracket", "100", "500.00", "SS304")),
                order(30, 45, "587112.00"), List.of(
                        poLine("00000000-0000-0000-0000-000000000011", "Lever arm", "600", "978.52", "SS316"),
                        poLine("00000000-0000-0000-0000-000000000012", "Painted enclosure", "5", "20000.00", null))));
        VerificationEngine.Finding missing = findings.stream().filter(f -> f.ruleCode().equals("MISSING_QUOTED_LINE")).findFirst().orElseThrow();
        assertEquals(new BigDecimal("50000.00"), missing.financialImpact());
        VerificationEngine.Finding extra = findings.stream().filter(f -> f.ruleCode().equals("EXTRA_UNQUOTED_LINE")).findFirst().orElseThrow();
        assertEquals("HIGH", extra.severity());
        assertEquals("REQUIRES_CONFIRMATION", extra.impactType(), "unpriced work needs a price before it can be calculated");
    }

    @Test
    @DisplayName("An identical order produces no findings")
    void cleanOrder() {
        List<VerificationEngine.Finding> findings = VerificationEngine.run(input(
                quotation(30, 45), List.of(qLine("00000000-0000-0000-0000-000000000001", "Lever arm", "600", "978.52", "SS316")),
                order(30, 45, "587112.00"), List.of(poLine("00000000-0000-0000-0000-000000000011", "Lever arm", "600", "978.52", "SS316"))));
        assertTrue(findings.isEmpty(), () -> "unexpected findings: " + findings.stream().map(VerificationEngine.Finding::ruleCode).toList());
    }

    @Test
    @DisplayName("Without a quotation nothing is compared")
    void noQuotation() {
        assertTrue(VerificationEngine.run(new VerificationEngine.Input(null, List.of(), order(30, 45, "1"), List.of(), Map.of(), Map.of(), Map.of(), Map.of(), BigDecimal.ZERO, Map.of(), List.of())).isEmpty());
    }

    @Test void commercialSafety() {
        QuotationLine q = qLine(UUID.randomUUID().toString(), "Cable", "1", "20000", "Cu");
        PurchaseOrderLine p = poLine(UUID.randomUUID().toString(), "Cable", "1000", "20", "Cu");
        q.setUnit("KM"); p.setUnit("M");
        var in = input(quotation(30,45), List.of(q), order(30,45,"20000"),List.of(p));
        assertTrue(VerificationEngine.run(in).isEmpty());
        q.setUnit("BOX"); p.setUnit("PCS");
        var uncertain = VerificationEngine.run(in);
        assertTrue(uncertain.stream().anyMatch(f -> f.ruleCode().equals("UNIT_MISMATCH")));
        assertTrue(uncertain.stream().allMatch(f -> f.financialImpact().signum()==0));
        q.setDrawingRevision("A"); p.setMaterialGrade(null);
        assertEquals(2, VerificationEngine.run(in).stream().filter(f -> f.ruleCode().equals("SPEC_OMITTED")).count());
    }

    @Test void customerPackMustMatchAndDivideExactly() {
        var q=qLine(UUID.randomUUID().toString(),"Cable","1","20000","Cu");
        q.setUnit("BOX");
        var p=poLine(UUID.randomUUID().toString(),"Cable","1000","20","Cu");
        var in=input(quotation(30,45),List.of(q),order(30,45,"20000"),List.of(p));
        var pack=new com.revcheck.common.PackSizes.Pack(1000,"Spec A");
        assertTrue(VerificationEngine.run(in,Map.of("PN-C",pack)).isEmpty());
        assertFalse(VerificationEngine.run(in,Map.of("PN-D",pack)).isEmpty());
        assertTrue(VerificationEngine.run(in,Map.of("PN-C",new com.revcheck.common.PackSizes.Pack(3,"Spec B")))
                .stream().anyMatch(f->f.ruleCode().equals("UNIT_MISMATCH")));
    }

    @Test void splitMustBeConfirmed() {
        var q = qLine(UUID.randomUUID().toString(),"Part","100","100","Cu");
        var a = poLine(UUID.randomUUID().toString(),"Part","60","100","Cu");
        var b = poLine(UUID.randomUUID().toString(),"Part","40","100","Cu");
        var results = VerificationEngine.run(input(quotation(30,45),List.of(q),order(30,45,"10000"),List.of(a,b)));
        assertTrue(results.stream().anyMatch(f -> f.ruleCode().equals("RELEASE_REVIEW")));
        assertTrue(results.stream().allMatch(f -> f.financialImpact().signum()==0));
    }

    @Test void onlyExactSameRevisionSplitsConsolidate() {
        var q=qLine(UUID.randomUUID().toString(),"Part","100","100","Cu");
        var a=poLine(UUID.randomUUID().toString(),"Part","60","100","Cu");
        var b=poLine(UUID.randomUUID().toString(),"Part","40","100","Cu");
        q.setDrawingRevision("A"); a.setDrawingRevision("A"); b.setDrawingRevision("A");
        var in=input(quotation(30,45),List.of(q),order(30,45,"10000"),List.of(a,b));
        assertTrue(VerificationEngine.run(in).isEmpty());
        b.setDrawingRevision("B");
        assertTrue(VerificationEngine.run(in).stream().anyMatch(f->f.ruleCode().equals("RELEASE_REVIEW")));
    }

    @Test void largeRunTriggersAbsoluteThresholdBelowPercentageTolerance() {
        var in = input(quotation(30, 45),
                List.of(qLine(UUID.randomUUID().toString(), "Carton", "20000", "5", "Kraft")),
                order(30, 45, "99200"), List.of(poLine(UUID.randomUUID().toString(), "Carton", "20000", "4.96", "Kraft")));
        var rule = new com.revcheck.verification.entity.BusinessRule();
        rule.setActive(true);
        rule.setTolerancePct(BigDecimal.ONE);
        rule.setThresholdValue(new BigDecimal("800"));
        var configured = new VerificationEngine.Input(in.quotation(), in.quotedLines(), in.order(), in.poLines(),
                in.costs(), Map.of("PRICE_VARIANCE", rule), in.materials(), in.products(),
                in.defaultMarginPct(), in.financingAndExpedite(), in.matches());
        assertEquals(new BigDecimal("800.00"), VerificationEngine.run(configured).stream()
                .filter(f -> "PRICE_VARIANCE".equals(f.ruleCode())).findFirst().orElseThrow().financialImpact());
        rule.setThresholdValue(new BigDecimal("801"));
        assertTrue(VerificationEngine.run(configured).stream().noneMatch(f -> "PRICE_VARIANCE".equals(f.ruleCode())));
    }
}
