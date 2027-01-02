package com.revcheck.verification;

import com.revcheck.financial.FinancialCalculator;
import com.revcheck.orders.entity.OrderLineCost;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.orders.entity.PurchaseOrderLine;
import com.revcheck.product.entity.Material;
import com.revcheck.product.entity.Product;
import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.quotation.entity.QuotationLine;
import com.revcheck.verification.entity.BusinessRule;
import com.revcheck.common.PackSizes.Pack;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Pure, deterministic verification engine. Compares an approved quotation version with a received purchase order and
 * produces explainable findings (expected vs received, evidence, severity from the organization's rules, financial impact
 * from the calculator). No AI is involved in the decisions or the amounts.
 */
public final class VerificationEngine {

    public record Finding(String category, String fieldName, String title, String description, String expected, String received,
                          BigDecimal difference, BigDecimal financialImpact, String impactType, String severity, BigDecimal confidence,
                          Map<String, Object> evidence, String recommendedAction, String ruleCode, String approverRole, String departmentCode,
                          UUID quotationLineId, UUID poLineId, UUID productId) {}

    /** Inputs: quotation version (may be null when no quotation exists), quotation lines, PO, PO lines, costs by line, rules by code, materials by id, products by id, settings. */
    public record Input(QuotationVersion quotation, List<QuotationLine> quotedLines, PurchaseOrder order, List<PurchaseOrderLine> poLines,
                        Map<UUID, OrderLineCost> costs, Map<String, BusinessRule> rules, Map<UUID, Material> materials, Map<UUID, Product> products,
                        BigDecimal defaultMarginPct, Map<String, BigDecimal> financingAndExpedite, List<LineMatcher.Match<QuotationLine, PurchaseOrderLine>> matches) {}

    private VerificationEngine() {}

    public static List<Finding> run(Input in) {
        return run(in, Map.of());
    }

