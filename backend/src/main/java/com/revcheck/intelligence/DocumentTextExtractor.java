package com.revcheck.intelligence;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import java.io.IOException;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

/** Converts uploaded files to page-separated text (and page images for scanned PDFs). Uses form-feed between pages. */
@Component
public class DocumentTextExtractor {

    public record Parsed(String text, int pages, List<byte[]> images, boolean scanned) {}

    public Parsed parse(String filename, String contentType, byte[] bytes, int maxImagePages) throws Exception {
        String name = filename == null ? "" : filename.toLowerCase();
        if (contentType != null && (contentType.contains("pdf") || name.endsWith(".pdf"))) return fromPdf(bytes, maxImagePages);
        if (name.endsWith(".xlsx") || name.endsWith(".xls")) return new Parsed(fromExcel(bytes), 1, List.of(), false);
        if (name.endsWith(".csv") || contentType != null && contentType.contains("csv")) return new Parsed(new String(bytes, java.nio.charset.StandardCharsets.UTF_8), 1, List.of(), false);
        if (name.endsWith(".docx")) return new Parsed(fromDocx(bytes), 1, List.of(), false);
        if (name.endsWith(".txt") || name.endsWith(".eml") || contentType != null && (contentType.startsWith("text/") || contentType.contains("message"))) {
            return new Parsed(new String(bytes, java.nio.charset.StandardCharsets.UTF_8), 1, List.of(), false);
        }
        if (contentType != null && contentType.startsWith("image/") || name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg")) {
            return new Parsed("", 1, List.of(bytes), true);
        }
        throw new IllegalArgumentException("Unsupported file type: " + filename);
    }

    private Parsed fromPdf(byte[] bytes, int maxImagePages) throws Exception {
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            String text = stripper.getText(doc);
            // A long description can overlap a numeric quantity. Recover the column
            // boundary from the header instead of guessing how many digits belong to it.
            if (text.contains("Part Number Description Qty Unit Unit Price")) {
                PDFTextStripper columns = new PDFTextStripper() {
                    private float qtyX = Float.NaN;
                    private int headerPage;
                    @Override protected void writeString(String word, List<TextPosition> glyphs) throws IOException {
                        if ("Qty".equals(word) && !glyphs.isEmpty()) {
                            qtyX = glyphs.get(0).getXDirAdj();
                            headerPage = getCurrentPageNo();
                        } else if (headerPage == getCurrentPageNo() && word.length() == glyphs.size()) {
                            for (int i = 1; i < word.length(); i++) {
                                if (Math.abs(glyphs.get(i).getXDirAdj() - qtyX) < 0.5f
                                        && glyphs.get(i - 1).getXDirAdj() > qtyX
                                        && word.substring(i).matches("[0-9][0-9,.]*")) {
                                    word = word.substring(0, i) + " " + word.substring(i);
                                    break;
                                }
                            }
                        }
                        super.writeString(word, glyphs);
                    }
                };
                columns.setSuppressDuplicateOverlappingText(false);
                text = columns.getText(doc);
            }
            int pages = doc.getNumberOfPages();
            if (text != null && text.replaceAll("\\s+", "").length() > 40) {
                return new Parsed(text.replace("\r", ""), pages, List.of(), false);
            }
            // No usable text layer: rasterise pages for a vision model.
            PDFRenderer renderer = new PDFRenderer(doc);
            List<byte[]> images = new ArrayList<>();
            for (int i = 0; i < Math.min(pages, maxImagePages); i++) {
                BufferedImage img = renderer.renderImageWithDPI(i, 130);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                ImageIO.write(img, "png", out);
                images.add(out.toByteArray());
            }
            return new Parsed("", pages, images, true);
        }
    }

    private String fromExcel(byte[] bytes) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            wb.sheetIterator().forEachRemaining(sheet -> {
                sb.append("## ").append(sheet.getSheetName()).append('\n');
                sheet.forEach(row -> {
                    StringBuilder r = new StringBuilder();
                    row.forEach(c -> r.append(c.toString().trim()).append(" | "));
                    sb.append(r).append('\n');
                });
            });
        }
        return sb.toString();
    }

    private String fromDocx(byte[] bytes) throws Exception {
        try (XWPFDocument d = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            StringBuilder sb = new StringBuilder();
            d.getParagraphs().forEach(p -> sb.append(p.getText()).append('\n'));
            d.getTables().forEach(t -> t.getRows().forEach(r -> {
                StringBuilder row = new StringBuilder();
                r.getTableCells().forEach(c -> row.append(c.getText().trim()).append(" | "));
                sb.append(row).append('\n');
            }));
            return sb.toString();
        }
    }
}
