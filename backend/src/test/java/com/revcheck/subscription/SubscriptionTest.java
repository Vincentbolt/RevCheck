package com.revcheck.subscription;

import com.revcheck.common.exception.ApiException;
import com.revcheck.subscription.entity.BillingRecord;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import java.math.BigDecimal;
import java.time.Instant;
import static org.junit.jupiter.api.Assertions.*;

class SubscriptionTest {
    @ParameterizedTest
    @CsvSource({"1350,13770","2700,27540","6750,68850","20,204","40,408","100,1020"})
    void listPrices(String monthly, String yearly) {
        BigDecimal amount = new BigDecimal(monthly);
        assertEquals(amount.setScale(2), SubscriptionService.cyclePrice(amount, "MONTHLY"));
        assertEquals(new BigDecimal(yearly).setScale(2), SubscriptionService.cyclePrice(amount, "ANNUAL"));
    }
    @Test void calendar() {
        assertEquals(Instant.parse("2028-02-29T12:00:00Z"), SubscriptionService.endOfPeriod(Instant.parse("2028-01-31T12:00:00Z"), "MONTHLY"));
        assertEquals(Instant.parse("2029-02-28T12:00:00Z"), SubscriptionService.endOfPeriod(Instant.parse("2028-02-29T12:00:00Z"), "ANNUAL"));
    }
    @Test void neverApplyMismatchedPayment() {
        var bill = new BillingRecord();
        bill.setAmount(new BigDecimal("2700"));
        assertThrows(ApiException.class, () -> SubscriptionService.validateAmount(bill, BigDecimal.ONE, "INR"));
        assertThrows(ApiException.class, () -> SubscriptionService.validateAmount(bill, bill.getAmount(), "USD"));
        SubscriptionService.validateAmount(bill, new BigDecimal("2700.00"), "inr");
    }
}
