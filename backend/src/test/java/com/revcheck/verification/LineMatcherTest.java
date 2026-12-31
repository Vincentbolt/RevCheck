package com.revcheck.verification;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.AbstractMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class LineMatcherTest {

    private static Map.Entry<LineMatcher.Candidate, String> c(String key, String pn, String cpn, String desc, String id) {
        return new AbstractMap.SimpleEntry<>(new LineMatcher.Candidate(key, pn, cpn, desc), id);
    }

    @Test
    @DisplayName("Deterministic identifiers win over description similarity")
    void identifiersWin() {
        List<Map.Entry<LineMatcher.Candidate, String>> quoted = List.of(c("A", "PN-1", "CP-9", "Bracket", "q1"), c("B", "PN-2", null, "Bracket", "q2"));
        List<Map.Entry<LineMatcher.Candidate, String>> received = List.of(c("B", null, null, "Bracket", "r1"), c("A", "PN-1", "CP-9", "Bracket", "r2"));
        List<LineMatcher.Match<String, String>> m = LineMatcher.match(quoted, received);
        assertEquals(2, m.size());
        LineMatcher.Match<String, String> first = m.stream().filter(x -> x.left().equals("q1")).findFirst().orElseThrow();
        assertEquals("r2", first.right(), "same product id");
        assertEquals("PRODUCT_ID", first.method());
        assertEquals(new BigDecimal("1.00"), first.confidence());
    }

    @Test
    @DisplayName("Customer part numbers bridge the customer's and our own numbering")
    void customerPartNumber() {
        var m = LineMatcher.match(List.of(c(null, "OUR-77", "CUST-707", "Lever arm", "q")), List.of(c(null, "CUST-707", null, "Lever arm", "r")));
        assertEquals(1, m.size());
        assertEquals("CUSTOMER_PART_NUMBER", m.get(0).method());
    }

    @Test
    @DisplayName("Fuzzy description matching tolerates re-ordering and small edits")
    void fuzzyDescriptions() {
        var m = LineMatcher.match(List.of(c(null, null, null, "Drive collar nylon 6", "q")), List.of(c(null, null, null, "Nylon 6 drive collar", "r")));
        assertEquals(1, m.size());
        assertTrue(m.get(0).confidence().compareTo(new BigDecimal("0.62")) >= 0);
        assertTrue(LineMatcher.similarity("Drive collar", "Drive collar").compareTo(new BigDecimal("0.99")) > 0);
        assertTrue(LineMatcher.similarity("Drive collar", "Hydraulic pump").compareTo(new BigDecimal("0.40")) < 0);
    }

    @Test
    @DisplayName("Unrelated lines stay unmatched and each received line matches at most once")
    void noFalseMatches() {
        var quoted = List.of(c(null, null, null, "Drive collar", "q1"), c(null, null, null, "Hydraulic pump", "q2"));
        var received = List.of(c(null, null, null, "Drive collar", "r1"), c(null, null, null, "Painted enclosure", "r2"));
        var m = LineMatcher.match(quoted, received);
        assertEquals(1, m.size());
        assertEquals("r1", m.get(0).right());
    }

    @Test
    @DisplayName("Units are normalised into families")
    void units() {
        assertEquals("PCS", LineMatcher.normalizeUnit("pcs"));
        assertEquals("KG", LineMatcher.normalizeUnit("kgs"));
        assertTrue(LineMatcher.sameUnitFamily("NOS", "PCS"));
        assertFalse(LineMatcher.sameUnitFamily("KG", "PCS"));
        assertEquals("drive collar", LineMatcher.norm("  Drive   COLLAR "));
    }
}
