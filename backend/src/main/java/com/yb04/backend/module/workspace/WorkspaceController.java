package com.yb04.backend.module.workspace;

import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class WorkspaceController {
    private final WorkspaceService workspaceService;

    public WorkspaceController(WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return workspaceService.getHealth();
    }

    @GetMapping("/workspace/bootstrap")
    public Map<String, Object> bootstrap() {
        return workspaceService.getBootstrapData();
    }

    @PostMapping("/admin/reset-seed")
    public Map<String, Object> resetSeed() {
        return workspaceService.resetAndReseed();
    }

    @PatchMapping("/attachments/approval")
    public Map<String, Object> setAttachmentApproval(@RequestBody Map<String, Object> body) {
        return workspaceService.setAttachmentApproval(body);
    }

    @DeleteMapping("/attachments")
    public Map<String, Object> deleteAttachment(@RequestBody Map<String, Object> body) {
        return workspaceService.deleteAttachment(body);
    }
}
