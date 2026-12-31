package com.revcheck.verification;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.changes.ChangeRequestRepository;
import com.revcheck.changes.entity.ChangeRequest;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.orders.entity.OrderLineCost;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.orders.entity.PurchaseOrderLine;
import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.verification.entity.ProfitabilitySnapshot;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Computes and persists profitability snapshots (ORIGINAL / CURRENT / ACTUAL) with the deterministic calculator. */
@Service
@RequiredArgsConstructor
public class ProfitabilityService {
    private final ProfitabilitySnapshotRepository snapshots;
    private final ChangeRequestRepository changes;
    private final ObjectMapper json;

    @Transactional
    public ProfitabilitySnapshot snapshot(PurchaseOrder po, QuotationVersion qv, Map<UUID, OrderLineCost> costsByLine, List<PurchaseOrderLine> poLines, String type) {
        // Quoted (original) position from the quotation version
        BigDecimal quotedRevenue = revenueExTax(qv);
        BigDecimal costOriginal = FinancialCalculator.money(qv.getEstimatedCost());
        BigDecimal profitOriginal = FinancialCalculator.grossProfit(quotedRevenue, costOriginal);
        BigDecimal marginOriginal = FinancialCalculator.marginPct(profitOriginal, quotedRevenue);

        // Current position from the order as received + current line costs
        BigDecimal revisedRevenue = FinancialCalculator.money(po.getSubtotal().subtract(po.getSubtotal().multiply(po.getDiscountPct().divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128))));
        BigDecimal costCurrent = BigDecimal.ZERO;
        if (poLines != null) {
            for (PurchaseOrderLine l : poLines) {
                OrderLineCost c = costsByLine == null ? null : costsByLine.get(l.getId());
                BigDecimal unit = c == null ? BigDecimal.ZERO : c.unitCost();
                costCurrent = costCurrent.add(FinancialCalculator.expectedCost(new FinancialCalculator.CostBreakdown(unit, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO), l.getQuantity()));
            }
        }
        List<ChangeRequest> crs = changes.findByOrganizationIdAndPurchaseOrderId(po.getOrganizationId(), po.getId());
        BigDecimal additionalRequested = BigDecimal.ZERO, approvedCorrections = BigDecimal.ZERO, realized = BigDecimal.ZERO;
        for (ChangeRequest cr : crs) {
            if (!"REJECTED".equals(cr.getStatus()) && !"COMMERCIALLY_WAIVED".equals(cr.getStatus())) additionalRequested = additionalRequested.add(FinancialCalculator.nz(cr.getAdditionalCost()));
            if (cr.getApprovedPrice() != null && !"REJECTED".equals(cr.getStatus())) approvedCorrections = approvedCorrections.add(cr.getApprovedPrice());
            if ("PAID".equals(cr.getStatus()) && cr.getApprovedPrice() != null) realized = realized.add(cr.getApprovedPrice());
        }
        costCurrent = FinancialCalculator.money(costCurrent.add(additionalRequested));
        BigDecimal recoverable = FinancialCalculator.money(additionalRequested.subtract(approvedCorrections).max(BigDecimal.ZERO));
        BigDecimal profitCurrent = FinancialCalculator.grossProfit(revisedRevenue.add(approvedCorrections), costCurrent);
        BigDecimal marginCurrent = FinancialCalculator.marginPct(profitCurrent, revisedRevenue.add(approvedCorrections));

        ProfitabilitySnapshot s = new ProfitabilitySnapshot();
        s.setPurchaseOrderId(po.getId());
        s.setSnapshotType(type);
        s.setCurrency(po.getCurrency());
        s.setQuotedRevenue(quotedRevenue);
        s.setRevisedRevenue(revisedRevenue);
        s.setExpectedCostOriginal(costOriginal);
        s.setExpectedCostCurrent(costCurrent);
        s.setGrossProfitOriginal(profitOriginal);
        s.setGrossProfitCurrent(profitCurrent);
        s.setMarginOriginalPct(marginOriginal);
        s.setMarginCurrentPct(marginCurrent);
        s.setMarginDeteriorationPts(FinancialCalculator.marginDeterioration(marginOriginal, marginCurrent));
        s.setRecoverableCharges(recoverable);
        s.setApprovedCorrections(approvedCorrections);
        s.setRealizedImprovements(realized);
        Map<String, Object> inputs = new LinkedHashMap<>();
        inputs.put("quotationVersion", qv == null ? null : qv.getVersion());
        inputs.put("additionalCostRequested", additionalRequested);
        inputs.put("approvedCorrections", approvedCorrections);
        s.setInputs(json.valueToTree(inputs));
        return snapshots.save(s);
    }

    /** Quotation revenue excluding tax (comparisons are always pre-tax). */
    static BigDecimal revenueExTax(QuotationVersion qv) {
        return FinancialCalculator.money(qv.getTotal().subtract(qv.getTaxAmount()));
    }
}
