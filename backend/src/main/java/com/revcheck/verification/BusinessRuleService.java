package com.revcheck.verification;

import com.revcheck.common.exception.ApiException;
import com.revcheck.verification.entity.BusinessRule;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Organization-specific, editable verification rules with industry templates. */
@Service
@RequiredArgsConstructor
public class BusinessRuleService {
    private final BusinessRuleRepository repository;

    public record RuleRequest(String code, String name, String category, String description, String fieldName, String operator, BigDecimal thresholdValue,
                              BigDecimal tolerancePct, String severity, String approverRole, String departmentCode, Boolean isActive) {}

    /** Default rule set; industry templates adjust thresholds (e.g. tighter price tolerance for distribution). */
    public record Template(String code, String name, String category, String fieldName, String operator, BigDecimal threshold, BigDecimal tolerance, String severity, String role, String dept, String description) {}

    public static final List<Template> DEFAULTS = List.of(
            new Template("PRICE_VARIANCE", "Unit price variance", "COMMERCIAL", "unitPrice", "NEQ", null, new BigDecimal("0.5"), "CRITICAL", "SALES_MANAGER", "SALES", "Purchase-order unit price differs from the quoted price by more than the tolerance."),
            new Template("QUANTITY_MISMATCH", "Quantity mismatch", "COMMERCIAL", "quantity", "NEQ", null, null, "HIGH", "SALES_MANAGER", "SALES", "Ordered quantity differs from the quoted quantity."),
            new Template("MISSING_QUOTED_LINE", "Quoted line missing", "COMMERCIAL", "missingLine", "REQUIRED", null, null, "MEDIUM", "SALES_MANAGER", "SALES", "A quoted line does not appear on the purchase order."),
            new Template("EXTRA_UNQUOTED_LINE", "Unquoted line", "COMMERCIAL", "extraLine", "REQUIRED", null, null, "HIGH", "SALES_MANAGER", "SALES", "The purchase order contains a line that was never quoted."),
            new Template("UNAUTHORIZED_DISCOUNT", "Unauthorized order discount", "COMMERCIAL", "discountPct", "GT", null, null, "HIGH", "SALES_MANAGER", "SALES", "Purchase order discount exceeds the quoted discount."),
            new Template("UNAUTHORIZED_LINE_DISCOUNT", "Unauthorized line discount", "COMMERCIAL", "lineDiscount", "GT", null, null, "HIGH", "SALES_MANAGER", "SALES", "Line discount exceeds the quoted line discount."),
            new Template("MOQ_VIOLATION", "Below minimum order quantity", "COMMERCIAL", "minOrderQty", "LT", null, null, "LOW", "SALES_MANAGER", "SALES", "Ordered quantity is below the product's minimum order quantity."),
            new Template("QUOTATION_EXPIRED", "Quotation validity expired", "COMMERCIAL", "validUntil", "LT", null, null, "HIGH", "SALES_MANAGER", "SALES", "Order received after the quotation validity date."),
            new Template("CURRENCY_MISMATCH", "Currency mismatch", "COMMERCIAL", "currency", "NEQ", null, null, "CRITICAL", "FINANCE_MANAGER", "FINANCE", "Purchase order currency differs from the quotation."),
            new Template("PAYMENT_TERMS_CHANGE", "Payment terms changed", "COMMERCIAL", "paymentTermsDays", "NEQ", null, null, "HIGH", "FINANCE_MANAGER", "FINANCE", "Payment terms differ from the quotation."),
            new Template("FREIGHT_CHANGE", "Freight responsibility changed", "COMMERCIAL", "freightResponsibility", "NEQ", null, null, "MEDIUM", "FINANCE_MANAGER", "FINANCE", "Freight responsibility differs from the quotation."),
            new Template("INCOTERMS_CHANGE", "Incoterms changed", "COMMERCIAL", "incoterms", "NEQ", null, null, "MEDIUM", "FINANCE_MANAGER", "FINANCE", "Incoterms differ from the quotation."),
            new Template("MATERIAL_CHANGE", "Material specification changed", "TECHNICAL", "materialGrade", "NEQ", null, null, "CRITICAL", "ESTIMATION_ENGINEER", "ENGINEERING", "Material grade on the order differs from the quotation."),
            new Template("DRAWING_REVISION_CHANGE", "Drawing revision changed", "TECHNICAL", "drawingRevision", "NEQ", null, null, "HIGH", "QUALITY_ENGINEER", "QUALITY", "Drawing revision differs from the quotation."),
            new Template("DRAWING_ADDED", "Drawing revision not quoted", "TECHNICAL", "drawingRevision", "REQUIRED", null, null, "MEDIUM", "QUALITY_ENGINEER", "QUALITY", "Purchase order specifies a drawing revision the quotation did not."),
            new Template("FINISH_CHANGE", "Finish / surface treatment changed", "TECHNICAL", "finish", "NEQ", null, null, "MEDIUM", "PRODUCTION_MANAGER", "PRODUCTION", "Finish requirement differs from the quotation."),
            new Template("TOLERANCE_CHANGE", "Tolerances changed", "TECHNICAL", "tolerances", "NEQ", null, null, "HIGH", "QUALITY_ENGINEER", "QUALITY", "Tolerance requirements differ from the quotation."),
            new Template("DELIVERY_CHANGE", "Delivery period reduced", "OPERATIONAL", "deliveryDays", "LT", new BigDecimal("10"), null, "HIGH", "PRODUCTION_MANAGER", "PRODUCTION", "Delivery period is shorter than quoted; reductions beyond the threshold require production review."),
            new Template("DELIVERY_LOCATION_CHANGE", "Delivery location changed", "OPERATIONAL", "deliveryLocation", "NEQ", null, null, "LOW", "PRODUCTION_MANAGER", "PRODUCTION", "Delivery location differs from the quotation."),
            new Template("PACKAGING_CHANGE", "Packaging changed", "OPERATIONAL", "packagingInstructions", "NEQ", null, null, "MEDIUM", "PRODUCTION_MANAGER", "PRODUCTION", "Packaging instructions differ from the quotation."),
            new Template("UNIT_MISMATCH", "Unit of measure mismatch", "OPERATIONAL", "unit", "NEQ", null, null, "MEDIUM", "SALES_MANAGER", "SALES", "Unit of measure differs from the quotation."),
            new Template("PART_NUMBER_UNMAPPED", "Customer part number unmapped", "OPERATIONAL", "customerPartNumber", "REQUIRED", null, null, "INFORMATION", "REVIEWER", "SALES", "Customer part number is not mapped to an internal product."),
            new Template("AMBIGUOUS_LINE_MATCH", "Ambiguous line match", "OPERATIONAL", "lineMatch", "REQUIRED", null, null, "INFORMATION", "REVIEWER", "SALES", "Line matching confidence is low; a human should confirm the pairing."),
            new Template("MARGIN_BELOW_TARGET", "Margin below target", "FINANCIAL", "marginPct", "LT", null, null, "CRITICAL", "FINANCE_MANAGER", "FINANCE", "Expected gross margin is below the organization's default target margin.")
    );

