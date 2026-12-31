package com.revcheck.financial;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Deterministic money arithmetic. The acceptance example from the specification is asserted exactly. */
class FinancialCalculatorTest {

    private static final BigDecimal QUOTED_REVENUE = new BigDecimal("1500000.00");
    private static final BigDecimal REVISED_REVENUE = new BigDecimal("1350000.00");
    private static final BigDecimal EXPECTED_COST = new BigDecimal("1100000.00");
    private static final BigDecimal REVISED_COST = new BigDecimal("1200000.00"); // additional work / expediting agreed after the quotation

    @Test
    @DisplayName("Acceptance example: 15,00,000 → 13,50,000 against 11,00,000 cost")
    void acceptanceExample() {
        BigDecimal originalProfit = FinancialCalculator.grossProfit(QUOTED_REVENUE, EXPECTED_COST);
        BigDecimal revisedProfit = FinancialCalculator.grossProfit(REVISED_REVENUE, REVISED_COST);
        assertEquals(new BigDecimal("400000.00"), originalProfit, "original gross profit");
        assertEquals(new BigDecimal("150000.00"), revisedProfit, "revised gross profit");
        BigDecimal exposure = FinancialCalculator.priceExposure(BigDecimal.ONE, QUOTED_REVENUE, REVISED_REVENUE);
        assertEquals(new BigDecimal("150000.00"), exposure, "price exposure equals the revenue difference");
        // Profit exposure (deterioration) is the difference between the two profits, not the revenue difference plus something else.
        assertEquals(new BigDecimal("250000.00"), originalProfit.subtract(revisedProfit), "profit deterioration");
        // Margins are kept at 4 dp internally and displayed at 2 dp.
        BigDecimal originalMargin = FinancialCalculator.marginPct(originalProfit, QUOTED_REVENUE);
        BigDecimal revisedMargin = FinancialCalculator.marginPct(revisedProfit, REVISED_REVENUE);
        assertEquals(new BigDecimal("26.6667"), originalMargin, "original margin (precise)");
        assertEquals(new BigDecimal("11.1111"), revisedMargin, "revised margin (precise)");
        assertEquals(new BigDecimal("26.67"), FinancialCalculator.pct(originalMargin), "original margin (displayed)");
        assertEquals(new BigDecimal("11.11"), FinancialCalculator.pct(revisedMargin), "revised margin (displayed)");
        assertEquals(new BigDecimal("15.56"), FinancialCalculator.pct(FinancialCalculator.marginDeterioration(originalMargin, revisedMargin)), "deterioration in points");
    }

    @Test
    @DisplayName("Line revenue applies quantity, price and discount in order, rounded once")
    void lineRevenue() {
        assertEquals(new BigDecimal("148500.00"), FinancialCalculator.lineRevenue(new BigDecimal("10"), new BigDecimal("16500"), new BigDecimal("10")));
        assertEquals(new BigDecimal("333.33"), FinancialCalculator.lineRevenue(new BigDecimal("3"), new BigDecimal("111.11"), BigDecimal.ZERO));
        assertEquals(0, BigDecimal.ZERO.compareTo(FinancialCalculator.lineRevenue(null, new BigDecimal("5"), null)));
        // Scale/rounding: 0.005 rounds up (HALF_UP) rather than to even.
        assertEquals(new BigDecimal("0.01"), FinancialCalculator.money(new BigDecimal("0.005")));
    }

    @Test
    @DisplayName("Price exposure multiplies the unit difference by the ordered quantity")
    void priceExposure() {
        assertEquals(new BigDecimal("61500.00"), FinancialCalculator.priceExposure(new BigDecimal("600"), new BigDecimal("978.52"), new BigDecimal("876.02")));
        // Signed by design: a higher received price yields a negative (favourable) value; the verification engine floors the recorded impact at zero.
        assertEquals(new BigDecimal("-100.00"), FinancialCalculator.priceExposure(BigDecimal.TEN, new BigDecimal("100"), new BigDecimal("110")));
    }

