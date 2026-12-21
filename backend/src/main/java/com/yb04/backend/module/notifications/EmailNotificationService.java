package com.yb04.backend.module.notifications;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class EmailNotificationService {
    private static final Logger LOGGER = LoggerFactory.getLogger(EmailNotificationService.class);

    private final JavaMailSender mailSender;
    private final boolean enabled;
    private final String fromAddress;

    public EmailNotificationService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.mail.enabled:false}") boolean enabled,
            @Value("${app.mail.from:}") String fromAddress,
            @Value("${spring.mail.username:}") String mailUsername
    ) {
        this.mailSender = mailSenderProvider.getIfAvailable();
        this.enabled = enabled;
        this.fromAddress = (fromAddress != null && !fromAddress.isBlank()) ? fromAddress.trim() : mailUsername;
    }

    @Async
    public void sendAsync(String toEmail, String subject, String body) {
        if (!enabled || mailSender == null || toEmail == null || toEmail.isBlank() || !toEmail.contains("@")) {
            return;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            if (fromAddress != null && !fromAddress.isBlank()) {
                msg.setFrom(fromAddress);
            }
            msg.setTo(toEmail.trim());
            msg.setSubject("[VN Tech] " + subject);
            msg.setText(body);
            mailSender.send(msg);
        } catch (Exception ex) {
            LOGGER.warn("Failed to send email to {}: {}", toEmail, ex.getMessage());
        }
    }
}
