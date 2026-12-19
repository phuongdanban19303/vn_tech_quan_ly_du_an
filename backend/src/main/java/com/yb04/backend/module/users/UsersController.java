package com.yb04.backend.module.users;

import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.workspace.WorkspaceService;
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
@RequestMapping("/api/users")
public class UsersController {
    private final UsersService usersService;
    private final AuthService authService;
    private final WorkspaceService workspaceService;

    public UsersController(UsersService usersService, AuthService authService, WorkspaceService workspaceService) {
        this.usersService = usersService;
        this.authService = authService;
        this.workspaceService = workspaceService;
    }

    @GetMapping
    public List<UserEntity> findAll() {
        return usersService.findAll();
    }

    @GetMapping("/workspace")
    public Map<String, Object> getUsersWorkspace() {
        authService.assertLeader();
        return workspaceService.getUsersWorkspace();
    }

    @PostMapping
    public UserEntity create(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return usersService.create(body);
    }

    @PostMapping("/bulk")
    @SuppressWarnings("unchecked")
    public List<UserEntity> bulkCreate(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        Object raw = body != null ? (body.get("rows") != null ? body.get("rows") : body.get("items")) : null;
        List<Map<String, Object>> rows = raw instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
        return usersService.bulkCreate(rows);
    }

    @PatchMapping("/{id}")
    public UserEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return usersService.update(id, body);
    }

    @PatchMapping("/{id}/role")
    public UserEntity updateRole(@PathVariable String id, @RequestBody Map<String, Object> body) {
        authService.assertLeader();
        String role = body != null && body.get("systemRole") != null ? String.valueOf(body.get("systemRole")) : null;
        return usersService.updateRole(id, role);
    }
}
