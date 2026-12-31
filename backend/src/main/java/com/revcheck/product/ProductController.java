package com.revcheck.product;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.organization.AuditService;
import com.revcheck.product.entity.*;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
public class ProductController {
    private final ProductRepository products;
    private final MaterialRepository materials;
    private final ProductRevisionRepository revisions;
    private final ProductCustomerMappingRepository mappings;
    private final BomItemRepository boms;
    private final SequenceService sequences;
    private final AuditService audit;

    public record ProductRequest(@NotBlank String name, String code, String description, String category, String unit, UUID materialId,
                                 BigDecimal standardCost, BigDecimal labourCost, BigDecimal machineCost, BigDecimal toolingCost, BigDecimal packagingCost,
                                 BigDecimal subcontractCost, BigDecimal overheadPct, String drawingNumber, String drawingRevision, String specification,
                                 String tolerances, String finish, BigDecimal minOrderQty, String status) {}
    public record MaterialRequest(@NotBlank String name, String code, String grade, String specification, String unit, BigDecimal standardCost, BigDecimal densityKgM3, String notes) {}
    public record BomRequest(@NotNull UUID materialId, @NotNull @DecimalMin("0") BigDecimal quantity, String unit, String notes) {}
    public record MappingRequest(@NotNull UUID customerId, String customerPartNumber, String customerDescription, BigDecimal approvedPrice, String currency) {}
    public record RevisionRequest(@NotBlank String revision, String drawingRevision, String changeSummary) {}

