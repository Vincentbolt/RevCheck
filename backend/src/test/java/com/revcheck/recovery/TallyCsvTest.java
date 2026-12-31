package com.revcheck.recovery;

import com.revcheck.common.exception.ApiException;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class TallyCsvTest {
    private final String row = "INV1,2026-12-01,2026-12-15,C1,PO1,ORIGINAL,INR,1800,11800,\"Part, steel\",10,1000,1,";
    private final String csv = TallyCsv.HEADER+"\n"+row;
    @Test void actualLinesOnly() {
        var bill = TallyCsv.parse("\uFEFF"+csv+"\r\n");
        assertEquals("Part, steel",bill.lines().getFirst().description());
        assertEquals(1,bill.lines().size());
        assertEquals(11800,bill.total().intValueExact());
    }
    @Test void rejectsTotalsAndRoundingLoss() {
        assertThrows(ApiException.class,()->TallyCsv.parse(csv.replace("11800","11801")));
        assertThrows(ApiException.class,()->TallyCsv.parse(csv.replace("1000","1000.00001")));
    }
    @Test void rejectsMixedAndAmbiguousReferences() {
        assertThrows(ApiException.class,()->TallyCsv.parse(csv+"CR1"));
        assertThrows(ApiException.class,()->TallyCsv.parse(csv+"\n"+row.replace("PO1","PO2")));
        assertThrows(ApiException.class,()->TallyCsv.parse(csv.replace(",1,",",,")));
    }
}