    public static List<Finding> run(Input in, Map<String,Pack> packs) {
        List<Finding> out = new ArrayList<>();
        Map<String, BusinessRule> rules = in.rules();
        if (in.quotation() == null) {
            return out; // nothing to compare against: handled by the caller as a "no quotation" notice
        }
        QuotationVersion q = in.quotation();
        PurchaseOrder po = in.order();

        // ── Header (order-level) comparisons ───────────────────────────────
        header(out, rules, "currency", "Currency", q.getCurrency(), po.getCurrency(), null, "CURRENCY_MISMATCH", "CRITICAL", "FINANCE", "FINANCE_MANAGER",
                "Purchase order currency differs from the quoted currency.", "Confirm the billing currency with the customer in writing before accepting the order.", true);
        header(out, rules, "paymentTermsDays", "Payment terms", str(q.getPaymentTermsDays()), str(po.getPaymentTermsDays()), intDiff(po.getPaymentTermsDays(), q.getPaymentTermsDays()), "PAYMENT_TERMS_CHANGE", "HIGH", "FINANCE", "FINANCE_MANAGER",
                "Payment terms on the purchase order differ from the quotation.", "Review the financing impact with finance and request written confirmation or a revised PO.", false);
        header(out, rules, "deliveryDays", "Delivery period", days(q.getDeliveryDays()), days(po.getDeliveryDays()), intDiff(po.getDeliveryDays(), q.getDeliveryDays()), "DELIVERY_CHANGE", "HIGH", "PRODUCTION", "PRODUCTION_MANAGER",
                "Delivery period differs from the quotation.", "Check production capacity; a shorter period may require expediting at additional cost.", false);
        header(out, rules, "deliveryLocation", "Delivery location", q.getDeliveryLocation(), po.getDeliveryLocation(), null, "DELIVERY_LOCATION_CHANGE", "LOW", "PRODUCTION", "PRODUCTION_MANAGER",
                "Delivery location differs from the quotation.", "Confirm freight implications for the new destination.", false);
        header(out, rules, "incoterms", "Incoterms", upper(q.getIncoterms()), upper(po.getIncoterms()), null, "INCOTERMS_CHANGE", "MEDIUM", "FINANCE", "FINANCE_MANAGER",
                "Incoterms differ from the quotation.", "Confirm who bears freight and insurance under the new terms.", false);
        header(out, rules, "freightResponsibility", "Freight responsibility", upper(q.getFreightResponsibility()), upper(po.getFreightResponsibility()), null, "FREIGHT_CHANGE", "MEDIUM", "FINANCE", "FINANCE_MANAGER",
                "Freight responsibility differs from the quotation.", "Quantify freight cost if responsibility moved to the seller.", false);
        header(out, rules, "packagingInstructions", "Packaging", q.getPackagingInstructions(), po.getPackagingInstructions(), null, "PACKAGING_CHANGE", "MEDIUM", "PRODUCTION", "PRODUCTION_MANAGER",
                "Packaging instructions differ from the quotation.", "Cost the revised packaging and raise a change request if it adds cost.", false);
        if (q.getValidUntil() != null && q.getValidUntil().isBefore(java.time.LocalDate.now()) && !"CUSTOMER_ACCEPTED".equals(q.getStatus())) {
            add(out, rules, "COMMERCIAL", "validUntil", "QUOTATION_EXPIRED", "Quotation validity expired",
                    "The quotation validity date " + q.getValidUntil() + " passed before the order was received.", q.getValidUntil().toString(), "—", null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION",
                    "HIGH", "SALES", "SALES_MANAGER", Map.of("quotationValidUntil", q.getValidUntil().toString()), "Revalidate pricing before accepting the order; prices may have moved since the quotation.", null, null);
        }
        BigDecimal qDisc = FinancialCalculator.nz(q.getDiscountPct()), poDisc = FinancialCalculator.nz(po.getDiscountPct());
        if (poDisc.compareTo(qDisc) > 0) {
            BigDecimal exposure = FinancialCalculator.money(po.getSubtotal().multiply(poDisc.subtract(qDisc).divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128)));
            add(out, rules, "COMMERCIAL", "discountPct", "UNAUTHORIZED_DISCOUNT", "Unauthorised order-level discount",
                    "The purchase order applies a " + poDisc + "% discount while the quotation allowed " + qDisc + "%.", qDisc.toPlainString() + "%", poDisc.toPlainString() + "%", poDisc.subtract(qDisc), exposure, "CALCULATED",
                    "HIGH", "SALES", "SALES_MANAGER", Map.of("quotedDiscountPct", qDisc, "orderDiscountPct", poDisc), "Reject the extra discount or obtain sales-manager approval.", null, null);
        }

