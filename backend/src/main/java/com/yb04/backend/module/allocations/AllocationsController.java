package com.yb04.backend.module.allocations;

import com.yb04.backend.entity.ProjectAllocationEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.projects.ProjectsService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/allocations")
public class AllocationsController {
    private final AllocationsService allocationsService;
    private final ProjectsService projectsService;
    private final AuthService authService;

    public AllocationsController(
            AllocationsService allocationsService,
            ProjectsService projectsService,
            AuthService authService
    ) {
        this.allocationsService = allocationsService;
        this.projectsService = projectsService;
        this.authService = authService;
    }

    @GetMapping
    public List<ProjectAllocationEntity> findByProject(@PathVariable String projectId) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return allocationsService.findByProject(projectId);
    }

    @PostMapping
    public ProjectAllocationEntity create(
            @PathVariable String projectId,
            @RequestBody Map<String, Object> body
    ) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return allocationsService.create(projectId, body);
    }

    @PostMapping("/import")
    public Map<String, Object> importBom(
            @PathVariable String projectId,
            @RequestBody Map<String, Object> body
    ) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return allocationsService.importBom(projectId, body);
    }

    @PatchMapping("/{allocationId}")
    public ProjectAllocationEntity update(
            @PathVariable String projectId,
            @PathVariable String allocationId,
            @RequestBody Map<String, Object> body
    ) {
        authService.assertLeader();
        return allocationsService.update(projectId, allocationId, body);
    }
}
