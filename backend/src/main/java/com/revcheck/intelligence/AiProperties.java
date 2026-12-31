package com.revcheck.intelligence;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "revcheck.ai")
public class AiProperties {
    /** openai | azure-openai | anthropic | gemini | fixture */
    private String provider = "fixture";
    private String apiKey = "";
    private String baseUrl = "https://api.openai.com/v1";
    private String model = "gpt-4o-mini";
    private String azureApiVersion = "2024-10-21";
    private String anthropicVersion = "2023-06-01";
    private int maxAttempts = 2;
    private double confidenceThreshold = 0.60;
    private double priceInPerMillion = 0.15;
    private double priceOutPerMillion = 0.60;
    private int maxPagesPerDocument = 12;
    private long timeoutSeconds = 90;
    private int maxTokens = 4000;
    private boolean allowCustomerData = true;
    private List<String> blockedCategories = new ArrayList<>();
}
