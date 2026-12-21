package com.yb04.backend.module.documents;

import com.yb04.backend.entity.ProjectDocumentEntity;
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
@RequestMapping("/api/project-documents")
public class ProjectDocumentsController {
    private final ProjectDocumentsService projectDocumentsService;

    public ProjectDocumentsController(ProjectDocumentsService projectDocumentsService) {
        this.projectDocumentsService = projectDocumentsService;
    }

    @GetMapping
    public List<ProjectDocumentEntity> list() {
        return projectDocumentsService.listAllAccessible();
    }

    @PostMapping
    public ProjectDocumentEntity create(@RequestBody Map<String, Object> body) {
        return projectDocumentsService.create(body);
    }

    @PatchMapping("/{docId}")
    public ProjectDocumentEntity update(
            @PathVariable("docId") String docId,
            @RequestBody Map<String, Object> body
    ) {
        return projectDocumentsService.update(docId, body);
    }

    @DeleteMapping("/{docId}")
    public Map<String, Object> delete(@PathVariable("docId") String docId) {
        return projectDocumentsService.delete(docId);
    }
}
