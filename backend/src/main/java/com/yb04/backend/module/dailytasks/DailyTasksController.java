package com.yb04.backend.module.dailytasks;

import com.yb04.backend.entity.DailyTaskEntity;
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
@RequestMapping("/api/daily-tasks")
public class DailyTasksController {
    private final DailyTasksService dailyTasksService;

    public DailyTasksController(DailyTasksService dailyTasksService) {
        this.dailyTasksService = dailyTasksService;
    }

    @GetMapping
    public List<DailyTaskEntity> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String assigneeId,
            @RequestParam(required = false) Boolean mineOnly,
            @RequestParam(required = false) String query
    ) {
        return dailyTasksService.list(status, priority, assigneeId, mineOnly, query);
    }

    @GetMapping("/overview")
    public Map<String, Object> overview(
            @RequestParam(required = false) String period,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String workloadScope
    ) {
        return dailyTasksService.getOverview(period, date, workloadScope);
    }

    @PostMapping
    public DailyTaskEntity create(@RequestBody Map<String, Object> body) {
        return dailyTasksService.create(body);
    }

    @PatchMapping("/{id}")
    public DailyTaskEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return dailyTasksService.update(id, body);
    }

    @PostMapping("/{id}/claim")
    public DailyTaskEntity claim(@PathVariable String id) {
        return dailyTasksService.claim(id);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable String id) {
        return dailyTasksService.delete(id);
    }
}
