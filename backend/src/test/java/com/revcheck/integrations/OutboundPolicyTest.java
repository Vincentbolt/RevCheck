package com.revcheck.integrations;

import com.revcheck.common.exception.ApiException;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class OutboundPolicyTest {
    @Test void onlyConfiguredHttpsHosts() {
        var policy = new OutboundPolicy("api.example.org");
        assertEquals("api.example.org",policy.checked("https://api.example.org/sync").getHost());
        assertThrows(ApiException.class, () -> policy.checked("http://api.example.org"));
        assertThrows(ApiException.class, () -> policy.checked("https://other.example.org"));
        assertThrows(ApiException.class, () -> policy.checked("https://api.example.org:4040"));
        assertThrows(ApiException.class, () -> new OutboundPolicy("").checked("https://api.example.org"));
    }
}
