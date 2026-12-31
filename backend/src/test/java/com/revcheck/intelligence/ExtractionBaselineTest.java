package com.revcheck.intelligence;

import org.junit.jupiter.api.Test;
import java.nio.file.Files;
import java.nio.file.Path;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

/** Reproducible regression checks, not a population accuracy estimate. No external calls. */
class ExtractionBaselineTest {
    record Label(String file, String number, int terms, int qty, String price) {}

    @Test void compareFixtureToDocumentLabels() throws Exception {
        var samples = List.of(
            new Label("Ashoka_QT-2026-000042_quotation.pdf","QT-2026-000042",30,10000,"150"),
            new Label("Ashoka_QT-2026-000057_quotation.pdf","QT-2026-000057",30,5000,"150"),
            new Label("Tata_PO-ASH-2026107_purchase-order.pdf","PO-ASH-2026107",90,10000,"135"),
            new Label("Tata_PO-ASH-2026107_revised-R1.pdf","PO-ASH-2026107",60,10000,"148"),
            new Label("Ashoka_INV-2026-000038_invoice.pdf","INV-2026-000038",30,10000,"150"),
            new Label("RenaultNissanAutomotiveIndia_PO-ASH-2026158_purchase-order.pdf","PO-ASH-2026158",60,5000,"142"),
            new Label("Bharat_PO-ASH-2026142_scanned.pdf","PO-ASH-2026142",45,2500,"98.5"));
        Path folder = Path.of("../sample-documents");
        org.junit.jupiter.api.Assumptions.assumeTrue(Files.isDirectory(folder));
        int hits = 0;
        for (Label sample : samples) {
            var source = new DocumentTextExtractor().parse(sample.file(), "application/pdf",
                    Files.readAllBytes(folder.resolve(sample.file())), 1);
            ExtractedDocument doc = new FixtureExtractionProvider().extract(
                    new ExtractionInput(sample.file(),"application/pdf",source.text(),List.of(),null));
            var first = doc.lines()==null || doc.lines().isEmpty() ? null : doc.lines().getFirst();
            boolean[] match = { sample.number().equals(doc.documentNumber()), "INR".equals(doc.currency()),
                    Integer.valueOf(sample.terms()).equals(doc.paymentTermsDays()),
                    first!=null && first.quantity()!=null && first.quantity().compareTo(BigDecimal.valueOf(sample.qty()))==0,
                    first!=null && first.unitPrice()!=null && first.unitPrice().compareTo(new BigDecimal(sample.price()))==0 };
            for (int i=0;i<match.length;i++) {
                if (match[i]) hits++;
                else System.out.println(sample.file()+" missed "+List.of("number","currency","terms","first quantity","first price").get(i));
            }
        }
        System.out.println("Fixture field matches: "+hits+"/"+(samples.size()*5));
        assertEquals(35,hits);
    }
}
