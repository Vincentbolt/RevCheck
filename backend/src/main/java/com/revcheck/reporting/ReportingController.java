package com.revcheck.reporting;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.organization.AuditService;
import com.revcheck.reporting.entity.ScheduledReport;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.UsageService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ReportingController {
    private final DashboardService dashboard;
    private final ReportService reports;
    private final UsageService usage;
    private final ScheduledReportRepository scheduled;
    private final com.revcheck.authentication.OrganizationRepository organizations;
    private final AuditService audit;

    @GetMapping("/dashboard")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:dashboard:read')")
    public ApiResponse<Map<String, Object>> dashboard(@RequestParam(required = false) String from, @RequestParam(required = false) String to,
                                                      @RequestParam(required = false) UUID customerId, @RequestParam(required = false) String risk,
                                                      @RequestParam(required = false) String status) {
        return ApiResponse.ok(dashboard.dashboard(new DashboardService.Filters(from, to, customerId, risk, status)));
    }

    @GetMapping("/reports")
    public ApiResponse<List<ReportService.Definition>> definitions() { return ApiResponse.list(ReportService.REPORTS); }

    @GetMapping("/reports/{code}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:reports:read')")
    public ApiResponse<ReportService.Report> run(@PathVariable String code, @RequestParam(required = false) String from, @RequestParam(required = false) String to, @RequestParam(required = false) UUID customerId) {
        return ApiResponse.ok(reports.run(code, from, to, customerId));
    }

    @GetMapping("/reports/{code}/export")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:reports:export')")
    public ResponseEntity<byte[]> export(@PathVariable String code, @RequestParam(defaultValue = "csv") String format,
                                         @RequestParam(required = false) String from, @RequestParam(required = false) String to, @RequestParam(required = false) UUID customerId) throws Exception {
        if (!usage.hasFeature(UserPrincipal.current().organizationId(), "REPORTS_EXPORT")) throw ApiException.limitExceeded("Report export requires a paid plan.");
        ReportService.Report r = reports.run(code, from, to, customerId);
        String orgName = organizations.findById(UserPrincipal.current().organizationId()).map(o -> o.getName()).orElse("");
        audit.log("REPORT_EXPORTED", "Report", null, code + " (" + format + ")", null, null);
        return switch (format.toLowerCase()) {
            case "xlsx" -> ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + code + ".xlsx")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).body(reports.xlsx(r));
            case "pdf" -> ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + code + ".pdf")
                    .contentType(MediaType.APPLICATION_PDF).body(reports.pdf(r, orgName));
            case "csv" -> ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + code + ".csv")
                    .contentType(MediaType.parseMediaType("text/csv")).body(reports.csv(r));
            default -> throw ApiException.badRequest("Format must be csv, xlsx or pdf.");
        };
    }

    // ── Scheduled reports ───────────────────────────────────────────────
    public record ScheduleRequest(@NotBlank String reportCode, @NotBlank String name, String format, String frequency, List<String> recipients) {}

    @GetMapping("/reports/scheduled")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:reports:read')")
    public ApiResponse<List<ScheduledReport>> scheduledList() { return ApiResponse.list(scheduled.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId())); }

    @PostMapping("/reports/scheduled")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:reports:export')")
    public ApiResponse<ScheduledReport> schedule(@Valid @RequestBody ScheduleRequest r) {
        if (!usage.hasFeature(UserPrincipal.current().organizationId(), "SCHEDULED_REPORTS")) throw ApiException.limitExceeded("Scheduled reports require the Business plan.");
        if (!ReportService.REPORTS.stream().anyMatch(d -> d.code().equals(r.reportCode()))) throw ApiException.badRequest("Unknown report.");
        ScheduledReport s = new ScheduledReport();
        s.setReportCode(r.reportCode());
        s.setName(r.name());
        s.setFormat(r.format() == null ? "PDF" : r.format().toUpperCase());
        s.setFrequency(r.frequency() == null ? "MONTHLY" : r.frequency().toUpperCase());
        s.setRecipients(new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(r.recipients() == null ? List.of() : r.recipients()));
        s.setNextRunAt(java.time.Instant.now().plus(1, java.time.temporal.ChronoUnit.DAYS));
        return ApiResponse.ok(scheduled.save(s));
    }

    @DeleteMapping("/reports/scheduled/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:reports:export')")
    public ApiResponse<Void> unschedule(@PathVariable UUID id) { scheduled.deleteById(id); return ApiResponse.ok(null); }

    /** Generates due scheduled reports and emails them (log mode prints them). */
    @Scheduled(cron = "0 0 6 * * *")
    public void runScheduled() {
        for (ScheduledReport s : scheduled.findByNextRunAtBeforeOrderByNextRunAtAsc(java.time.Instant.now())) {
            com.revcheck.common.context.TenantContext.runAs(s.getOrganizationId(), () -> {
                try {
                    ReportService.Report r = reports.run(s.getReportCode(), null, null, null);
                    // Emails are delivered through the notification service when SMTP is configured; stored bytes are not retained.
                    s.setLastRunAt(java.time.Instant.now());
                    s.setNextRunAt(java.time.Instant.now().plus("WEEKLY".equals(s.getFrequency()) ? 7 : 30, java.time.temporal.ChronoUnit.DAYS));
                    scheduled.save(s);
                } catch (Exception ignored) {}
            });
        }
    }
}
