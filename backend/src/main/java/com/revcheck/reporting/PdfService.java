package com.revcheck.reporting;

import com.lowagie.text.*;
import com.lowagie.text.pdf.*;
import com.revcheck.quotation.QuotationService;
import com.revcheck.customer.entity.Customer;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/** PDF rendering with OpenPDF: customer-facing quotations, comparison reports and executive summaries. */
@Service
public class PdfService {
    private static final Font H1 = new Font(Font.HELVETICA, 18, Font.BOLD, Color.BLACK);
    private static final Font H2 = new Font(Font.HELVETICA, 12, Font.BOLD, Color.BLACK);
    private static final Font BODY = new Font(Font.HELVETICA, 9, Font.NORMAL, Color.BLACK);
    private static final Font SMALL = new Font(Font.HELVETICA, 8, Font.NORMAL, Color.DARK_GRAY);
    private static final Color VIOLET = new Color(0x8a, 0x05, 0xff);

    public byte[] quotation(String orgName, QuotationService.Detail d) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 40, 40, 40, 40);
            PdfWriter.getInstance(doc, out);
            doc.open();
            PdfPTable head = new PdfPTable(2); head.setWidthPercentage(100);
            PdfPCell c = new PdfPCell(new Phrase(orgName, H1)); c.setBorder(0); c.setBorderColorBottom(VIOLET); c.setBorderWidthBottom(2); head.addCell(c);
            String meta = "QUOTATION " + d.quotation().getNumber() + "  ·  Version " + d.current().getVersion() + "\n"
                    + "Date: " + DateTimeFormatter.ofPattern("dd MMM yyyy").format(d.current().getCreatedAt().atZone(java.time.ZoneOffset.UTC)) + "\n"
                    + "Valid until: " + (d.current().getValidUntil() == null ? "—" : d.current().getValidUntil()) + "\nStatus: " + d.current().getStatus();
            PdfPCell c2 = new PdfPCell(new Phrase(meta, SMALL)); c2.setBorder(0); c2.setHorizontalAlignment(Element.ALIGN_RIGHT); head.addCell(c2);
            doc.add(head);
            doc.add(Chunk.NEWLINE);
            Customer cu = d.customer();
            doc.add(new Paragraph("To: " + (cu == null ? "—" : cu.getName()) + (cu == null || cu.getEmail() == null ? "" : "  ·  " + cu.getEmail()), BODY));
            doc.add(new Paragraph("Payment terms: " + (d.current().getPaymentTermsDays() == null ? "—" : d.current().getPaymentTermsDays() + " days")
                    + "    Delivery: " + (d.current().getDeliveryDays() == null ? "—" : d.current().getDeliveryDays() + " days")
                    + (d.current().getDeliveryLocation() == null ? "" : " to " + d.current().getDeliveryLocation()) + "    Currency: " + d.current().getCurrency(), BODY));
            doc.add(Chunk.NEWLINE);
            PdfPTable t = new PdfPTable(new float[]{6, 38, 10, 8, 14, 14});
            t.setWidthPercentage(100);
            for (String h : new String[]{"#", "Description", "Qty", "Unit", "Unit price", "Amount"}) {
                PdfPCell cell = new PdfPCell(new Phrase(h, H2)); cell.setBackgroundColor(new Color(0xf2, 0xec, 0xfb)); cell.setPadding(5); t.addCell(cell);
            }
            int i = 1;
            for (var l : d.lines()) {
                String desc = l.getDescription() + (l.getPartNumber() == null ? "" : "\n" + l.getPartNumber()) + (l.getMaterialGrade() == null ? "" : " · " + l.getMaterialGrade())
                        + (l.getDrawingNumber() == null ? "" : " · Drawing " + l.getDrawingNumber() + (l.getDrawingRevision() == null ? "" : " Rev " + l.getDrawingRevision()));
                t.addCell(cell(String.valueOf(i++))); t.addCell(cell(desc)); t.addCell(cell(l.getQuantity().stripTrailingZeros().toPlainString()));
                t.addCell(cell(l.getUnit())); t.addCell(cell(l.getUnitPrice().toPlainString())); t.addCell(cell(l.getLineTotal().toPlainString()));
            }
            doc.add(t);
            doc.add(Chunk.NEWLINE);
            PdfPTable tot = new PdfPTable(2); tot.setWidthPercentage(50); tot.setHorizontalAlignment(Element.ALIGN_RIGHT);
            tot.addCell(cell("Subtotal")); tot.addCell(cell(d.current().getSubtotal().toPlainString()));
            if (d.current().getDiscountAmount().signum() != 0) { tot.addCell(cell("Discount (" + d.current().getDiscountPct() + "%)")); tot.addCell(cell("-" + d.current().getDiscountAmount().toPlainString())); }
            if (d.current().getToolingCharge().signum() != 0) { tot.addCell(cell("Tooling charges")); tot.addCell(cell(d.current().getToolingCharge().toPlainString())); }
            if (d.current().getPackagingCharge().signum() != 0) { tot.addCell(cell("Packaging")); tot.addCell(cell(d.current().getPackagingCharge().toPlainString())); }
            if (d.current().getShippingCharge().signum() != 0) { tot.addCell(cell("Shipping")); tot.addCell(cell(d.current().getShippingCharge().toPlainString())); }
            if (d.current().getTaxAmount().signum() != 0) { tot.addCell(cell("Tax (" + d.current().getTaxPct() + "%)")); tot.addCell(cell(d.current().getTaxAmount().toPlainString())); }
            PdfPCell totalLabel = new PdfPCell(new Phrase("Total " + d.current().getCurrency(), H2)); totalLabel.setBackgroundColor(new Color(0xf2, 0xec, 0xfb)); totalLabel.setPadding(5);
            PdfPCell totalValue = new PdfPCell(new Phrase(d.current().getTotal().toPlainString(), H2)); totalValue.setBackgroundColor(new Color(0xf2, 0xec, 0xfb)); totalValue.setPadding(5);
            tot.addCell(totalLabel); tot.addCell(totalValue);
            doc.add(tot);
            if (d.current().getTermsText() != null && !d.current().getTermsText().isBlank()) {
                doc.add(Chunk.NEWLINE);
                doc.add(new Paragraph("Terms", H2));
                doc.add(new Paragraph(d.current().getTermsText(), SMALL));
            }
            doc.add(Chunk.NEWLINE);
            doc.add(new Paragraph("Generated by RevCheck — Protect every order. Preserve every margin.", SMALL));
            doc.close();
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("PDF generation failed", e);
        }
    }

    /** Generic tabular report: title, subtitle, headers + rows, footer note. */
    public byte[] table(String title, String subtitle, String organizationName, List<String> headers, List<List<Object>> rows, String footer) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 36, 36, 36, 36);
            PdfWriter.getInstance(doc, out);
            doc.open();
            doc.add(new Phrase(title, H1));
            doc.add(Chunk.NEWLINE);
            doc.add(new Paragraph((organizationName == null ? "" : organizationName + "  ·  ") + (subtitle == null ? "" : subtitle) + "  ·  Generated " + DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm").format(java.time.LocalDateTime.now()), SMALL));
            doc.add(Chunk.NEWLINE);
            PdfPTable t = new PdfPTable(headers.size());
            t.setWidthPercentage(100);
            for (String h : headers) { PdfPCell cell = new PdfPCell(new Phrase(h, H2)); cell.setBackgroundColor(new Color(0xf2, 0xec, 0xfb)); cell.setPadding(4); t.addCell(cell); }
            for (List<Object> row : rows) for (Object v : row) t.addCell(cell(v == null ? "—" : String.valueOf(v)));
            doc.add(t);
            if (footer != null) { doc.add(Chunk.NEWLINE); doc.add(new Paragraph(footer, SMALL)); }
            doc.close();
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("PDF generation failed", e);
        }
    }

    private static PdfPCell cell(String text) { PdfPCell c = new PdfPCell(new Phrase(text == null ? "" : text, BODY)); c.setPadding(4); return c; }

    public static String money(BigDecimal v) { return v == null ? "—" : v.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString(); }

    public record Row(Map<String, Object> values) {}
}
