package com.yb04.backend.module.tasks;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/tasks")
public class GlobalTasksController {
    private final ProjectTasksService projectTasksService;

    public GlobalTasksController(ProjectTasksService projectTasksService) {
        this.projectTasksService = projectTasksService;
    }

    @GetMapping("/workspace")
    public Map<String, Object> workspace(
            @RequestParam(required = false) String phase,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) String bidPackageId,
            @RequestParam(required = false) String projectId
    ) {
        return projectTasksService.getWorkspaceTasks(phase, status, scope, bidPackageId, projectId);
    }
}
