package com.yb04.backend.module.projects;

import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
public class ProjectsController {
    private final ProjectsService projectsService;
    private final AuthService authService;

    public ProjectsController(ProjectsService projectsService, AuthService authService) {
        this.projectsService = projectsService;
        this.authService = authService;
    }

    @GetMapping
    public List<ProjectEntity> findAll(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        return authService.filterAccessibleProjects(authHeader, projectsService.findAll());
    }

    @PostMapping
    public ProjectEntity create(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> body
    ) {
        UserEntity actor = authService.getCurrentActor();
        if (actor == null) {
            actor = authService.resolveOptionalUser(authHeader);
        }
        Map<String, Object> payload = body != null ? new LinkedHashMap<>(body) : new LinkedHashMap<>();
        if (actor != null) {
            List<String> memberIds = new ArrayList<>();
            if (payload.get("memberIds") instanceof List<?> rawMembers) {
                for (Object item : rawMembers) {
                    if (item != null) {
                        memberIds.add(String.valueOf(item));
                    }
                }
            }
            if (!memberIds.contains(actor.getId())) {
                memberIds.add(actor.getId());
            }
            payload.put("memberIds", memberIds);
            if (payload.get("leaderId") == null || String.valueOf(payload.get("leaderId")).isBlank()) {
                payload.put("leaderId", actor.getId());
            }
        }
        return projectsService.create(payload);
    }

    @PatchMapping("/{id}")
    public ProjectEntity update(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        authService.assertLeaderIfPresent(authHeader);
        return projectsService.update(id, body);
    }

    @PatchMapping("/{id}/members")
    @SuppressWarnings("unchecked")
    public ProjectEntity updateMembers(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        authService.assertLeaderIfPresent(authHeader);
        List<String> memberIds = body != null && body.get("memberIds") instanceof List<?> list
                ? list.stream().map(String::valueOf).toList()
                : List.of();
        return projectsService.updateMembers(id, memberIds);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String id
    ) {
        authService.assertLeaderIfPresent(authHeader);
        return projectsService.delete(id);
    }
}
