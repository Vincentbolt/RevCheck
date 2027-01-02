package com.revcheck.intelligence;

import com.revcheck.common.api.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** RevCheck Copilot: natural-language questions answered from the organization's own records. Read-only. */
@RestController
@RequestMapping("/api/v1/copilot")
@RequiredArgsConstructor
public class CopilotController {

    private final CopilotService copilot;

    public record AskRequest(@NotBlank @Size(max = 500) String question) {}

    /** Example questions shown in the UI; each maps to an intent the assistant understands without a provider. */
    private static final List<Map<String, String>> SUGGESTIONS = List.of(
            Map.of("question", "Which orders are expected to fall below our minimum profit margin?", "intent", "orders_below_margin"),
            Map.of("question", "What is our total financial exposure right now?", "intent", "financial_exposure"),
            Map.of("question", "Which customers request the most changes after placing an order?", "intent", "customer_revisions"),
            Map.of("question", "Which approved additional work has not been invoiced yet?", "intent", "unbilled_work"),
            Map.of("question", "How much revenue have we recovered this year?", "intent", "recovered_revenue"),
            Map.of("question", "Which discrepancies are still open and need a decision?", "intent", "open_discrepancies"));

    @PostMapping("/ask")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:copilot:use')) and @usageService.allowed('COPILOT')")
    public ApiResponse<CopilotService.Answer> ask(@Valid @RequestBody AskRequest request) {
        return ApiResponse.ok(copilot.ask(request.question()));
    }

    @GetMapping("/suggestions")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:copilot:use')")
    public ApiResponse<List<Map<String, String>>> suggestions() {
        return ApiResponse.list(SUGGESTIONS);
    }
}
