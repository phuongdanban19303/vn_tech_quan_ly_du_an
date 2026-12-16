package com.yb04.backend.module.projects;

import com.yb04.backend.entity.ProjectEntity;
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
@RequestMapping("/api/projects")
public class ProjectsController {
    private final ProjectsService projectsService;

    public ProjectsController(ProjectsService projectsService) {
        this.projectsService = projectsService;
    }

    @GetMapping
    public List<ProjectEntity> findAll() {
        return projectsService.findAll();
    }

    @PostMapping
    public ProjectEntity create(@RequestBody Map<String, Object> body) {
        return projectsService.create(body);
    }

    @PatchMapping("/{id}")
    public ProjectEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return projectsService.update(id, body);
    }
}
