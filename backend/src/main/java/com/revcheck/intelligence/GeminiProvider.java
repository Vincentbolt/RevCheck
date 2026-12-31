package com.revcheck.intelligence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/** Google Gemini generateContent provider (configured with revcheck.ai.provider=gemini). */
@Component
public class GeminiProvider implements AiProvider {
    private final AiProperties props;
    private final OpenAiCompatibleProvider parser;

    public GeminiProvider(AiProperties props, OpenAiCompatibleProvider parser) { this.props = props; this.parser = parser; }

    @Override public String id() { return "GEMINI"; }
    @Override public String model() { return props.getModel(); }
    @Override public boolean available() { return props.getApiKey() != null && !props.getApiKey().isBlank(); }

    @Override
    public ExtractedDocument extract(ExtractionInput input) throws Exception {
        List<Map<String, Object>> parts = new java.util.ArrayList<>();
        if (input.hasImages()) {
            for (byte[] img : input.pageImages()) parts.add(Map.of("inline_data", Map.of("mime_type", "image/png", "data", java.util.Base64.getEncoder().encodeToString(img))));
        }
        parts.add(Map.of("text", "Filename: " + input.filename() + "\nCategory hint: " + input.categoryHint() + "\n\nDocument content (pages separated by \\f):\n" + (input.textContent() == null ? "" : input.textContent())));
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("role", "user", "parts", parts)),
                "systemInstruction", Map.of("parts", List.of(Map.of("text", PromptCatalog.EXTRACTION_SYSTEM))),
                "generationConfig", Map.of("temperature", 0, "maxOutputTokens", props.getMaxTokens(), "responseMimeType", "application/json"));
        JsonNode res = RestClient.create("https://generativelanguage.googleapis.com/v1beta").post()
                .uri(uri -> uri.path("/models/" + props.getModel() + ":generateContent").queryParam("key", props.getApiKey()).build())
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        if (res == null) throw new IllegalStateException("Empty response from Gemini");
        String text = res.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("{}");
        return parser.parse(text, res.path("usageMetadata").path("promptTokenCount").asInt(0), res.path("usageMetadata").path("candidatesTokenCount").asInt(0));
    }
}
