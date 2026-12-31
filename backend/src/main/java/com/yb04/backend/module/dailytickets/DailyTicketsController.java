package com.yb04.backend.module.dailytickets;

import com.yb04.backend.entity.DailyTicketEntity;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/daily-tickets")
public class DailyTicketsController {
    private final DailyTicketsService dailyTicketsService;

    public DailyTicketsController(DailyTicketsService dailyTicketsService) {
        this.dailyTicketsService = dailyTicketsService;
    }

    @GetMapping
    public List<DailyTicketEntity> list(@RequestParam(required = false) String query) {
        return dailyTicketsService.list(query);
    }

    @PostMapping
    public DailyTicketEntity create(@RequestBody Map<String, Object> body) {
        return dailyTicketsService.create(body);
    }

    @PatchMapping("/{id}")
    public DailyTicketEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return dailyTicketsService.update(id, body);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable String id) {
        return dailyTicketsService.delete(id);
    }

    @PostMapping("/{id}/create-task")
    public Map<String, Object> createTaskFromTicket(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        return dailyTicketsService.createTaskFromTicket(id, body);
    }
}