        // ── Line-level comparisons ────────────────────────────────────────
        Set<UUID> matchedQuoted = new HashSet<>(), matchedPo = new HashSet<>();
        for (LineMatcher.Match<QuotationLine, PurchaseOrderLine> m : in.matches()) {
            QuotationLine ql = m.left();
            PurchaseOrderLine pl = m.right();
            matchedQuoted.add(ql.getId());
            matchedPo.add(pl.getId());
            BigDecimal conf = m.confidence();
            if (conf.compareTo(new BigDecimal("0.70")) < 0) {
                add(out, rules, "OPERATIONAL", "lineMatch", "AMBIGUOUS_LINE_MATCH", "Line match needs confirmation",
                        "The order line '" + pl.getDescription() + "' was matched to quoted line '" + ql.getDescription() + "' with low similarity. Verify the pairing.", ql.getDescription(), pl.getDescription(), null,
                        BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "INFORMATION", "SALES", "REVIEWER", Map.of("method", m.method(), "similarity", conf), "Confirm or correct the line pairing before relying on the comparison.", ql.getId(), pl.getId());
            }
            if (conf.compareTo(new BigDecimal("0.70")) >= 0 && exactRelease(in,ql,pl,matchedPo)) continue;
            compareLine(out, rules, in, ql, pl, conf, packs);
        }
        for (QuotationLine ql : in.quotedLines()) {
            if (matchedQuoted.contains(ql.getId())) continue;
            add(out, rules, "COMMERCIAL", "missingLine", "MISSING_QUOTED_LINE", "Quoted line missing from the purchase order",
                    "Quoted line '" + ql.getDescription() + "' (" + ql.getQuantity() + " " + ql.getUnit() + " @ " + ql.getUnitPrice() + ") does not appear on the purchase order.",
                    ql.getDescription(), "—", ql.getQuantity().negate(), ql.getLineTotal(), "CALCULATED", "MEDIUM", "SALES", "SALES_MANAGER",
                    Map.of("quotedQuantity", ql.getQuantity(), "quotedUnitPrice", ql.getUnitPrice(), "quotedLineTotal", ql.getLineTotal()),
                    "Confirm with the customer whether the line was dropped deliberately; if partial, record this order as a partial release.", ql.getId(), null);
        }
        for (PurchaseOrderLine pl : in.poLines()) {
            if (matchedPo.contains(pl.getId())) continue;
            if (in.matches().stream().anyMatch(m -> sameItem(m.right(), pl))) {
                add(out, rules, "OPERATIONAL", "lineMatch", "RELEASE_REVIEW", "Confirm additional release",
                        "This item also appears on another order line.", "Confirm allocation", pl.getDescription(), null,
                        BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH", "SALES", "SALES_MANAGER",
                        Map.of("quantity", pl.getQuantity()), "Confirm the cumulative quantity and revision.", null, pl.getId());
                continue;
            }
            Product p = pl.getProductId() == null ? null : in.products().get(pl.getProductId());
            add(out, rules, "COMMERCIAL", "extraLine", "EXTRA_UNQUOTED_LINE", "Unquoted line on the purchase order",
                    "Order line '" + pl.getDescription() + "' (" + pl.getQuantity() + " " + pl.getUnit() + " @ " + pl.getUnitPrice() + ") was not part of the quotation.",
                    "—", pl.getDescription(), pl.getQuantity(), pl.getLineTotal(), p == null ? "REQUIRES_CONFIRMATION" : "ESTIMATED", "HIGH", "SALES", "SALES_MANAGER",
                    Map.of("orderQuantity", pl.getQuantity(), "orderUnitPrice", pl.getUnitPrice(), "orderLineTotal", pl.getLineTotal(), "productLinked", p != null),
                    "Price the additional item and issue a revised quotation or a change request before accepting.", null, pl.getId());
        }

