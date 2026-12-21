package com.yb04.backend.module.notifications;

import com.yb04.backend.entity.NotificationEntity;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/notifications")
public class NotificationsController {
    private final NotificationsService notificationsService;

    public NotificationsController(NotificationsService notificationsService) {
        this.notificationsService = notificationsService;
    }

    @GetMapping
    public Map<String, Object> listMine() {
        return notificationsService.listMine();
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        return notificationsService.subscribe();
    }

    @PatchMapping("/{id}/read")
    public NotificationEntity markRead(@PathVariable("id") String id) {
        return notificationsService.markRead(id);
    }

    @PostMapping("/read-all")
    public Map<String, Object> markAllRead() {
        return notificationsService.markAllRead();
    }
}
