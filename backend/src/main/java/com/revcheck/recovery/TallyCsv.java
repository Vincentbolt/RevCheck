package com.revcheck.recovery;

import com.revcheck.common.exception.ApiException;
import com.revcheck.financial.FinancialCalculator;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;

record TallyCsv(String number, LocalDate date, LocalDate due, String customer, String order, String revision,
                String currency, BigDecimal tax, BigDecimal total, List<Line> lines) {
    static final String HEADER = "invoice,date,due,customer,order,revision,currency,tax,total,description,quantity,rate,poLine,change";
    record Line(String description, BigDecimal quantity, BigDecimal rate, String poLine, String change) {
        public BigDecimal amount() { return FinancialCalculator.lineRevenue(quantity, rate, null); }
    }

    static TallyCsv parse(String text) {
        String[] rows = text.replaceFirst("^\uFEFF", "").stripTrailing().split("\\R");
        if (rows.length < 2 || rows.length > 501 || !HEADER.equals(rows[0]))
            throw ApiException.badRequest("Use the template header and 1–500 rows from one invoice.");
        List<Line> lines = new ArrayList<>();
        List<String> h = null;
        for (int i = 1; i < rows.length; i++) {
            var r = fields(rows[i]);
            if (r.size() != 14 || r.subList(0,12).stream().anyMatch(String::isBlank)
                    || r.get(12).isBlank() == r.get(13).isBlank() || r.get(9).length() > 300)
                throw ApiException.badRequest("Check row " + (i+1) + ". Fill the first 12 columns and exactly one reference.");
            if (h == null) h = r.subList(0,9);
            if (!h.equals(r.subList(0,9))) throw ApiException.badRequest("Repeat identical invoice details on each row.");
            var qty = amount(r.get(10),4);
            if (qty.signum() == 0) throw ApiException.badRequest("Quantity must be positive.");
            lines.add(new Line(r.get(9), qty, amount(r.get(11),4), r.get(12), r.get(13)));
        }
        var tax = amount(h.get(7),2);
        var total = amount(h.get(8),2);
        if (total.signum() <= 0 || lines.stream().map(Line::amount).reduce(tax, BigDecimal::add).compareTo(total) != 0)
            throw ApiException.badRequest("Invoice total must equal rounded line amounts plus tax.");
        try {
            var date = LocalDate.parse(h.get(1));
            var due = LocalDate.parse(h.get(2));
            if (due.isBefore(date) || h.get(0).length()>40 || !h.get(6).matches("[A-Z]{3}"))
                throw ApiException.badRequest("Check invoice number, currency and due date.");
            return new TallyCsv(h.get(0), date, due, h.get(3), h.get(4), h.get(5), h.get(6), tax, total, lines);
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("Use dates in YYYY-MM-DD format.");
        }
    }

    private static BigDecimal amount(String value, int scale) {
        if (!value.matches("[0-9]{1," + (18-scale) + "}(\\.[0-9]{1," + scale + "})?"))
            throw ApiException.badRequest("Use unsigned decimals without grouping or currency symbols.");
        return new BigDecimal(value);
    }

    // Single-line CSV fields, including quoted commas and doubled quotation marks.
    static List<String> fields(String row) {
        var result = new ArrayList<String>();
        var field = new StringBuilder();
        boolean quoted = false, closed = false;
        for (int i=0; i<row.length(); i++) {
            char c = row.charAt(i);
            if (quoted) {
                if (c != '"') field.append(c);
                else if (i+1 < row.length() && row.charAt(i+1)=='"') { field.append('"'); i++; }
                else { quoted=false; closed=true; }
            } else if (c==',') {
                result.add(field.toString().strip());
                field.setLength(0);
                closed=false;
            } else if (closed || (c=='"' && !field.isEmpty())) throw ApiException.badRequest("Invalid CSV quoting.");
            else if (c=='"') quoted=true;
            else field.append(c);
        }
        if (quoted) throw ApiException.badRequest("Close quotes on the same line.");
        result.add(field.toString().strip());
        return result;
    }
}
