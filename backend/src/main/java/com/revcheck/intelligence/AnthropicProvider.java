package com.revcheck.intelligence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Anthropic Messages API provider. */
@Component
public class AnthropicProvider implements AiProvider {
    private final AiProperties props;
    private final ObjectMapper json;
    private final OpenAiCompatibleProvider parser;

    public AnthropicProvider(AiProperties props, ObjectMapper json, OpenAiCompatibleProvider parser) {
        this.props = props; this.json = json; this.parser = parser;
    }

    @Override public String id() { return "ANTHROPIC"; }
    @Override public String model() { return props.getModel(); }
    @Override public boolean available() { return props.getApiKey() != null && !props.getApiKey().isBlank(); }

    @Override
    public ExtractedDocument extract(ExtractionInput input) throws Exception {
        List<Map<String, Object>> content = new ArrayList<>();
        if (input.hasImages()) {
            for (byte[] img : input.pageImages()) content.add(Map.of("type", "image", "source", Map.of("type", "base64", "media_type", "image/png", "data", java.util.Base64.getEncoder().encodeToString(img))));
        } else {
            content.add(Map.of("type", "text", "text", "Filename: " + input.filename() + "\nCategory hint: " + input.categoryHint() + "\n\nDocument content (pages separated by \\f):\n" + input.textContent()));
        }
        Map<String, Object> body = Map.of("model", props.getModel(), "max_tokens", props.getMaxTokens(), "temperature", 0,
                "system", PromptCatalog.EXTRACTION_SYSTEM, "messages", List.of(Map.of("role", "user", "content", content)));
        JsonNode res = RestClient.create("https://api.anthropic.com/v1").post().uri("/messages")
                .header("x-api-key", props.getApiKey()).header("anthropic-version", props.getAnthropicVersion())
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        if (res == null) throw new IllegalStateException("Empty response from Anthropic");
        String text = res.path("content").path(0).path("text").asText("{}");
        return parser.parse(text, res.path("usage").path("input_tokens").asInt(0), res.path("usage").path("output_tokens").asInt(0));
    }
}
