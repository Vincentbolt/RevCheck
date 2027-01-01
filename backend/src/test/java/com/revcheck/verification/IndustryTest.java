package com.revcheck.verification;

import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import static org.junit.jupiter.api.Assertions.assertEquals;

class IndustryTest {
    @ParameterizedTest
    @CsvSource({"PRECISION_MANUFACTURING,0.50","AUTOMOTIVE_COMPONENTS,0.25","ELECTRICAL_COMPONENTS,0.25",
        "PACKAGING_MANUFACTURERS,0.25","TEXTILE_EXPORTERS,1.00","INDUSTRIAL_DISTRIBUTION,0.25","LEGACY,0.50"})
    void onlyPriceToleranceChanges(String industry, BigDecimal expected) {
        BigDecimal base = new BigDecimal("0.50");
        assertEquals(expected, BusinessRuleService.industryTolerance(industry, "PRICE_VARIANCE", base));
        assertEquals(base, BusinessRuleService.industryTolerance(industry, "QUANTITY_MISMATCH", base));
    }
}
