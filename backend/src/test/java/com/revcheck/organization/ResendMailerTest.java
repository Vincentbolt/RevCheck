package com.revcheck.organization;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class ResendMailerTest {
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final ResendMailer mailer = new ResendMailer("test-key", builder);

    @Test void salesUsesStableKeyAndReplyAddress() {
        server.expect(requestTo("https://api.resend.com/emails"))
                .andExpect(header("Authorization","Bearer test-key"))
                .andExpect(header("Idempotency-Key","sales-1"))
                .andExpect(jsonPath("$.reply_to").value("visitor@example.invalid"))
                .andExpect(jsonPath("$.to[0]").value("team@example.invalid"))
                .andRespond(withSuccess("{\"id\":\"sample\"}",MediaType.APPLICATION_JSON));
        mailer.send("from@example.invalid","team@example.invalid","Subject","Body","visitor@example.invalid","sales-1");
        server.verify();
    }

    @Test void missingReceiptDoesNotMarkDeliverySuccessful() {
        server.expect(requestTo("https://api.resend.com/emails"))
                .andRespond(withSuccess("{}",MediaType.APPLICATION_JSON));
        assertThrows(IllegalStateException.class, () ->
                mailer.send("from@example.invalid","to@example.invalid","Subject","Body",null,null));
        server.verify();
    }
}
