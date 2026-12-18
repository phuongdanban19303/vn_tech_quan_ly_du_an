package com.yb04.backend.module.tasks;

import com.yb04.backend.entity.ProjectTaskEntity;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{id}/tasks")
public class ProjectTasksController {
    private final ProjectTasksService projectTasksService;

    public ProjectTasksController(ProjectTasksService projectTasksService) {
        this.projectTasksService = projectTasksService;
    }

    @GetMapping
    public List<ProjectTaskEntity> list(@PathVariable("id") String projectId) {
        return projectTasksService.list(projectId);
    }

    @PostMapping
    public ProjectTaskEntity create(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return projectTasksService.create(projectId, body);
    }

    @PostMapping("/apply-template")
    public List<ProjectTaskEntity> applyTemplate(
            @PathVariable("id") String projectId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        String mode = body != null && body.get("mode") != null ? String.valueOf(body.get("mode")) : "skip_if_exists";
        return projectTasksService.applyTemplate(projectId, mode);
    }

    @PatchMapping("/{taskId}")
    public ProjectTaskEntity update(
            @PathVariable("id") String projectId,
            @PathVariable String taskId,
            @RequestBody Map<String, Object> body
    ) {
        return projectTasksService.update(projectId, taskId, body);
    }

    @PostMapping("/{taskId}/claim")
    public ProjectTaskEntity claim(
            @PathVariable("id") String projectId,
            @PathVariable String taskId
    ) {
        return projectTasksService.claim(projectId, taskId);
    }

    @DeleteMapping("/{taskId}")
    public Map<String, Object> delete(
            @PathVariable("id") String projectId,
            @PathVariable String taskId
    ) {
        return projectTasksService.delete(projectId, taskId);
    }
}
