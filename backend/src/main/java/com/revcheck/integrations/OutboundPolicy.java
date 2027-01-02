package com.revcheck.integrations;

import com.revcheck.common.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/** Only the deployment operator can approve integration hosts. Never follow redirects with credentials. */
@Component
public class OutboundPolicy {
    private final Set<String> hosts;
    private final RestClient client;

    public OutboundPolicy(@Value("${revcheck.integration-hosts:}") String allowed) {
        hosts = Arrays.stream(allowed.split(",")).map(String::trim).filter(h -> !h.isBlank())
                .map(h -> h.toLowerCase(java.util.Locale.ROOT)).collect(Collectors.toUnmodifiableSet());
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4))
                .followRedirects(HttpClient.Redirect.NEVER).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(8));
        client = RestClient.builder().requestFactory(factory).build();
    }

    URI checked(String url) {
        URI uri;
        try { uri = URI.create(url); }
        catch (IllegalArgumentException | NullPointerException ex) { throw ApiException.badRequest("Enter a valid HTTPS address."); }
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                || uri.getFragment() != null || (uri.getPort() != -1 && uri.getPort() != 443)
                || !hosts.contains(uri.getHost().toLowerCase(java.util.Locale.ROOT)))
            throw ApiException.badRequest("Use an approved HTTPS destination. Ask the deployment administrator to approve the host.");
        return uri;
    }

    RestClient client() { return client; }
}
