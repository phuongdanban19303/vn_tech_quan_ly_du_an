package com.yb04.backend.module.reports;

import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.projects.ProjectsService;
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
    private final ProjectsService projectsService;
    private final AuthService authService;

    public ReportsController(
            ReportsService reportsService,
            ProjectsService projectsService,
            AuthService authService
    ) {
        this.reportsService = reportsService;
        this.projectsService = projectsService;
        this.authService = authService;
    }

    @GetMapping("/projects/{id}/overview-report")
    public Map<String, Object> getProjectOverview(
            @PathVariable("id") String projectId,
            @RequestParam(required = false) String now,
            @RequestParam(required = false, defaultValue = "false") boolean activeOnly
    ) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return reportsService.getProjectOverview(projectId, now, activeOnly);
    }

    @GetMapping("/reports/portfolio")
    public Map<String, Object> getPortfolio(
            @RequestParam(required = false, defaultValue = "all") String period,
            @RequestParam(required = false, defaultValue = "all") String status,
            @RequestParam(required = false) String now,
            @RequestParam(required = false, defaultValue = "false") boolean activeOnly
    ) {
        authService.assertLeader();
        return reportsService.getPortfolio(period, status, now, activeOnly);
    }
}
