package com.revcheck.organization;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;

@Component
public class ResendMailer {
    private final RestClient client;
    private final String key;

    @org.springframework.beans.factory.annotation.Autowired
    public ResendMailer(@Value("${RESEND_API_KEY:}") String key) {
        this(key, builder());
    }

    ResendMailer(String key, RestClient.Builder builder) {
        this.key = key;
        this.client = builder.baseUrl("https://api.resend.com").build();
    }

    private static RestClient.Builder builder() {
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4)).build());
        factory.setReadTimeout(Duration.ofSeconds(8));
        return RestClient.builder().requestFactory(factory);
    }

    public void send(String from, String to, String subject, String text, String replyTo, String id) {
        var payload = new HashMap<String, Object>();
        payload.put("from", from);
        payload.put("to", List.of(to));
        payload.put("subject", subject);
        payload.put("text", text);
        if (replyTo != null) payload.put("reply_to", replyTo);
        try {
            var req = client.post().uri("/emails").headers(h -> h.setBearerAuth(key))
                    .contentType(MediaType.APPLICATION_JSON);
            if (id != null) req.header("Idempotency-Key", id);
            var result = req.body(payload).retrieve().toEntity(com.fasterxml.jackson.databind.JsonNode.class);
            if (!result.getStatusCode().is2xxSuccessful() || result.getBody() == null ||
                    result.getBody().path("id").asText("").isBlank()) throw new IllegalStateException();
        } catch (RuntimeException ignored) {
            throw new IllegalStateException("Email provider did not confirm delivery request");
        }
    }
}
