package com.yb04.backend.module.partners;

import com.yb04.backend.entity.PartnerEntity;
import com.yb04.backend.module.auth.AuthService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/partners")
public class PartnersController {
    private final PartnersService partnersService;
    private final AuthService authService;

    public PartnersController(PartnersService partnersService, AuthService authService) {
        this.partnersService = partnersService;
        this.authService = authService;
    }

    @GetMapping
    public List<PartnerEntity> findAll(@RequestParam(required = false) String type) {
        return partnersService.findAll(type);
    }

    @PostMapping
    public PartnerEntity create(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return partnersService.create(body);
    }

    @PostMapping("/bulk")
    @SuppressWarnings("unchecked")
    public List<PartnerEntity> bulkCreate(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        Object raw = body != null ? (body.get("rows") != null ? body.get("rows") : body.get("items")) : null;
        List<Map<String, Object>> rows = raw instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
        return partnersService.bulkCreate(rows);
    }

    @PatchMapping("/{id}")
    public PartnerEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return partnersService.update(id, body);
    }
}