        // ── MOQ ───────────────────────────────────────────────────────────
        for (PurchaseOrderLine pl : in.poLines()) {
            Product p = pl.getProductId() == null ? null : in.products().get(pl.getProductId());
            if (p != null && p.getMinOrderQty() != null && pl.getQuantity() != null && pl.getQuantity().compareTo(p.getMinOrderQty()) < 0) {
                add(out, rules, "COMMERCIAL", "minOrderQty", "MOQ_VIOLATION", "Quantity below minimum order quantity",
                        "Ordered quantity " + pl.getQuantity() + " is below the minimum order quantity " + p.getMinOrderQty() + " for " + p.getCode() + ".", p.getMinOrderQty().toPlainString(), pl.getQuantity().toPlainString(),
                        pl.getQuantity().subtract(p.getMinOrderQty()), BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "LOW", "SALES", "SALES_MANAGER", Map.of("minOrderQty", p.getMinOrderQty()),
                        "Confirm pricing validity for the lower quantity.", null, pl.getId());
            }
        }
        return out;
    }

    private static boolean sameItem(PurchaseOrderLine a, PurchaseOrderLine b) {
        if (a.getProductId() != null && a.getProductId().equals(b.getProductId())) return true;
        if (sameCode(a.getPartNumber(), b.getPartNumber()) || sameCode(a.getCustomerPartNumber(), b.getCustomerPartNumber())) return true;
        return a.getProductId() == null && b.getProductId() == null && upper(a.getPartNumber()) == null
                && upper(b.getPartNumber()) == null && sameCode(a.getDescription(), b.getDescription());
    }

    private static boolean sameCode(String a, String b) {
        return a != null && !a.isBlank() && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    // Only consolidate fully identical, revision-controlled releases on the same PO.
    private static boolean exactRelease(Input in, QuotationLine q, PurchaseOrderLine first, Set<UUID> matched) {
        String part = q.getPartNumber();
        if (part == null || part.isBlank() || !part.equals(first.getPartNumber()) ||
                q.getDrawingRevision()==null || q.getDrawingRevision().isBlank() ||
                q.getUnit()==null || q.getUnit().isBlank() || q.getQuantity()==null || q.getUnitPrice()==null ||
                q.getLineTotal()==null || in.quotedLines().stream().filter(l->sameCode(part,l.getPartNumber())).count()!=1)
            return false;
        var group = in.poLines().stream().filter(l->sameItem(first,l)).toList();
        if (group.size()<2 || in.matches().stream().filter(m->group.contains(m.right())).count()!=1) return false;
        BigDecimal qty=BigDecimal.ZERO, total=BigDecimal.ZERO;
        for (var l : group) {
            if (!part.equals(l.getPartNumber()) || !q.getDrawingRevision().equals(l.getDrawingRevision())
                    || !q.getUnit().equals(l.getUnit()) || !Objects.equals(q.getProductId(),l.getProductId())
                    || !Objects.equals(q.getDescription(),l.getDescription())
                    || !Objects.equals(q.getCustomerPartNumber(),l.getCustomerPartNumber())
                    || (l.getProductId()==null && l.getCustomerPartNumber()!=null)
                    || !Objects.equals(q.getMaterialGrade(),l.getMaterialGrade())
                    || !Objects.equals(q.getDrawingNumber(),l.getDrawingNumber())
                    || !Objects.equals(q.getFinish(),l.getFinish()) || !Objects.equals(q.getTolerances(),l.getTolerances())
                    || l.getQuantity()==null || l.getQuantity().signum()<=0 || l.getLineTotal()==null
                    || l.getUnitPrice()==null || l.getUnitPrice().compareTo(q.getUnitPrice())!=0
                    || FinancialCalculator.nz(l.getDiscountPct()).compareTo(FinancialCalculator.nz(q.getDiscountPct()))!=0)
                return false;
            qty=qty.add(l.getQuantity());
            total=total.add(l.getLineTotal());
        }
        if (qty.compareTo(q.getQuantity())!=0 || total.compareTo(q.getLineTotal())!=0) return false;
        group.forEach(l->matched.add(l.getId()));
        return true;
    }

    private static void compareLine(List<Finding> out, Map<String, BusinessRule> rules, Input in, QuotationLine ql, PurchaseOrderLine pl, BigDecimal matchConf, Map<String,Pack> packs) {
        UUID pid = ql.getProductId() != null ? ql.getProductId() : pl.getProductId();
        Map<String, Object> base = new LinkedHashMap<>();
        base.put("quotedQuantity", ql.getQuantity()); base.put("orderQuantity", pl.getQuantity());
        base.put("quotedUnitPrice", ql.getUnitPrice()); base.put("orderUnitPrice", pl.getUnitPrice());
        base.put("matchConfidence", matchConf);
        base.put("quotedDescription", ql.getDescription()); base.put("orderDescription", pl.getDescription());
        base.put("source", "quotation v" + in.quotation().getVersion() + " line " + (ql.getSortOrder() + 1) + " ↔ purchase order line " + (pl.getSortOrder() + 1));

        BigDecimal ratio = LineMatcher.unitRatio(ql.getUnit(), pl.getUnit());
        if (ratio==null && "BOX".equals(LineMatcher.normalizeUnit(ql.getUnit()))
                && "PCS".equals(LineMatcher.normalizeUnit(pl.getUnit()))
                && ql.getPartNumber()!=null && !ql.getPartNumber().isBlank()
                && ql.getPartNumber().equals(pl.getPartNumber()) && ql.getUnitPrice()!=null
                && Objects.equals(ql.getProductId(),pl.getProductId())
                && Objects.equals(ql.getDrawingRevision(),pl.getDrawingRevision())) {
            Pack pack=packs.get(ql.getPartNumber().strip());
            if (pack!=null) {
                var size=BigDecimal.valueOf(pack.pieces());
                try {
                    ql.getUnitPrice().divide(size); // recurring decimals need an agreed price basis
                    ratio=size;
                    base.put("packReference",pack.evidence());
                } catch (ArithmeticException uncertain) {
                    base.put("packReview","Confirm rounded price per piece");
                }
            }
        }
        boolean split = in.poLines().stream().anyMatch(other -> other != pl && sameItem(other, pl));
        boolean comparable = ratio != null && !split && matchConf.compareTo(new BigDecimal("0.70")) >= 0
                && ql.getUnitPrice() != null && pl.getUnitPrice() != null
                && ql.getQuantity() != null && pl.getQuantity() != null;
        if (ratio == null) {
            add(out, rules, "OPERATIONAL", "unit", "UNIT_MISMATCH", "Confirm the pricing unit",
                    "Quantities and rates cannot be compared until the unit or pack size is confirmed.",
                    nz(ql.getUnit()), nz(pl.getUnit()), null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH",
                    "SALES", "SALES_MANAGER", base, "Confirm both units and enter the order on a common price basis.", ql.getId(), pl.getId());
        }
        if (split) {
            add(out, rules, "OPERATIONAL", "lineMatch", "RELEASE_REVIEW", "Repeated item needs release review",
                    "Confirm the split, revision and cumulative quantity before calculating a shortfall.",
                    str(ql.getQuantity()), str(pl.getQuantity()), null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION",
                    "HIGH", "SALES", "SALES_MANAGER", base, "Match each release against its authorised quantity.", ql.getId(), pl.getId());
        }
        if (comparable) {
            BigDecimal rate = ql.getUnitPrice().divide(ratio);
            BigDecimal qty = ql.getQuantity().multiply(ratio);
            base.put("quotedUnit", ql.getUnit());
            base.put("orderUnit", pl.getUnit());
            base.put("unitsPerQuotedUnit", ratio);
            // Price
            if (rate.compareTo(pl.getUnitPrice()) != 0) {
                BigDecimal variance = FinancialCalculator.variancePct(rate, pl.getUnitPrice());
                BusinessRule r = rules.get("PRICE_VARIANCE");
                BigDecimal tol = r != null && r.getTolerancePct() != null ? r.getTolerancePct() : new BigDecimal("0.5");
                BigDecimal limit = r == null ? null : r.getThresholdValue();
                BigDecimal delta = pl.getUnitPrice().subtract(rate).abs().multiply(pl.getQuantity());
                if (variance == null || variance.abs().compareTo(tol) > 0 ||
                        (limit != null && limit.signum() > 0 && delta.compareTo(limit) >= 0)) {
                    BigDecimal exposure = FinancialCalculator.priceExposure(pl.getQuantity(), rate, pl.getUnitPrice());
                    boolean under = pl.getUnitPrice().compareTo(rate) < 0;
                    add(out, rules, "COMMERCIAL", "unitPrice", "PRICE_VARIANCE", under ? "Purchase order price is lower than quoted" : "Purchase order price is higher than quoted",
                            "Quoted unit price " + rate + " vs purchase order unit price " + pl.getUnitPrice() + " (" + (variance == null ? "zero baseline" : variance + "%") + ").", rate.toPlainString(), pl.getUnitPrice().toPlainString(),
                            pl.getUnitPrice().subtract(rate), under ? exposure : BigDecimal.ZERO.setScale(2), variance == null ? "REQUIRES_CONFIRMATION" : "CALCULATED", "CRITICAL", "SALES", "SALES_MANAGER",
                            copy(base, "variancePct", variance, "exposure", exposure), under ? "Do not accept the lower price. Request a corrected purchase order or approve the price reduction with sales-management sign-off."
                                    : "Confirm the higher price is intended; it increases revenue but may indicate a misunderstanding.", ql.getId(), pl.getId());
                }
            }
            // Quantity
            if (qty != null && pl.getQuantity() != null && qty.compareTo(pl.getQuantity()) != 0) {
                BigDecimal diff = pl.getQuantity().subtract(qty);
                BigDecimal revenue = FinancialCalculator.money(diff.multiply(rate));
                String title = diff.signum() < 0 ? "Order quantity lower than quoted" : "Order quantity higher than quoted";
                String impactType = diff.signum() < 0 ? "CALCULATED" : "ESTIMATED";
                add(out, rules, "COMMERCIAL", "quantity", "QUANTITY_MISMATCH", title,
                        "Quoted quantity " + qty + " " + pl.getUnit() + " vs ordered " + pl.getQuantity() + " " + pl.getUnit() + ".", qty.toPlainString(), pl.getQuantity().toPlainString(), diff,
                        diff.signum() < 0 ? revenue.negate() : BigDecimal.ZERO, impactType, diff.signum() < 0 ? "HIGH" : "MEDIUM", "SALES", "SALES_MANAGER",
                        copy(base, "quantityDifference", diff, "revenueDifference", revenue), diff.signum() < 0 ? "Confirm whether this is a partial release of the quotation and that pricing still applies at the lower quantity." : "Confirm capacity and material availability for the additional quantity; check quantity-break pricing.", ql.getId(), pl.getId());
            }
        }
        // Line discount
        if (comparable && FinancialCalculator.nz(pl.getDiscountPct()).compareTo(FinancialCalculator.nz(ql.getDiscountPct())) > 0) {
            add(out, rules, "COMMERCIAL", "lineDiscount", "UNAUTHORIZED_LINE_DISCOUNT", "Line discount higher than quoted",
                    "Purchase order applies " + pl.getDiscountPct() + "% discount on this line while the quotation allowed " + ql.getDiscountPct() + "%.", FinancialCalculator.nz(ql.getDiscountPct()).toPlainString() + "%", pl.getDiscountPct().toPlainString() + "%",
                    pl.getDiscountPct().subtract(FinancialCalculator.nz(ql.getDiscountPct())), FinancialCalculator.money(pl.getLineTotal().multiply(pl.getDiscountPct().subtract(FinancialCalculator.nz(ql.getDiscountPct())).divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128))), "CALCULATED", "HIGH", "SALES", "SALES_MANAGER",
                    copy(base), "Reject the extra discount or obtain approval.", ql.getId(), pl.getId());
        }
        // Material grade
        String[][] specs = {{"materialGrade", ql.getMaterialGrade(), pl.getMaterialGrade()},
                {"drawingNumber", ql.getDrawingNumber(), pl.getDrawingNumber()},
                {"drawingRevision", ql.getDrawingRevision(), pl.getDrawingRevision()},
                {"finish", ql.getFinish(), pl.getFinish()}, {"tolerances", ql.getTolerances(), pl.getTolerances()}};
        for (String[] spec : specs) {
            if (spec[1] != null && !spec[1].isBlank() && (spec[2] == null || spec[2].isBlank()))
                add(out, rules, "TECHNICAL", spec[0], "SPEC_OMITTED", "Quoted specification omitted",
                        "The order leaves out a specification from the accepted quote.", spec[1], "Not supplied", null,
                        BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH", "QUALITY", "QUALITY_ENGINEER", copy(base),
                        "Confirm in writing whether the quoted specification still applies.", ql.getId(), pl.getId());
        }
        String qm = upper(ql.getMaterialGrade()), pm = upper(pl.getMaterialGrade());
        if (pm != null && qm != null && !qm.equals(pm)) {
            BigDecimal costDelta = comparable && ratio.compareTo(BigDecimal.ONE) == 0 ? materialCostDelta(in, ql, pl) : null;
            boolean calculated = costDelta != null;
            add(out, rules, "TECHNICAL", "materialGrade", "MATERIAL_CHANGE", "Material specification changed",
                    "Quoted material " + qm + " but the purchase order specifies " + pm + "." + (calculated ? " Estimated cost impact " + costDelta.abs() + " " + poCurrency(in) + "." : " Cost impact needs estimation."),
                    qm, pm, null, calculated ? costDelta : BigDecimal.ZERO, calculated ? "CALCULATED" : "REQUIRES_CONFIRMATION", "CRITICAL", "ENGINEERING", "ESTIMATION_ENGINEER",
                    copy(base, "costImpactPerOrder", costDelta), calculated ? "Obtain engineering approval for the material change and price the cost difference via a change request." : "Ask estimation to cost the alternative material before accepting the order.", ql.getId(), pl.getId());
        }
        // Drawing revision
        String drawing = upper(ql.getDrawingNumber()), receivedDrawing = upper(pl.getDrawingNumber());
        if (drawing != null && receivedDrawing != null && !drawing.equals(receivedDrawing))
            add(out, rules, "TECHNICAL", "drawingNumber", "REFERENCE_CHANGED", "Technical reference changed",
                    "The order names a different drawing or specification.", drawing, receivedDrawing, null,
                    BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH", "QUALITY", "QUALITY_ENGINEER", copy(base),
                    "Confirm the correct reference with the buyer before release.", ql.getId(), pl.getId());
        String qd = upper(ql.getDrawingRevision()), pd = upper(pl.getDrawingRevision());
        if (pd != null && qd != null && !qd.equals(pd)) {
            add(out, rules, "TECHNICAL", "drawingRevision", "DRAWING_REVISION_CHANGE", "Drawing revision changed",
                    "Quotation referenced drawing " + nz(ql.getDrawingNumber()) + " rev " + qd + " while the purchase order references rev " + pd + ".",
                    qd, pd, null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH", "QUALITY", "QUALITY_ENGINEER", copy(base, "drawingNumber", nz(ql.getDrawingNumber())),
                    "Quality to review the revised drawing for additional operations, tolerances or inspection requirements; raise a change request if scope increased.", ql.getId(), pl.getId());
        } else if (pd != null && qd == null) {
            add(out, rules, "TECHNICAL", "drawingRevision", "DRAWING_ADDED", "Drawing revision not in quotation",
                    "Purchase order references drawing revision " + pd + " which the quotation did not specify.", "—", pd, null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "MEDIUM", "QUALITY", "QUALITY_ENGINEER", copy(base),
                    "Confirm which revision governs manufacturing.", ql.getId(), pl.getId());
        }
        // Finish / surface treatment
        String qf = norm(ql.getFinish()), pf = norm(pl.getFinish());
        if (pf != null && !pf.isBlank() && !pf.equals(qf == null ? "" : qf)) {
            add(out, rules, "TECHNICAL", "finish", "FINISH_CHANGE", "Finish / surface treatment differs",
                    "Quoted finish '" + nz(ql.getFinish()) + "' vs purchase order finish '" + pl.getFinish() + "'.", nz(ql.getFinish()), pl.getFinish(), null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "MEDIUM", "PRODUCTION", "PRODUCTION_MANAGER",
                    copy(base), "Cost the finish change (e.g. plating, coating, passivation) and raise a change request if it adds work.", ql.getId(), pl.getId());
        }
        // Tolerances
        String qt = norm(ql.getTolerances()), pt = norm(pl.getTolerances());
        if (pt != null && !pt.isBlank() && !pt.equals(qt == null ? "" : qt)) {
            add(out, rules, "TECHNICAL", "tolerances", "TOLERANCE_CHANGE", "Tolerance requirements differ",
                    "Quoted tolerances '" + nz(ql.getTolerances()) + "' vs purchase order tolerances '" + pl.getTolerances() + "'.", nz(ql.getTolerances()), pl.getTolerances(), null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "HIGH", "QUALITY", "QUALITY_ENGINEER",
                    copy(base), "Engineering to confirm capability and cost impact of tighter tolerances.", ql.getId(), pl.getId());
        }
        // Part number mapping
        if (pl.getCustomerPartNumber() != null && !pl.getCustomerPartNumber().isBlank() && pl.getProductId() == null) {
            add(out, rules, "OPERATIONAL", "customerPartNumber", "PART_NUMBER_UNMAPPED", "Customer part number not mapped",
                    "Customer part number '" + pl.getCustomerPartNumber() + "' is not linked to an internal product.", "—", pl.getCustomerPartNumber(), null, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", "INFORMATION", "SALES", "REVIEWER",
                    copy(base), "Map the customer part number to the internal product to improve future matching.", null, pl.getId());
        }
    }

    /** Cost impact of a material change when both materials exist in the material master with standard costs (per order quantity). */
    private static BigDecimal materialCostDelta(Input in, QuotationLine ql, PurchaseOrderLine pl) {
        Product qp = ql.getProductId() == null ? null : in.products().get(ql.getProductId());
        Product pp = pl.getProductId() == null ? null : in.products().get(pl.getProductId());
        Material qm = material(in, qp, ql.getMaterialGrade());
        Material pm = material(in, pp, pl.getMaterialGrade());
        if (qm == null || pm == null || qm.getStandardCost() == null || pm.getStandardCost() == null) return null;
        BigDecimal perUnit = pm.getStandardCost().subtract(qm.getStandardCost());
        return FinancialCalculator.money(perUnit.multiply(pl.getQuantity()));
    }

    private static Material material(Input in, Product p, String grade) {
        if (p != null && p.getMaterialId() != null && in.materials().containsKey(p.getMaterialId())) return in.materials().get(p.getMaterialId());
        if (grade == null) return null;
        return in.materials().values().stream().filter(m -> grade.equalsIgnoreCase(m.getGrade()) || grade.equalsIgnoreCase(m.getCode()) || grade.equalsIgnoreCase(m.getName())).findFirst().orElse(null);
    }

    private static void header(List<Finding> out, Map<String, BusinessRule> rules, String field, String label, String expected, String received, BigDecimal difference, String code, String defaultSeverity,
                               String dept, String role, String description, String action, boolean equalityOnNull) {
        String e = expected == null ? null : expected.trim(), r = received == null ? null : received.trim();
        boolean differs = e == null || r == null ? (equalityOnNull && e != null && r == null) : !e.equalsIgnoreCase(r);
        if (!differs) return;
        if (!equalityOnNull && (e == null || r == null)) return;
        Map<String, Object> ev = new LinkedHashMap<>();
        ev.put("expected", e); ev.put("received", r); ev.put("source", "quotation header ↔ purchase order header");
        add(out, rules, dept.equals("FINANCE") ? "COMMERCIAL" : "OPERATIONAL", field, code, label + " differs from quotation", description, e, r, difference, BigDecimal.ZERO, "REQUIRES_CONFIRMATION", defaultSeverity, dept, role, ev, action, null, null);
    }

    private static void add(List<Finding> out, Map<String, BusinessRule> rules, String category, String field, String code, String title, String description, String expected, String received,
                            BigDecimal difference, BigDecimal impact, String impactType, String defaultSeverity, String dept, String role, Map<String, Object> evidence, String action, UUID ql, UUID pl) {
        BusinessRule r = rules.get(code);
        if (r != null && !r.isActive()) return;
        String severity = r != null ? r.getSeverity() : defaultSeverity;
        String approver = r != null && r.getApproverRole() != null ? r.getApproverRole() : role;
        String department = r != null && r.getDepartmentCode() != null ? r.getDepartmentCode() : dept;
        if (r != null && r.getThresholdValue() != null && "DELIVERY_CHANGE".equals(code) && difference != null) {
            // Rule threshold = days of reduction that require production review; smaller reductions are still reported, at LOW severity.
            if (difference.signum() < 0 && difference.abs().compareTo(r.getThresholdValue()) < 0) severity = "LOW";
        }
        out.add(new Finding(category, field, title, description, expected, received, difference, impact == null ? BigDecimal.ZERO : impact, impactType, severity,
                new BigDecimal("0.98"), evidence, action, code, approver, department, ql, pl, null));
    }

    private static Map<String, Object> copy(Map<String, Object> base, Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>(base);
        for (int i = 0; i + 1 < kv.length; i += 2) if (kv[i + 1] != null) m.put(String.valueOf(kv[i]), kv[i + 1]);
        return m;
    }

    private static String poCurrency(Input in) { return in.order().getCurrency() == null ? "" : in.order().getCurrency(); }
    private static String str(Object o) { return o == null ? null : o.toString(); }
    private static BigDecimal intDiff(Integer a, Integer b) { return a == null || b == null ? null : BigDecimal.valueOf(a - b); }
    private static String days(Integer d) { return d == null ? null : d + " days"; }
    private static String upper(String s) { return s == null ? null : s.trim().toUpperCase(); }
    private static String norm(String s) { return s == null ? null : s.trim().toLowerCase().replaceAll("[^a-z0-9]+", " "); }
    private static String nz(String s) { return s == null ? "" : s; }
}
