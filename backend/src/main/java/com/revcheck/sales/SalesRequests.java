package com.revcheck.sales;

import com.revcheck.common.api.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Slf4j
public class SalesRequests {
    private final JdbcTemplate db;
    private final ObjectProvider<JavaMailSender> sender;
    @Value("${SALES_INBOX:}") private String inbox;
    @Value("${revcheck.email.mode:log}") private String mode;
    @Value("${revcheck.email.from}") private String from;

    public record Request(@NotBlank @Size(min=2,max=150) String name,
                          @NotBlank @Email @Size(max=254) @Pattern(regexp="[^\\r\\n]+") String email,
                          @NotBlank @Size(min=2,max=200) String company,
                          @NotBlank @Size(max=100) String country, @NotBlank @Size(max=120) String industry,
                          @NotBlank @Size(max=60) String volume, @Size(max=2000) String message) {}
    public record Receipt(UUID id) {}

    @PostMapping("/api/v1/public/sales-requests")
    @Transactional
    public ApiResponse<Receipt> submit(@RequestBody @Valid Request r) {
        UUID id = UUID.randomUUID();
        db.update("""
                insert into sales_requests(id,name,email,company,country,industry,volume,message)
                values(?,?,?,?,?,?,?,?)
                """, id, r.name().strip(), r.email(), r.company().strip(), r.country(), r.industry(), r.volume(), r.message());
        return ApiResponse.ok(new Receipt(id));
    }

    // The database is the inbox of record. Retry independently of the visitor's HTTP request.
    @Scheduled(fixedDelay=15000)
    @Transactional
    public void notifySales() {
        if (inbox.isBlank() || !"smtp".equalsIgnoreCase(mode)) return;
        var pending = db.queryForList("""
                select * from sales_requests where emailed_at is null and next_attempt_at <= now()
                order by next_attempt_at limit 1 for update skip locked
                """);
        if (pending.isEmpty()) return;
        var r = pending.get(0);
        var mail = new SimpleMailMessage();
        mail.setFrom(from);
        mail.setTo(inbox);
        mail.setReplyTo(r.get("email").toString());
        mail.setSubject("RevCheck enquiry " + r.get("id"));
        mail.setText("Unverified website submission\nName: %s\nEmail: %s\nCompany: %s\nCountry: %s\nIndustry: %s\nMonthly orders: %s\nMessage: %s"
                .formatted(r.get("name"), r.get("email"), r.get("company"), r.get("country"),
                           r.get("industry"), r.get("volume"), r.get("message")));
        try {
            sender.getObject().send(mail);
        } catch (RuntimeException ex) {
            log.warn("Sales notification {} queued for retry ({})", r.get("id"), ex.getClass().getSimpleName());
            db.update("update sales_requests set attempts=attempts+1,next_attempt_at=now()+interval '5 minutes' where id=?", r.get("id"));
            return;
        }
        db.update("update sales_requests set emailed_at=now(),attempts=attempts+1 where id=?", r.get("id"));
    }
}
