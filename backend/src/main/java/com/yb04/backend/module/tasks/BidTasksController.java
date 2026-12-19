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
@RequestMapping("/api/bid-packages/{id}/tasks")
public class BidTasksController {
    private final ProjectTasksService projectTasksService;

    public BidTasksController(ProjectTasksService projectTasksService) {
        this.projectTasksService = projectTasksService;
    }

    @GetMapping
    public List<ProjectTaskEntity> list(@PathVariable("id") String bidPackageId) {
        return projectTasksService.listForBid(bidPackageId);
    }

    @PostMapping
    public ProjectTaskEntity create(
            @PathVariable("id") String bidPackageId,
            @RequestBody Map<String, Object> body
    ) {
        return projectTasksService.createForBid(bidPackageId, body);
    }

    @PostMapping("/apply-template")
    public List<ProjectTaskEntity> applyTemplate(
            @PathVariable("id") String bidPackageId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        return projectTasksService.applyTemplateForBid(bidPackageId, body);
    }

    @PatchMapping("/{taskId}")
    public ProjectTaskEntity update(
            @PathVariable("id") String bidPackageId,
            @PathVariable String taskId,
            @RequestBody Map<String, Object> body
    ) {
        return projectTasksService.updateForBid(bidPackageId, taskId, body);
    }

    @PostMapping("/{taskId}/claim")
    public ProjectTaskEntity claim(
            @PathVariable("id") String bidPackageId,
            @PathVariable String taskId
    ) {
        return projectTasksService.claimForBid(bidPackageId, taskId);
    }

    @DeleteMapping("/{taskId}")
    public Map<String, Object> delete(
            @PathVariable("id") String bidPackageId,
            @PathVariable String taskId
    ) {
        return projectTasksService.deleteForBid(bidPackageId, taskId);
    }
}
