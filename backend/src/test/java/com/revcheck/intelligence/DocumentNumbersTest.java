package com.revcheck.intelligence;

import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DocumentNumbersTest {
    private ExtractedDocument parse(String text) {
        return new FixtureExtractionProvider().extract(new ExtractionInput("order.pdf","application/pdf",text,List.of(),null));
    }
    @Test void quoteHeadingCannotBecomeNumber() {
        var result = parse("QUOTATION\nQuotation Number: QT-2026-000057\nCustomer: Ashoka Works\n");
        assertEquals("QT-2026-000057", result.documentNumber());
        assertEquals("Ashoka Works",result.customer().name());
    }
    @Test void invoiceWithAnOrderReference() {
        var result = parse("INVOICE\nInvoice Number: INV-2026-000038\nPO Number: PO-ASH-2026107");
        assertEquals("INVOICE",result.category());
        assertEquals("INV-2026-000038",result.documentNumber());
    }
    @Test void revisedOrder() {
        var result = parse("REVISED PURCHASE ORDER\nPO Number: PO-ASH-2026107\nRevision: R1");
        assertEquals("PO-ASH-2026107",result.documentNumber());
        assertEquals("R1",result.revisionLabel());
    }
    @Test void overlappingPdfColumns() throws Exception {
        var folder = java.nio.file.Path.of("../sample-documents");
        org.junit.jupiter.api.Assumptions.assumeTrue(java.nio.file.Files.isDirectory(folder));
        var extractor = new DocumentTextExtractor();
        for (String name : List.of("Tata_PO-ASH-2026107_purchase-order.pdf",
                "Ashoka_QT-2026-000057_quotation.pdf", "Ashoka_INV-2026-000038_invoice.pdf")) {
            var source = extractor.parse(name, "application/pdf", java.nio.file.Files.readAllBytes(folder.resolve(name)), 1);
            var lines = parse(source.text()).lines();
            boolean quote = name.contains("quotation");
            assertEquals(quote ? 3 : name.contains("invoice") ? 2 : 1, lines.size(), source.text());
            assertEquals(quote ? 5000 : 10000, lines.get(0).quantity().intValueExact());
            assertEquals("Precision flange DN50 SS304", lines.get(0).description());
            if (quote) assertEquals(2500, lines.get(2).quantity().intValueExact());
        }
    }
}
