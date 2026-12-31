package com.revcheck.organization;

import com.revcheck.authentication.UserRepository;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Email delivery. mode=log (default) keeps messages in memory and logs them, so the
 * application runs without an SMTP server; mode=smtp sends through Spring Mail.
 */
@Slf4j
@Service
public class EmailService {

    public record SentMail(String to, String subject, String body, String link) {}

    private final ObjectProvider<JavaMailSender> mailSender;
    private final UserRepository users;
    private final ResendMailer resend;
    private final List<SentMail> outbox = Collections.synchronizedList(new ArrayList<>());

    @Value("${revcheck.email.mode:log}")
    private String mode;
    @Value("${revcheck.email.from:noreply@revcheck.local}")
    private String from;
    @Value("${revcheck.email.notifications-enabled:false}")
    private boolean notificationsEnabled;
    @Value("${revcheck.app.base-url:http://localhost:5173}")
    private String baseUrl;

    public EmailService(ObjectProvider<JavaMailSender> mailSender, UserRepository users, ResendMailer resend) {
        this.resend = resend;
        this.mailSender = mailSender;
        this.users = users;
    }

    @PostConstruct
    void init() { log.info("RevCheck email mode: {}", mode); }

    public String baseUrl() { return baseUrl; }

    public void send(String to, String subject, String text) {
        deliver(to, subject, text, null, null);
    }

    public void deliver(String to, String subject, String text, String replyTo, String id) {
        if ("disabled".equalsIgnoreCase(mode)) throw new IllegalStateException("Email disabled in private demo");
        if ("resend".equalsIgnoreCase(mode)) {
            resend.send(from, to, subject, text, replyTo, id);
            return;
        }
        if ("smtp".equalsIgnoreCase(mode)) {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(from);
            msg.setTo(to);
            msg.setReplyTo(replyTo);
            msg.setSubject(subject);
            msg.setText(text);
            mailSender.getObject().send(msg);
            return;
        }
        if (!"log".equalsIgnoreCase(mode)) throw new IllegalStateException("Unknown mail mode");
        outbox.add(new SentMail(to, subject, text, null));
        log.info("Email queued in the development outbox. SMTP delivery is disabled.");
    }

    /** Notification emails are opt-in (revcheck.email.notifications-enabled=true) to avoid noise. */
    public void sendIfEnabled(UUID userId, String subject, String message, String link) {
        if (!notificationsEnabled) return;
        users.findById(userId).ifPresent(u -> {
            if (u.getEmail() != null) send(u.getEmail(), "[RevCheck] " + subject, message + (link != null ? "\n\nOpen: " + baseUrl + link : ""));
        });
    }

    /** Development convenience: exposes log-mode emails so verification links can be retrieved in demos. */
    public List<SentMail> outboxFor(String email) {
        return outbox.stream().filter(m -> m.to().equalsIgnoreCase(email)).toList();
    }
}
