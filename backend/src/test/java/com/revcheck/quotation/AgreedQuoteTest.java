package com.revcheck.quotation;

import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.common.exception.ApiException;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class AgreedQuoteTest {
    private QuotationVersion v(int n, String state) {
        var version = new QuotationVersion();
        version.setVersion(n);
        version.setStatus(state);
        return version;
    }

    @Test void skipsNewDraftAndInternalApproval() {
        var list = List.of(v(3,"DRAFT"),v(2,"CUSTOMER_ACCEPTED"),v(1,"APPROVED"));
        assertEquals(2,AgreedQuote.select(list,null).getVersion());
        assertThrows(ApiException.class,()->AgreedQuote.select(list,3));
        assertThrows(ApiException.class,()->AgreedQuote.select(list,1));
    }

    @Test void pinSurvivesLaterAcceptance() {
        assertEquals(2,AgreedQuote.select(List.of(v(3,"CUSTOMER_ACCEPTED"),v(2,"CUSTOMER_ACCEPTED")),2).getVersion());
    }

    @Test void multipleAcceptedVersionsRequireAnExplicitChoice() {
        var list = List.of(v(3,"CUSTOMER_ACCEPTED"),v(2,"CUSTOMER_ACCEPTED"));
        assertThrows(ApiException.class,()->AgreedQuote.select(list,null));
    }

    @Test void noImplicitApproval() {
        assertThrows(ApiException.class,()->AgreedQuote.select(List.of(v(1,"SENT")),null));
    }
}
