package com.yb04.backend.module.reports;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class ReportsController {
    private final ReportsService reportsService;

    public ReportsController(ReportsService reportsService) {
        this.reportsService = reportsService;
    }

    @GetMapping("/projects/{id}/overview-report")
    public Map<String, Object> getProjectOverview(
            @PathVariable("id") String projectId,
            @RequestParam(required = false) String now,
            @RequestParam(required = false, defaultValue = "false") boolean activeOnly
    ) {
        return reportsService.getProjectOverview(projectId, now, activeOnly);
    }

    @GetMapping("/reports/portfolio")
    public Map<String, Object> getPortfolio(
            @RequestParam(required = false, defaultValue = "all") String period,
            @RequestParam(required = false, defaultValue = "all") String status,
            @RequestParam(required = false) String now,
            @RequestParam(required = false, defaultValue = "false") boolean activeOnly
    ) {
        return reportsService.getPortfolio(period, status, now, activeOnly);
    }
}
