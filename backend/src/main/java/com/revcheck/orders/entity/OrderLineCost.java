package com.revcheck.orders.entity;

import com.revcheck.common.entity.TenantEntity;
import com.revcheck.financial.FinancialCalculator;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

/** Manufacturing cost inputs per PO line (per unit). Source = STANDARD (from product master) or MANUAL. */
@Getter
@Setter
@Entity
@Table(name = "order_line_costs")
public class OrderLineCost extends TenantEntity {
    @Column(name = "purchase_order_line_id", nullable = false, unique = true)
    private UUID purchaseOrderLineId;
    @Column(name = "material_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal materialCost = BigDecimal.ZERO;
    @Column(name = "labour_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal labourCost = BigDecimal.ZERO;
    @Column(name = "machine_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal machineCost = BigDecimal.ZERO;
    @Column(name = "tooling_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal toolingCost = BigDecimal.ZERO;
    @Column(name = "subcontract_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal subcontractCost = BigDecimal.ZERO;
    @Column(name = "packaging_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal packagingCost = BigDecimal.ZERO;
    @Column(name = "logistics_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal logisticsCost = BigDecimal.ZERO;
    @Column(name = "overhead_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal overheadCost = BigDecimal.ZERO;
    @Column(nullable = false)
    private String source = "STANDARD";
    private String notes;

    /** Same components expressed for the calculator, with overhead converted to an equivalent percentage so total() == unitCost(). */
    public FinancialCalculator.CostBreakdown breakdown() {
        BigDecimal base = materialCost.add(labourCost).add(machineCost).add(toolingCost).add(subcontractCost).add(packagingCost).add(logisticsCost);
        BigDecimal pct = base.signum() == 0 ? BigDecimal.ZERO : overheadCost.multiply(FinancialCalculator.HUNDRED).divide(base, 6, java.math.RoundingMode.HALF_UP);
        return new FinancialCalculator.CostBreakdown(materialCost, labourCost, machineCost, toolingCost, subcontractCost, packagingCost, logisticsCost, pct);
    }

    /** Total per-unit cost including the explicit overhead amount. */
    public BigDecimal unitCost() {
        return materialCost.add(labourCost).add(machineCost).add(toolingCost).add(subcontractCost).add(packagingCost).add(logisticsCost).add(overheadCost);
    }

    public void apply(FinancialCalculator.CostBreakdown b) {
        materialCost = FinancialCalculator.nz(b.material());
        labourCost = FinancialCalculator.nz(b.labour());
        machineCost = FinancialCalculator.nz(b.machine());
        toolingCost = FinancialCalculator.nz(b.tooling());
        subcontractCost = FinancialCalculator.nz(b.subcontract());
        packagingCost = FinancialCalculator.nz(b.packaging());
        logisticsCost = FinancialCalculator.nz(b.logistics());
        BigDecimal base = materialCost.add(labourCost).add(machineCost).add(toolingCost).add(subcontractCost).add(packagingCost).add(logisticsCost);
        overheadCost = base.multiply(FinancialCalculator.nz(b.overheadPct())).divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128);
    }
}