    @Transactional(readOnly = true)
    public List<BusinessRule> list() { return repository.findByOrganizationIdOrderByCategoryAscCodeAsc(UserPrincipal.current().organizationId()); }

    public List<RuleRequest> templates() {
        List<RuleRequest> out = new ArrayList<>();
        for (Template t : DEFAULTS) out.add(new RuleRequest(t.code(), t.name(), t.category(), t.description(), t.fieldName(), t.operator(), t.threshold(), t.tolerance(), t.severity(), t.role(), t.dept(), true));
        return out;
    }

    @Transactional
    public BusinessRule update(UUID id, RuleRequest r) {
        BusinessRule b = repository.findById(id).orElseThrow(() -> ApiException.notFound("Business rule"));
        if ("PRICE_VARIANCE".equals(b.getCode()) && ((r.thresholdValue() != null && r.thresholdValue().signum() < 0)
                || (r.tolerancePct() != null && r.tolerancePct().signum() < 0))) throw ApiException.badRequest("Price limits cannot be negative.");
        if (r.name() != null) b.setName(r.name());
        if (r.severity() != null) b.setSeverity(r.severity().toUpperCase());
        if (r.approverRole() != null) b.setApproverRole(r.approverRole().toUpperCase());
        if (r.departmentCode() != null) b.setDepartmentCode(r.departmentCode().toUpperCase());
        if (r.thresholdValue() != null) b.setThresholdValue(r.thresholdValue());
        if (r.tolerancePct() != null) b.setTolerancePct(r.tolerancePct());
        if (r.description() != null) b.setDescription(r.description());
        if (r.isActive() != null) b.setActive(r.isActive());
        return repository.save(b);
    }

    @Transactional
    public BusinessRule toggle(UUID id, boolean active) {
        BusinessRule b = repository.findById(id).orElseThrow(() -> ApiException.notFound("Business rule"));
        b.setActive(active);
        return repository.save(b);
    }

    /** Creates missing default rules for the organization and applies industry-specific thresholds. */
    @Transactional
    public List<BusinessRule> applyIndustryTemplate(String industry) {
        UUID org = UserPrincipal.current().organizationId();
        for (Template t : DEFAULTS) {
            BusinessRule b = repository.findByOrganizationIdAndCode(org, t.code()).orElseGet(BusinessRule::new);
            if (b.getId() == null) {
                b.setCode(t.code());
                b.setName(t.name());
                b.setCategory(t.category());
                b.setDescription(t.description());
                b.setFieldName(t.fieldName());
                b.setOperator(t.operator());
                b.setSeverity(t.severity());
                b.setApproverRole(t.role());
                b.setDepartmentCode(t.dept());
                b.setActive(true);
            }
            if (t.threshold() != null) b.setThresholdValue(t.threshold());
            if (t.tolerance() != null) b.setTolerancePct(industryTolerance(industry, t.code(), t.tolerance()));
            repository.save(b);
        }
        return list();
    }

    @Transactional
    public void seedDefaults(UUID org) {
        com.revcheck.common.context.TenantContext.runAs(org, () -> applyIndustryTemplate("PRECISION_MANUFACTURING"));
    }

    static BigDecimal industryTolerance(String industry, String code, BigDecimal base) {
        if (!"PRICE_VARIANCE".equals(code)) return base;
        return switch (industry == null ? "" : industry.toUpperCase()) {
            case "ELECTRICAL_COMPONENTS", "AUTOMOTIVE_COMPONENTS", "PACKAGING_MANUFACTURERS", "INDUSTRIAL_DISTRIBUTION", "ELECTRONICS_MANUFACTURING" -> new BigDecimal("0.25");
            case "TEXTILE_EXPORTERS", "FURNITURE_MANUFACTURING" -> new BigDecimal("1.00");
            default -> base;
        };
    }
}
