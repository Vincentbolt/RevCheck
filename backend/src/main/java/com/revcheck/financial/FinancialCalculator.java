package com.revcheck.financial;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/**
 * Deterministic money engine. All arithmetic uses BigDecimal; money is rounded HALF_UP to 2 decimals,
 * quantities to 4 decimals, percentages to 2 decimals for display (4 for persisted comparisons).
 * AI models never compute authoritative amounts — they only extract inputs that feed this class.
 */
public final class FinancialCalculator {
    public static final int MONEY = 2;
    public static final int QTY = 4;
    public static final int PCT = 2;
    public static final int PCT_PRECISE = 4;
    private static final MathContext MC = MathContext.DECIMAL128;
    public static final BigDecimal HUNDRED = new BigDecimal("100");

    private FinancialCalculator() {}

    // ───────────────────────── Rounding ─────────────────────────

    public static BigDecimal money(BigDecimal v) { return nz(v).setScale(MONEY, RoundingMode.HALF_UP); }
    public static BigDecimal qty(BigDecimal v) { return nz(v).setScale(QTY, RoundingMode.HALF_UP); }
    public static BigDecimal pct(BigDecimal v) { return nz(v).setScale(PCT, RoundingMode.HALF_UP); }
    public static BigDecimal pctPrecise(BigDecimal v) { return nz(v).setScale(PCT_PRECISE, RoundingMode.HALF_UP); }
    public static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }

    // ───────────────────────── Revenue ─────────────────────────

    /** Quoted / order line revenue = quantity × unit price, less any line discount. Taxes are excluded. */
    public static BigDecimal lineRevenue(BigDecimal quantity, BigDecimal unitPrice, BigDecimal discountPct) {
        BigDecimal gross = nz(quantity).multiply(nz(unitPrice), MC);
        if (discountPct != null && discountPct.signum() != 0) {
            gross = gross.multiply(BigDecimal.ONE.subtract(discountPct.divide(HUNDRED, MC), MC), MC);
        }
        return money(gross);
    }

    /** Price exposure = applicable ordered quantity × (expected unit price − received unit price). Positive = revenue at risk. */
    public static BigDecimal priceExposure(BigDecimal quantity, BigDecimal expectedPrice, BigDecimal receivedPrice) {
        return money(nz(quantity).multiply(nz(expectedPrice).subtract(nz(receivedPrice)), MC));
    }

    public static BigDecimal variancePct(BigDecimal expected, BigDecimal received) {
        if (nz(expected).signum() == 0) return nz(received).signum() == 0 ? BigDecimal.ZERO : null;
        return nz(received).subtract(expected).multiply(HUNDRED).divide(expected.abs(), PCT_PRECISE, RoundingMode.HALF_UP);
    }

    // ───────────────────────── Cost ─────────────────────────

    /** Per-unit manufacturing cost components. */
    public record CostBreakdown(BigDecimal material, BigDecimal labour, BigDecimal machine, BigDecimal tooling, BigDecimal subcontract,
                                BigDecimal packaging, BigDecimal logistics, BigDecimal overheadPct) {
        public static CostBreakdown zero() { return new CostBreakdown(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO); }

        public CostBreakdown add(CostBreakdown o) {
            return new CostBreakdown(nz(material).add(nz(o.material)), nz(labour).add(nz(o.labour)), nz(machine).add(nz(o.machine)),
                    nz(tooling).add(nz(o.tooling)), nz(subcontract).add(nz(o.subcontract)), nz(packaging).add(nz(o.packaging)),
                    nz(logistics).add(nz(o.logistics)), overheadPct);
        }

        public CostBreakdown multiply(BigDecimal factor) {
            return new CostBreakdown(nz(material).multiply(factor, MC), nz(labour).multiply(factor, MC), nz(machine).multiply(factor, MC),
                    nz(tooling).multiply(factor, MC), nz(subcontract).multiply(factor, MC), nz(packaging).multiply(factor, MC),
                    nz(logistics).multiply(factor, MC), overheadPct);
        }

        /** Expected cost = material + labour + machine + tooling + subcontract + packaging + logistics + applicable overhead. */
        public BigDecimal total() {
            BigDecimal base = nz(material).add(nz(labour)).add(nz(machine)).add(nz(tooling)).add(nz(subcontract)).add(nz(packaging)).add(nz(logistics));
            if (overheadPct != null && overheadPct.signum() != 0) base = base.multiply(BigDecimal.ONE.add(overheadPct.divide(HUNDRED, MC), MC), MC);
            return base;
        }
    }

    public static BigDecimal expectedCost(CostBreakdown unit, BigDecimal quantity) {
        return money(unit.total().multiply(nz(quantity), MC));
    }

    // ───────────────────────── Profit & margin ─────────────────────────

    public static BigDecimal grossProfit(BigDecimal revenue, BigDecimal cost) { return money(nz(revenue).subtract(nz(cost))); }

    /** Gross profit margin % = profit / revenue × 100. Returns 0 when revenue is zero (undefined margin is reported as 0, never a division error). */
    public static BigDecimal marginPct(BigDecimal profit, BigDecimal revenue) {
        if (nz(revenue).signum() == 0) return BigDecimal.ZERO.setScale(PCT_PRECISE);
        return nz(profit).multiply(HUNDRED).divide(revenue, PCT_PRECISE, RoundingMode.HALF_UP);
    }

    /** Margin deterioration in percentage points = original margin % − revised margin %. Positive = margin eroded. */
    public static BigDecimal marginDeterioration(BigDecimal originalMarginPct, BigDecimal revisedMarginPct) {
        return pctPrecise(nz(originalMarginPct).subtract(nz(revisedMarginPct)));
    }

    // ───────────────────────── Currency & pricing ─────────────────────────

    public static BigDecimal convert(BigDecimal amount, BigDecimal rate) {
        if (rate == null || rate.signum() <= 0) throw new IllegalArgumentException("Exchange rate must be positive");
        return money(nz(amount).multiply(rate, MC));
    }

    /** Picks the applicable quantity-break price: the highest min_qty breakpoint not exceeding the quantity. */
    public static BigDecimal applicableBreakPrice(java.util.List<BigDecimal[]> breaks, BigDecimal quantity) {
        BigDecimal best = null;
        for (BigDecimal[] b : breaks) { // [minQty, price]
            if (nz(quantity).compareTo(b[0]) >= 0 && (best == null || b[0].compareTo(best) > 0)) best = b[0];
        }
        return best == null ? null : bestPrice(breaks, best);
    }

    private static BigDecimal bestPrice(java.util.List<BigDecimal[]> breaks, BigDecimal minQty) {
        for (BigDecimal[] b : breaks) if (b[0].compareTo(minQty) == 0) return b[1];
        return null;
    }

    /** Selling price that achieves a target margin on cost: cost / (1 − margin%). */
    public static BigDecimal priceForMargin(BigDecimal cost, BigDecimal marginPct) {
        BigDecimal m = nz(marginPct).divide(HUNDRED, MC);
        if (BigDecimal.ONE.subtract(m).signum() <= 0) throw new IllegalArgumentException("Margin must be below 100%");
        return nz(cost).divide(BigDecimal.ONE.subtract(m), MC).setScale(2, RoundingMode.CEILING);
    }

    public static BigDecimal sum(BigDecimal... values) {
        BigDecimal s = BigDecimal.ZERO;
        for (BigDecimal v : values) s = s.add(nz(v));
        return s;
    }
}