    // ── Products ─────────────────────────────────────────────────────────────
    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:read')")
    public ApiResponse<List<Product>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                           @RequestParam(required = false) String q, @RequestParam(required = false) String category,
                                           @RequestParam(defaultValue = "name") String sortBy, @RequestParam(defaultValue = "asc") String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(200, pageSize), Sort.by(Sort.Direction.fromString(sortDir), sortBy));
        if (q != null && !q.isBlank()) {
            return ApiResponse.page(products.search(org, q.trim(), p));
        }
        return ApiResponse.page(products.findByOrganizationId(org, p));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:read')")
    @Transactional(readOnly = true)
    public ApiResponse<ProductDetailView> get(@PathVariable UUID id) {
        Product pr = require(id);
        List<BomItem> bom = boms.findByProductIdOrderBySortOrder(id);
        List<BomView> bomViews = bom.stream().map(b -> new BomView(b.getId(), b.getMaterialId(),
                b.getMaterialId() == null ? null : materials.findById(b.getMaterialId()).map(Material::getName).orElse(null),
                materials.findById(b.getMaterialId() == null ? id : b.getMaterialId()).map(Material::getCode).orElse(null), b.getQuantity(), b.getUnit(), b.getNotes())).toList();
        List<ProductRevision> revs = revisions.findByProductIdOrderByCreatedAtDesc(id);
        List<ProductCustomerMapping> maps = mappings.findByProductId(id);
        return ApiResponse.ok(new ProductDetailView(pr, bomViews, revs, maps));
    }

    public record BomView(UUID id, UUID materialId, String materialName, String materialCode, BigDecimal quantity, String unit, String notes) {}
    public record ProductDetailView(Product product, List<BomView> bom, List<ProductRevision> revisions, List<ProductCustomerMapping> customerMappings) {}

    @PostMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Product> create(@Valid @RequestBody ProductRequest r) {
        UUID org = UserPrincipal.current().organizationId();
        String code = r.code() != null && !r.code().isBlank() ? r.code().trim().toUpperCase() : sequences.next(org, "PRD");
        if (products.findByOrganizationIdAndCodeIgnoreCase(org, code).isPresent()) throw ApiException.conflict("CODE_IN_USE", "Product code " + code + " already exists.");
        Product p = new Product();
        apply(p, r);
        p.setCode(code);
        products.save(p);
        recordRevision(p, p.getRevision(), p.getDrawingRevision(), "Initial revision", null);
        audit.log("PRODUCT_CREATED", "Product", p.getId(), p.getCode(), null, null);
        return ApiResponse.ok(p);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    @Transactional
    public ApiResponse<Product> update(@PathVariable UUID id, @Valid @RequestBody ProductRequest r) {
        Product p = require(id);
        String beforeRev = p.getRevision() + "/" + p.getDrawingRevision();
        apply(p, r);
        if (r.code() != null && !r.code().isBlank()) p.setCode(r.code().trim().toUpperCase());
        products.save(p);
        String afterRev = p.getRevision() + "/" + p.getDrawingRevision();
        if (!beforeRev.equals(afterRev)) recordRevision(p, p.getRevision(), p.getDrawingRevision(), "Updated via product master", null);
        audit.log("PRODUCT_UPDATED", "Product", p.getId(), p.getCode(), null, null);
        return ApiResponse.ok(p);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    @Transactional
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        Product p = require(id);
        boms.deleteByProductId(id);
        products.delete(p);
        audit.log("PRODUCT_DELETED", "Product", id, p.getCode(), null, null);
        return ApiResponse.ok(null);
    }

    @PostMapping("/{id}/revisions")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<ProductRevision> addRevision(@PathVariable UUID id, @Valid @RequestBody RevisionRequest r) {
        Product p = require(id);
        p.setRevision(r.revision().trim());
        p.setDrawingRevision(r.drawingRevision());
        products.save(p);
        return ApiResponse.ok(recordRevision(p, r.revision().trim(), r.drawingRevision(), r.changeSummary(), null));
    }

    @PostMapping("/{id}/bom")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<BomItem> addBom(@PathVariable UUID id, @Valid @RequestBody BomRequest r) {
        require(id);
        BomItem b = new BomItem();
        b.setProductId(id);
        b.setMaterialId(r.materialId());
        b.setQuantity(r.quantity());
        b.setUnit(r.unit() == null ? "KG" : r.unit());
        b.setNotes(r.notes());
        b.setSortOrder(boms.findByProductIdOrderBySortOrder(id).size());
        return ApiResponse.ok(boms.save(b));
    }

    @DeleteMapping("/{id}/bom/{bomId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Void> removeBom(@PathVariable UUID id, @PathVariable UUID bomId) {
        BomItem b = boms.findById(bomId).orElseThrow(() -> ApiException.notFound("BOM item"));
        if (!b.getProductId().equals(id)) throw ApiException.notFound("BOM item");
        boms.delete(b);
        return ApiResponse.ok(null);
    }

    @PostMapping("/{id}/customer-mappings")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<ProductCustomerMapping> addMapping(@PathVariable UUID id, @Valid @RequestBody MappingRequest r) {
        require(id);
        ProductCustomerMapping m = new ProductCustomerMapping();
        m.setProductId(id);
        m.setCustomerId(r.customerId());
        m.setCustomerPartNumber(r.customerPartNumber());
        m.setCustomerDescription(r.customerDescription());
        m.setApprovedPrice(r.approvedPrice());
        m.setCurrency(r.currency() == null ? "INR" : r.currency().toUpperCase());
        return ApiResponse.ok(mappings.save(m));
    }

    @DeleteMapping("/{id}/customer-mappings/{mappingId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Void> removeMapping(@PathVariable UUID id, @PathVariable UUID mappingId) {
        ProductCustomerMapping m = mappings.findById(mappingId).orElseThrow(() -> ApiException.notFound("Mapping"));
        if (!m.getProductId().equals(id)) throw ApiException.notFound("Mapping");
        mappings.delete(m);
        return ApiResponse.ok(null);
    }

    /** CSV columns: code,name,category,unit,standard_cost,labour_cost,machine_cost,drawing_number,drawing_revision,material_grade */
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    @Transactional
    public ApiResponse<ImportResult> importCsv(@RequestParam("file") MultipartFile file) throws Exception {
        if (file.isEmpty()) throw ApiException.badRequest("The uploaded file is empty.");
        UUID org = UserPrincipal.current().organizationId();
        List<String> errors = new ArrayList<>();
        int created = 0, updated = 0;
        try (BufferedReader br = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String header = br.readLine();
            if (header == null) throw ApiException.badRequest("CSV header row missing.");
            String[] cols = header.split(",");
            int i = indexOf(cols, "code"), n = indexOf(cols, "name"), c = indexOf(cols, "category"), u = indexOf(cols, "unit"),
                    sc = indexOf(cols, "standard_cost"), lc = indexOf(cols, "labour_cost"), mc = indexOf(cols, "machine_cost"),
                    dn = indexOf(cols, "drawing_number"), dr = indexOf(cols, "drawing_revision"), mg = indexOf(cols, "material_grade");
            if (n < 0) throw ApiException.badRequest("CSV must include a 'name' column.");
            String line; int row = 1;
            while ((line = br.readLine()) != null) {
                row++;
                if (line.isBlank()) continue;
                String[] f = parseCsv(line);
                try {
                    String name = f[n].trim();
                    if (name.isEmpty()) throw new IllegalArgumentException("name is empty");
                    String code = i >= 0 && f.length > i && !f[i].isBlank() ? f[i].trim().toUpperCase() : "PRD-" + row + "-" + UUID.randomUUID().toString().substring(0, 6);
                    Product p = products.findByOrganizationIdAndCodeIgnoreCase(org, code).orElseGet(Product::new);
                    boolean isNew = p.getId() == null;
                    p.setOrganizationId(org);
                    p.setCode(code);
                    p.setName(name);
                    if (c >= 0 && f.length > c) p.setCategory(f[c].trim());
                    if (u >= 0 && f.length > u && !f[u].isBlank()) p.setUnit(f[u].trim());
                    if (sc >= 0 && f.length > sc && !f[sc].isBlank()) p.setStandardCost(new BigDecimal(f[sc].trim()));
                    if (lc >= 0 && f.length > lc && !f[lc].isBlank()) p.setLabourCost(new BigDecimal(f[lc].trim()));
                    if (mc >= 0 && f.length > mc && !f[mc].isBlank()) p.setMachineCost(new BigDecimal(f[mc].trim()));
                    if (dn >= 0 && f.length > dn) p.setDrawingNumber(f[dn].trim());
                    if (dr >= 0 && f.length > dr) p.setDrawingRevision(f[dr].trim());
                    if (mg >= 0 && f.length > mg && !f[mg].isBlank()) p.setSpecification("Material: " + f[mg].trim());
                    products.save(p);
                    if (isNew) created++; else updated++;
                } catch (Exception ex) {
                    errors.add("Row " + row + ": " + ex.getMessage());
                }
            }
        }
        audit.log("PRODUCTS_IMPORTED", "Product", null, created + " created, " + updated + " updated", null, null);
        return ApiResponse.ok(new ImportResult(created, updated, errors));
    }

    public record ImportResult(int created, int updated, List<String> errors) {}

    @GetMapping(value = "/export.csv", produces = "text/csv")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:read')")
    public ResponseEntity<String> exportCsv() {
        UUID org = UserPrincipal.current().organizationId();
        StringBuilder sb = new StringBuilder("code,name,category,unit,standard_cost,labour_cost,machine_cost,drawing_number,drawing_revision,revision\n");
        for (Product p : products.findByOrganizationId(org)) {
            sb.append(csv(p.getCode())).append(',').append(csv(p.getName())).append(',').append(csv(p.getCategory())).append(',').append(csv(p.getUnit())).append(',')
              .append(num(p.getStandardCost())).append(',').append(num(p.getLabourCost())).append(',').append(num(p.getMachineCost())).append(',')
              .append(csv(p.getDrawingNumber())).append(',').append(csv(p.getDrawingRevision())).append(',').append(csv(p.getRevision())).append('\n');
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=products.csv").contentType(MediaType.parseMediaType("text/csv")).body(sb.toString());
    }

    // ── Materials ─────────────────────────────────────────────────────────────
    @GetMapping("/materials")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:read')")
    public ApiResponse<List<Material>> materialsList(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize, @RequestParam(required = false) String q) {
        UUID org = UserPrincipal.current().organizationId();
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(200, pageSize), Sort.by("name"));
        if (q == null || q.isBlank()) return ApiResponse.page(materials.findByOrganizationId(org, p));
        return ApiResponse.page(materials.findByOrganizationIdAndNameContainingIgnoreCaseOrOrganizationIdAndCodeContainingIgnoreCase(org, q, org, q, p));
    }

    @PostMapping("/materials")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Material> createMaterial(@Valid @RequestBody MaterialRequest r) {
        UUID org = UserPrincipal.current().organizationId();
        String code = r.code() != null && !r.code().isBlank() ? r.code().trim().toUpperCase() : sequences.next(org, "MAT");
        if (materials.findByOrganizationIdAndCodeIgnoreCase(org, code).isPresent()) throw ApiException.conflict("CODE_IN_USE", "Material code " + code + " already exists.");
        Material m = new Material();
        applyMaterial(m, r);
        m.setOrganizationId(org);
        m.setCode(code);
        return ApiResponse.ok(materials.save(m));
    }

    @PutMapping("/materials/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Material> updateMaterial(@PathVariable UUID id, @Valid @RequestBody MaterialRequest r) {
        Material m = materials.findById(id).orElseThrow(() -> ApiException.notFound("Material"));
        applyMaterial(m, r);
        if (r.code() != null && !r.code().isBlank()) m.setCode(r.code().trim().toUpperCase());
        return ApiResponse.ok(materials.save(m));
    }

    @DeleteMapping("/materials/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:products:write')")
    public ApiResponse<Void> deleteMaterial(@PathVariable UUID id) {
        Material m = materials.findById(id).orElseThrow(() -> ApiException.notFound("Material"));
        materials.delete(m);
        return ApiResponse.ok(null);
    }

    // ── helpers ───────────────────────────────────────────────────────────────
    private void apply(Product p, ProductRequest r) {
        p.setName(r.name().trim());
        p.setDescription(r.description());
        p.setCategory(r.category());
        if (r.unit() != null && !r.unit().isBlank()) p.setUnit(r.unit());
        p.setMaterialId(r.materialId());
        p.setStandardCost(nz(r.standardCost()));
        p.setLabourCost(nz(r.labourCost()));
        p.setMachineCost(nz(r.machineCost()));
        p.setToolingCost(nz(r.toolingCost()));
        p.setPackagingCost(nz(r.packagingCost()));
        p.setSubcontractCost(nz(r.subcontractCost()));
        p.setOverheadPct(nz(r.overheadPct()));
        p.setDrawingNumber(r.drawingNumber());
        p.setDrawingRevision(r.drawingRevision());
        p.setSpecification(r.specification());
        p.setTolerances(r.tolerances());
        p.setFinish(r.finish());
        p.setMinOrderQty(r.minOrderQty() == null ? BigDecimal.ONE : r.minOrderQty());
        p.setStatus(r.status() == null ? "ACTIVE" : r.status());
    }

    private void applyMaterial(Material m, MaterialRequest r) {
        m.setName(r.name().trim());
        m.setGrade(r.grade());
        m.setSpecification(r.specification());
        m.setUnit(r.unit() == null || r.unit().isBlank() ? "KG" : r.unit());
        m.setStandardCost(r.standardCost());
        m.setDensityKgM3(r.densityKgM3());
        m.setNotes(r.notes());
    }

    private ProductRevision recordRevision(Product p, String rev, String drawingRev, String summary, UUID by) {
        ProductRevision pr = new ProductRevision();
        pr.setProductId(p.getId());
        pr.setRevision(rev);
        pr.setDrawingRevision(drawingRev);
        pr.setChangeSummary(summary);
        pr.setChangedBy(by);
        return revisions.save(pr);
    }

    private Product require(UUID id) {
        Product p = products.findById(id).orElseThrow(() -> ApiException.notFound("Product"));
        if (!p.getOrganizationId().equals(UserPrincipal.current().organizationId())) throw ApiException.notFound("Product");
        return p;
    }

    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }
    private static String num(BigDecimal v) { return v == null ? "" : v.toPlainString(); }
    private static String csv(String v) { return v == null ? "" : "\"" + v.replace("\"", "\"\"") + "\""; }
    private static int indexOf(String[] cols, String name) { for (int i = 0; i < cols.length; i++) if (cols[i].trim().equalsIgnoreCase(name)) return i; return -1; }

    private static String[] parseCsv(String line) {
        List<String> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean quoted = false;
        for (char ch : line.toCharArray()) {
            if (ch == '"') { quoted = !quoted; continue; }
            if (ch == ',' && !quoted) { out.add(cur.toString()); cur.setLength(0); continue; }
            cur.append(ch);
        }
        out.add(cur.toString());
        return out.toArray(new String[0]);
    }
}