    @Test
    @DisplayName("Variance percentage is relative to the expected value and safe for zero")
    void variancePct() {
        assertEquals(new BigDecimal("-10.0000"), FinancialCalculator.variancePct(new BigDecimal("1000"), new BigDecimal("900")), "received below expected is negative");
        assertEquals(new BigDecimal("5.0000"), FinancialCalculator.variancePct(new BigDecimal("200"), new BigDecimal("210")));
        assertEquals(0, BigDecimal.ZERO.compareTo(FinancialCalculator.variancePct(BigDecimal.ZERO, BigDecimal.ZERO)));
        assertNull(FinancialCalculator.variancePct(BigDecimal.ZERO, new BigDecimal("10")), "variance against a zero expected price is undefined");
    }

    @Test
    @DisplayName("Cost breakdown sums all eight components; expected cost scales by quantity")
    void costBreakdown() {
        FinancialCalculator.CostBreakdown c = new FinancialCalculator.CostBreakdown(
                new BigDecimal("316.00"), new BigDecimal("166.00"), new BigDecimal("147.00"), BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("23.00"), BigDecimal.ZERO, new BigDecimal("12"));
        assertEquals(new BigDecimal("730.2400"), c.total(), "652 base + 12% overhead");
        assertEquals(new BigDecimal("438144.00"), FinancialCalculator.expectedCost(c, new BigDecimal("600")));
        assertEquals(0, BigDecimal.ZERO.compareTo(FinancialCalculator.CostBreakdown.zero().total()));
    }

    @Test
    @DisplayName("Margin is undefined for zero revenue and reported as zero, never as a division error")
    void marginEdgeCases() {
        assertEquals(0, BigDecimal.ZERO.compareTo(FinancialCalculator.marginPct(new BigDecimal("10"), BigDecimal.ZERO)));
        assertEquals(0, new BigDecimal("25.00").compareTo(FinancialCalculator.marginPct(new BigDecimal("-25"), new BigDecimal("-100")).abs()));
    }

    @Test
    @DisplayName("Price for a target margin is cost divided by (1 − margin)")
    void priceForMargin() {
        // Rounded up (CEILING) so the selling price never undercuts the target margin.
        assertEquals(new BigDecimal("1341.47"), FinancialCalculator.priceForMargin(new BigDecimal("1100.00"), new BigDecimal("18.00")));
        assertEquals(new BigDecimal("1100.00"), FinancialCalculator.priceForMargin(new BigDecimal("1100.00"), BigDecimal.ZERO));
    }

    @Test
    @DisplayName("Volume break prices apply to the band the quantity falls into")
    void breakPrices() {
        List<BigDecimal[]> breaks = List.of(new BigDecimal[]{new BigDecimal("1"), new BigDecimal("100.00")}, new BigDecimal[]{new BigDecimal("101"), new BigDecimal("92.50")}, new BigDecimal[]{new BigDecimal("501"), new BigDecimal("87.00")});
        assertEquals(new BigDecimal("100.00"), FinancialCalculator.applicableBreakPrice(breaks, new BigDecimal("1")));
        assertEquals(new BigDecimal("92.50"), FinancialCalculator.applicableBreakPrice(breaks, new BigDecimal("101")));
        assertEquals(new BigDecimal("87.00"), FinancialCalculator.applicableBreakPrice(breaks, new BigDecimal("5000")));
    }

    @Test
    @DisplayName("No floating point drift: repeated sums of decimals stay exact")
    void noFloatingPointDrift() {
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = 0; i < 1000; i++) sum = sum.add(new BigDecimal("0.10"));
        assertEquals(0, new BigDecimal("100.0").compareTo(sum));
        assertEquals(new BigDecimal("100.00"), FinancialCalculator.money(sum));
    }
}
