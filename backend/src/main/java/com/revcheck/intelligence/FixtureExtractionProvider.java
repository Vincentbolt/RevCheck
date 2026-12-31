package com.revcheck.intelligence;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic development fallback used when no AI provider is configured (revcheck.ai.provider=fixture).
 * Parses text-layer documents (PDF text, CSV, Excel, DOCX, EML) with regular expressions and table heuristics.
 * Results are clearly labelled mode=FIXTURE / provider=HEURISTIC in the UI and are never presented as AI output.
 * Scanned images are not OCR'd here (no local OCR engine) — such documents are reported as needing a vision-capable provider.
 */
@Slf4j
@Component
public class FixtureExtractionProvider implements AiProvider {

    private static final String NUMBER_SUFFIX = "\\h*(?:number|no\\.?|ref)?\\h*[:#-]?\\h*(?!date\\b|number\\b|revision\\b|order\\b)([A-Z0-9][A-Z0-9/_.-]{2,})";
    private static final Pattern PO_NUMBER = Pattern.compile("(?i)\\b(?:PO\\b|P\\.O\\.|purchase\\h+order)" + NUMBER_SUFFIX);
    private static final Pattern QUOTE_NUMBER = Pattern.compile("(?i)\\b(?:quotation|quote|qtn)\\b" + NUMBER_SUFFIX);
    private static final Pattern INVOICE_NUMBER = Pattern.compile("(?i)\\b(?:invoice|inv)\\b" + NUMBER_SUFFIX);
    private static final Pattern REVISON_LABEL = Pattern.compile("(?i)\\b(?:revision|rev\\.?)\\s*[:#\\-]?\\s*(R\\d+|ORIGINAL|ORIGINAL PO|AMENDED|REVISED|[A-Z]\\d{1,2})\\b");
    private static final Pattern ORDER_DATE = Pattern.compile("(?i)\\b(?:PO|order|quotation|quote|invoice|issue)\\s*date\\s*[:#\\-]?\\s*([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{1,2}\\s+[A-Za-z]{3,9}\\s+[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})");
    private static final Pattern ANY_DATE = Pattern.compile("\\b([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{1,2}\\s+[A-Za-z]{3,9}\\s+[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})\\b");
    private static final Pattern CURRENCY = Pattern.compile("(?i)\\bcurrency\\s*[:\\-]?\\s*(INR|USD|EUR|GBP|AED|JPY|SGD|CAD|AUD|₹|\\$|€|£)");
    private static final Pattern PAYMENT = Pattern.compile("(?i)\\bpayment\\s*terms?\\s*[:\\-]?\\s*(?:net\\s*)?(\\d{1,3})\\s*days?|(?i)\\bnet\\s*(\\d{1,3})\\b");
    private static final Pattern DELIVERY_DAYS = Pattern.compile("(?i)\\bdelivery\\s*(?:period|terms|within|lead\\s*time)?\\s*[:\\-]?\\s*(?:within\\s*)?(\\d{1,3})\\s*days?|(?i)\\blead\\s*time\\s*[:\\-]?\\s*(\\d{1,3})\\s*days?");
    private static final Pattern DELIVERY_DATE = Pattern.compile("(?i)\\bdelivery\\s*date\\s*[:\\-]?\\s*([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{1,2}\\s+[A-Za-z]{3,9}\\s+[0-9]{4})");
    private static final Pattern DELIVERY_LOCATION = Pattern.compile("(?i)\\bdelivery\\s*(?:location|address|at|to)\\s*[:\\-]?\\s*(.+)$");
    private static final Pattern INCOTERMS = Pattern.compile("(?i)\\bincoterms?\\s*[:\\-]?\\s*([A-Z]{3,4}(?:\\s+[A-Za-z ,]+)?)");
    private static final Pattern FREIGHT = Pattern.compile("(?i)\\bfreight\\s*(?:responsibility|charges)?\\s*[:\\-]?\\s*(buyer|seller|customer|supplier)");
    private static final Pattern PACKAGING = Pattern.compile("(?i)\\bpackaging\\s*[:\\-]?\\s*(.+)$");
    private static final Pattern CUSTOMER = Pattern.compile("(?im)^\\s*(?:customer|buyer|sold\\s*to|bill\\s*to|customer\\s*name)\\s*[:\\-]\\s*(.+)$");
    private static final Pattern SUPPLIER = Pattern.compile("(?im)^\\s*(?:supplier|vendor|seller|manufactured\\s*by|from)\\s*[:\\-]\\s*(.+)$");
    private static final Pattern DISCOUNT = Pattern.compile("(?i)\\bdiscount\\s*[:\\-]?\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*%");
    private static final Pattern TAX = Pattern.compile("(?i)\\b(?:GST|VAT|tax)\\s*(?:rate)?\\s*[:\\-]?\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*%");
    private static final Pattern NOTES = Pattern.compile("(?im)^\\s*(?:notes?|remarks?|special\\s*instructions)\\s*[:\\-]\\s*(.+)$");
    private static final Pattern SHIPPING = Pattern.compile("(?i)\\b(?:shipping|freight)\\s*charges?\\s*[:\\-]?\\s*(?:₹|\\$|€|£|INR|USD|EUR|GBP|AED)?\\s*([\\d,]+(?:\\.\\d+)?)");
    private static final Pattern TOOLING = Pattern.compile("(?i)\\btooling\\s*(?:charges?|cost)?\\s*[:\\-]?\\s*(?:₹|\\$|€|£|INR|USD|EUR|GBP|AED)?\\s*([\\d,]+(?:\\.\\d+)?)");
    private static final Pattern PART_LIKE = Pattern.compile("^[A-Z]{1,5}[A-Z0-9]*[-/][A-Z0-9\\-/]+$|^[A-Z]{2,}\\d{2,}[A-Z0-9\\-]*$");
    private static final Pattern NUMBER = Pattern.compile("^[\\d,]+(?:\\.\\d+)?$");
    private static final Set<String> UNITS = Set.of("PCS", "PC", "EA", "NOS", "NO", "KG", "KGS", "GM", "GMS", "MTR", "M", "MM", "LTR", "L", "SET", "SETS", "BOX", "BOXES", "UNITS", "UNIT", "SQM", "SQFT", "TON", "TONS", "MT", "HRS", "HOUR", "HOURS");
    private static final Pattern MATERIAL_LIKE = Pattern.compile("^(SS\\d{3,4}[A-Z]*|MS|EN\\s?\\d+|IS\\s?\\d{3,4}|ASTM\\s?[A-Z0-9]+|AISI\\s?\\d+|AL\\s?\\d{3,4}|EN-?\\d+[A-Z0-9]*|SAE\\s?\\d+|GI|CRCA|HR|SS\\d{3}L?|DUPLEX|TITANIUM|BRASS|COPPER|ALUMINIUM|ALUMINUM|AL\\d{3,4}[A-Z]*|ABS|POM|NYLON|PP|PE|PC|PVC|FR4|[A-Z]{1,4}-?\\d{3,4}[A-Z]{0,3})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern DRAWING_LIKE = Pattern.compile("^(?:DRG|DWG|DRW|D)[-_]?\\d+[A-Z0-9\\-]*$|^[A-Z]{2,5}-\\d{3,6}$", Pattern.CASE_INSENSITIVE);
    private static final Pattern REV_LIKE = Pattern.compile("^(?:REV\\.?\\s*)?([A-Z]\\d{1,2}|[A-Z])$");
    private static final DateTimeFormatter[] DATES = {
            DateTimeFormatter.ofPattern("d-M-yyyy"), DateTimeFormatter.ofPattern("d/M/yyyy"), DateTimeFormatter.ofPattern("d.M.yyyy"),
            DateTimeFormatter.ofPattern("d-M-yy"), DateTimeFormatter.ofPattern("d/M/yy"),
            DateTimeFormatter.ofPattern("d MMM yyyy"), DateTimeFormatter.ofPattern("d MMMM yyyy"), DateTimeFormatter.ofPattern("d-MMM-yyyy"),
            DateTimeFormatter.ofPattern("yyyy-MM-dd")};

    @Override public String id() { return "HEURISTIC"; }
    @Override public String model() { return "fixture-rules-" + PromptCatalog.EXTRACTION_VERSION; }
    @Override public boolean available() { return true; }

    @Override
    public ExtractedDocument extract(ExtractionInput input) {
        if (!input.hasText()) {
            throw new IllegalStateException("Scanned or image-based document: text could not be read locally. Configure a vision-capable AI provider (revcheck.ai.provider=openai) to process it.");
        }
        String text = input.textContent();
        String[] pages = text.split("\f");
        Map<String, Double> conf = new LinkedHashMap<>();
        String category = classify(input.filename(), text);
        String docNumber = switch (category) {
            case "QUOTATION", "RFQ" -> find(QUOTE_NUMBER, text);
            case "INVOICE" -> find(INVOICE_NUMBER, text);
            case "PURCHASE_ORDER", "REVISED_PURCHASE_ORDER" -> find(PO_NUMBER, text);
            default -> null;
        };
        String revision = find(REVISON_LABEL, text);
        LocalDate orderDate = date(find(ORDER_DATE, text));
        if (orderDate == null && (category.equals("PURCHASE_ORDER") || category.equals("REVISED_PURCHASE_ORDER") || category.equals("INVOICE"))) orderDate = date(find(ANY_DATE, firstLines(text, 40)));
        String currency = currency(find(CURRENCY, text));
        Integer payment = firstInt(PAYMENT, text);
        Integer deliveryDays = firstInt(DELIVERY_DAYS, text);
        LocalDate deliveryDate = date(find(DELIVERY_DATE, text));
        String location = find(DELIVERY_LOCATION, text);
        String incoterms = find(INCOTERMS, text);
        String freight = find(FREIGHT, text);
        String packaging = find(PACKAGING, text);
        String notes = find(NOTES, text);
        BigDecimal discount = decimal(find(DISCOUNT, text));
        BigDecimal tax = decimal(find(TAX, text));
        BigDecimal shipping = decimal(find(SHIPPING, text));
        BigDecimal tooling = decimal(find(TOOLING, text));
        String customerName = find(CUSTOMER, text);

        List<ExtractedDocument.Line> lines = new ArrayList<>();
        boolean tabular = false;
        for (int p = 0; p < pages.length; p++) {
            String[] rows = pages[p].split("\\r?\\n");
            String[] header = null;
            for (String raw : rows) {
                String row = raw.trim();
                if (row.isEmpty()) continue;
                if (row.contains("|")) {
                    String[] cells = Arrays.stream(row.split("\\|")).map(String::trim).toArray(String[]::new);
                    String joined = row.toLowerCase();
                    if (joined.contains("part") && (joined.contains("qty") || joined.contains("quantity")) && joined.contains("price")) { header = cells; tabular = true; continue; }
                    if (header != null && cells.length >= 4) { ExtractedDocument.Line l = tabular(header, cells, p + 1); if (l != null) { lines.add(l); continue; } }
                }
                ExtractedDocument.Line l = freeform(row, p + 1);
                if (l != null) lines.add(l);
            }
        }

        put(conf, "documentNumber", docNumber); put(conf, "currency", currency); put(conf, "paymentTermsDays", payment); put(conf, "deliveryDays", deliveryDays);
        put(conf, "orderDate", orderDate); put(conf, "customer", customerName); put(conf, "packagingInstructions", packaging);
        double overall = conf.isEmpty() ? 0.3 : conf.values().stream().mapToDouble(Double::doubleValue).average().orElse(0.3);
        if (!lines.isEmpty()) overall = Math.min(0.98, overall * 0.6 + 0.9 * 0.4);
        return new ExtractedDocument(category, docNumber, revision == null ? null : revision.toUpperCase(), orderDate, currency, payment, deliveryDate,
                deliveryDays, location, incoterms == null ? null : incoterms.toUpperCase(), freight == null ? null : freight.toUpperCase(),
                packaging, notes, discount, tax, shipping, tooling,
                new ExtractedDocument.CustomerRef(customerName, null, null, null), lines, conf, Math.round(overall * 100) / 100.0,
                "Extracted with the deterministic development parser (fixture mode), not an AI model.");
    }

    private ExtractedDocument.Line tabular(String[] header, String[] cells, int page) {
        Map<String, String> m = new HashMap<>();
        for (int i = 0; i < header.length && i < cells.length; i++) {
            String h = header[i].toLowerCase().replaceAll("[^a-z ]", "").trim();
            if (!h.isBlank()) m.put(h, cells[i]);
        }
        String desc = pick(m, "description", "item description", "product", "item", "description of goods");
        String qtyS = pick(m, "qty", "quantity", "order qty", "ordered quantity");
        String priceS = pick(m, "unit price", "price", "rate", "unit rate");
        if (desc == null || qtyS == null || priceS == null) return null;
        BigDecimal qty = decimal(qtyS.replaceAll("[^0-9.]", "")), price = decimal(priceS.replaceAll("[^0-9.]", ""));
        if (qty == null || price == null) return null;
        return new ExtractedDocument.Line(desc, pick(m, "part number", "part no", "part", "item code", "product code"), pick(m, "customer part number", "customer part no", "cpn"),
                qty, unit(pick(m, "uom", "unit")), price, decimal(nz(pick(m, "discount", "discount %"))), pick(m, "material", "material grade", "grade"),
                pick(m, "drawing number", "drawing no", "drawing"), pick(m, "drawing rev", "revision", "rev"), pick(m, "finish", "surface treatment", "coating"), pick(m, "tolerance", "tolerances"),
                0.92, page);
    }

    private ExtractedDocument.Line freeform(String row, int page) {
        if (row.length() < 8 || row.toLowerCase().startsWith("total") || row.toLowerCase().startsWith("subtotal") || row.toLowerCase().startsWith("grand total")) return null;
        String[] t = row.split("\\s{2,}|\\t+");
        if (t.length < 4) t = row.split("\\s+");
        int qtyIdx = -1;
        for (int i = 1; i < t.length - 2; i++) {
            if (NUMBER.matcher(t[i]).matches() && i + 1 < t.length && UNITS.contains(t[i + 1].toUpperCase().replaceAll("[^A-Z]", ""))) { qtyIdx = i; break; }
        }
        if (qtyIdx < 0) return null;
        int after = qtyIdx + 2;
        if (after >= t.length || !NUMBER.matcher(t[after]).matches()) return null;
        BigDecimal qty = decimal(t[qtyIdx]), price = decimal(t[after]);
        if (qty == null || price == null || price.signum() <= 0) return null;
        String part = null, desc = "";
        int start = 0;
        if (t[0].matches("[0-9]{1,3}")) start = 1; // row index
        if (start < qtyIdx && PART_LIKE.matcher(t[start]).matches()) { part = t[start]; start++; }
        StringBuilder d = new StringBuilder();
        for (int i = start; i < qtyIdx; i++) d.append(t[i]).append(' ');
        desc = d.toString().trim();
        String material = null, drawing = null, rev = null, finish = null;
        List<String> tail = new ArrayList<>(Arrays.asList(t).subList(after + 1, t.length));
        for (int i = 0; i < tail.size(); i++) {
            String x = tail.get(i);
            if (material == null && MATERIAL_LIKE.matcher(x).matches()) { material = x; continue; }
            if (drawing == null && DRAWING_LIKE.matcher(x).matches()) { drawing = x; continue; }
            if (rev == null) { Matcher m = REV_LIKE.matcher(x); if (m.matches()) { rev = m.group(1); continue; } }
            if (x.equalsIgnoreCase("REV") && i + 1 < tail.size()) { rev = tail.get(++i); continue; }
            if (finish == null && x.length() > 2) finish = x;
        }
        if (desc.isEmpty()) desc = part == null ? row : part;
        return new ExtractedDocument.Line(desc, part, null, qty, unit(t[qtyIdx + 1]), price, null, material, drawing, rev, finish, null, 0.86, page);
    }

    // ───────────────────────── helpers ─────────────────────────

    static String classify(String filename, String text) {
        String s = (filename + "\n" + firstLines(text, 60)).toUpperCase();
        String heading = text.stripLeading().lines().findFirst().orElse("").toUpperCase(Locale.ROOT);
        if (heading.startsWith("INVOICE") || heading.startsWith("TAX INVOICE")) return "INVOICE";
        if (heading.startsWith("RFQ") || heading.startsWith("REQUEST FOR QUOTATION")) return "RFQ";
        if (heading.startsWith("QUOTATION") || heading.startsWith("QUOTE ")) return "QUOTATION";
        if (heading.startsWith("REVISED PURCHASE ORDER")) return "REVISED_PURCHASE_ORDER";
        if (heading.startsWith("PURCHASE ORDER") && !heading.contains("REVISED")) return "PURCHASE_ORDER";
        boolean po = s.contains("PURCHASE ORDER") || s.contains("PO NUMBER") || s.contains("PO NO") || s.contains("PO #");
        boolean revised = s.contains("REVISED") || s.contains("AMENDED") || s.contains("REVISION");
        if (po && revised) return "REVISED_PURCHASE_ORDER";
        if (po) return "PURCHASE_ORDER";
        if (s.contains("QUOTATION") || s.contains("QUOTE") || s.contains("QTN")) return "QUOTATION";
        if (s.contains("REQUEST FOR QUOTATION") || s.contains("RFQ")) return "RFQ";
        if (s.contains("INVOICE")) return "INVOICE";
        if (s.contains("CREDIT NOTE")) return "CREDIT_NOTE";
        if (s.contains("BILL OF MATERIALS") || s.contains("BOM")) return "BOM";
        if (s.contains("DRAWING") || s.contains("DWG")) return "ENGINEERING_DRAWING";
        if (s.contains("DELIVERY INSTRUCTION") || s.contains("DELIVERY SCHEDULE")) return "DELIVERY_INSTRUCTION";
        if (s.contains("INSPECTION")) return "INSPECTION_REQUIREMENT";
        if (s.contains("AGREEMENT")) return "COMMERCIAL_AGREEMENT";
        return "CUSTOMER_AMENDMENT";
    }

    private static String firstLines(String text, int n) {
        String[] lines = text.split("\\r?\\n");
        return String.join("\n", Arrays.asList(lines).subList(0, Math.min(n, lines.length)));
    }

    private static String find(Pattern p, String text) {
        Matcher m = p.matcher(text);
        if (!m.find()) return null;
        for (int g = m.groupCount(); g >= 1; g--) if (m.group(g) != null) return m.group(g).trim();
        return m.group().trim();
    }

    private static Integer firstInt(Pattern p, String text) {
        Matcher m = p.matcher(text);
        if (!m.find()) return null;
        for (int g = 1; g <= m.groupCount(); g++) if (m.group(g) != null) return Integer.parseInt(m.group(g));
        return null;
    }

    private static LocalDate date(String s) {
        if (s == null) return null;
        for (DateTimeFormatter f : DATES) {
            try { return LocalDate.parse(s.trim().replace("/", "-").replace(".", "-").toUpperCase().replaceAll("\\s+", " "), f); } catch (Exception ignored) {}
            try { return LocalDate.parse(s.trim(), f); } catch (Exception ignored) {}
        }
        return null;
    }

    private static String currency(String s) {
        if (s == null) return null;
        return switch (s.trim().toUpperCase()) { case "₹" -> "INR"; case "$" -> "USD"; case "€" -> "EUR"; case "£" -> "GBP"; default -> s.trim().toUpperCase(); };
    }

    private static BigDecimal decimal(String s) { if (s == null) return null; try { return new BigDecimal(s.replace(",", "")); } catch (Exception e) { return null; } }

    private static String unit(String u) { return u == null || u.isBlank() ? "PCS" : u.trim().toUpperCase(); }

    private static String pick(Map<String, String> m, String... keys) {
        for (String k : keys) if (m.containsKey(k) && !m.get(k).isBlank()) return m.get(k);
        return null;
    }

    private static String nz(String s) { return s == null ? null : s.replaceAll("[^0-9.]", ""); }

    private static void put(Map<String, Double> conf, String key, Object value) { if (value != null) conf.put(key, 0.93); }
}
