package com.revcheck.intelligence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** OpenAI-compatible Chat Completions (OpenAI, Azure OpenAI deployments, local servers such as Ollama/LM Studio/vLLM). */
@Slf4j
@Component
public class OpenAiCompatibleProvider implements AiProvider {

    private final AiProperties props;
    private final ObjectMapper json;
    private final RestClient http;

    @Autowired
    public OpenAiCompatibleProvider(AiProperties props, ObjectMapper json) {
        this.props = props;
        this.json = json;
        this.http = RestClient.builder().baseUrl(props.getBaseUrl()).build();
    }

    @Override public String id() { return "OPENAI"; }
    @Override public String model() { return props.getModel(); }
    @Override public boolean available() { return props.getApiKey() != null && !props.getApiKey().isBlank(); }

    @Override
    public ExtractedDocument extract(ExtractionInput input) throws Exception {
        List<Map<String, Object>> content = new ArrayList<>();
        if (input.hasImages()) {
            for (byte[] img : input.pageImages()) {
                content.add(Map.of("type", "image_url", "image_url", Map.of("url", "data:image/png;base64," + java.util.Base64.getEncoder().encodeToString(img))));
            }
            content.add(Map.of("type", "text", "text", "Filename: " + input.filename() + "\nExtract this document."));
        } else {
            content.add(Map.of("type", "text", "text", "Filename: " + input.filename() + "\nCategory hint: " + input.categoryHint() + "\n\nDocument content (pages separated by \\f):\n" + truncate(input.textContent())));
        }
        Map<String, Object> body = Map.of(
                "model", props.getModel(),
                "temperature", 0,
                "max_tokens", props.getMaxTokens(),
                "response_format", Map.of("type", "json_object"),
                "messages", List.of(
                        Map.of("role", "system", "content", PromptCatalog.EXTRACTION_SYSTEM),
                        Map.of("role", "user", "content", content)));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if ("azure-openai".equalsIgnoreCase(props.getProvider())) headers.set("api-key", props.getApiKey());
        else headers.setBearerAuth(props.getApiKey());

        JsonNode res = http.post()
                .uri(uri -> {
                    String path = "azure-openai".equalsIgnoreCase(props.getProvider())
                            ? "/openai/deployments/" + props.getModel() + "/chat/completions?api-version=" + props.getAzureApiVersion()
                            : "/chat/completions";
                    return uri.path(path).build();
                })
                .headers(h -> h.putAll(headers))
                .body(body)
                .retrieve()
                .body(JsonNode.class);
        if (res == null) throw new IllegalStateException("Empty response from AI provider");
        JsonNode usage = res.path("usage");
        String text = res.path("choices").path(0).path("message").path("content").asText("{}");
        return parse(text, usage.path("prompt_tokens").asInt(0), usage.path("completion_tokens").asInt(0));
    }

    public ExtractedDocument parse(String text, int in, int out) throws Exception {
        String cleaned = text.trim();
        if (cleaned.startsWith("```")) cleaned = cleaned.replaceAll("^```(json)?\\s*", "").replaceAll("\\s*```$", "");
        JsonNode root = json.readTree(cleaned);
        JsonNode fc = root.path("fieldConfidence");
        java.util.Map<String, Double> conf = new java.util.LinkedHashMap<>();
        fc.fields().forEachRemaining(e -> conf.put(e.getKey(), clamp(e.getValue().asDouble(0))));
        List<ExtractedDocument.Line> lines = new ArrayList<>();
        for (JsonNode l : root.path("lines")) {
            lines.add(new ExtractedDocument.Line(
                    l.path("description").asText(null), l.path("partNumber").asText(null), l.path("customerPartNumber").asText(null),
                    dec(l.get("quantity")), l.path("unit").asText("PCS"), dec(l.get("unitPrice")), dec(l.get("discountPct")),
                    l.path("materialGrade").asText(null), l.path("drawingNumber").asText(null), l.path("drawingRevision").asText(null),
                    l.path("finish").asText(null), l.path("tolerances").asText(null), clamp(l.path("confidence").asDouble(0)), l.path("pageNumber").isNumber() ? l.get("pageNumber").asInt() : null));
        }
        JsonNode c = root.path("customer");
        ExtractedDocument doc = new ExtractedDocument(
                upper(root.path("category").asText(null)), root.path("documentNumber").asText(null), upper(root.path("revisionLabel").asText(null)),
                date(root.get("orderDate")), upper(root.path("currency").asText(null)),
                root.path("paymentTermsDays").isNumber() ? root.get("paymentTermsDays").asInt() : null,
                date(root.get("deliveryDate")), root.path("deliveryDays").isNumber() ? root.get("deliveryDays").asInt() : null,
                root.path("deliveryLocation").asText(null), upper(root.path("incoterms").asText(null)), upper(root.path("freightResponsibility").asText(null)),
                root.path("packagingInstructions").asText(null), root.path("notes").asText(null),
                dec(root.get("discountPct")), dec(root.get("taxPct")), dec(root.get("shippingCharge")), dec(root.get("toolingCharge")),
                new ExtractedDocument.CustomerRef(c.path("name").asText(null), c.path("code").asText(null), c.path("email").asText(null), c.path("reference").asText(null)),
                lines, conf, clamp(root.path("overallConfidence").asDouble(lines.isEmpty() ? 0 : 0.7)), root.path("summary").asText(null));
        lastUsage = new Usage(in, out, 0);
        return doc;
    }

    private volatile Usage lastUsage = new Usage(0, 0, 0);
    public Usage lastUsage() { return lastUsage; }

    private static java.math.BigDecimal dec(JsonNode n) { return n == null || n.isNull() || !n.isNumber() ? null : n.decimalValue(); }
    private static java.time.LocalDate date(JsonNode n) { return n == null || n.isNull() ? null : java.time.LocalDate.parse(n.asText()); }
    private static String upper(String s) { return s == null ? null : s.trim().toUpperCase(); }
    private static double clamp(double v) { return Math.max(0, Math.min(1, v)); }
    private static String truncate(String s) { int max = 60_000; return s != null && s.length() > max ? s.substring(0, max) : s; }
}
