package com.revcheck.intelligence;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Typed, validated extraction result. AI output is only ever mapped into this schema — never executed or trusted as instructions. */
public record ExtractedDocument(
        String category,
        String documentNumber,
        String revisionLabel,
        LocalDate orderDate,
        String currency,
        Integer paymentTermsDays,
        LocalDate deliveryDate,
        Integer deliveryDays,
        String deliveryLocation,
        String incoterms,
        String freightResponsibility,
        String packagingInstructions,
        String notes,
        BigDecimal discountPct,
        BigDecimal taxPct,
        BigDecimal shippingCharge,
        BigDecimal toolingCharge,
        CustomerRef customer,
        List<Line> lines,
        Map<String, Double> fieldConfidence,
        Double overallConfidence,
        String summary) {

    public record CustomerRef(String name, String code, String email, String reference) {}

    public record Line(String description, String partNumber, String customerPartNumber, BigDecimal quantity, String unit,
                       BigDecimal unitPrice, BigDecimal discountPct, String materialGrade, String drawingNumber, String drawingRevision,
                       String finish, String tolerances, Double confidence, Integer pageNumber) {}

    public Double confidenceOf(String field) {
        if (fieldConfidence == null) return overallConfidence == null ? 0.0 : overallConfidence;
        return fieldConfidence.getOrDefault(field, overallConfidence == null ? 0.0 : overallConfidence);
    }
}
