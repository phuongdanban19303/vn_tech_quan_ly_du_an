package com.yb04.backend.module.users;

import com.yb04.backend.entity.UserEntity;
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

    public UsersController(UsersService usersService) {
        this.usersService = usersService;
    }

    @GetMapping
    public List<UserEntity> findAll() {
        return usersService.findAll();
    }

    @PostMapping
    public UserEntity create(@RequestBody Map<String, Object> body) {
        return usersService.create(body);
    }

    @PatchMapping("/{id}")
    public UserEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return usersService.update(id, body);
    }
}
