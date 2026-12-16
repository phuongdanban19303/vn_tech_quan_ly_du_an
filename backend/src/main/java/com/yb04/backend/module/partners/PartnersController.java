package com.yb04.backend.module.partners;

import com.yb04.backend.entity.PartnerEntity;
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

    public PartnersController(PartnersService partnersService) {
        this.partnersService = partnersService;
    }

    @GetMapping
    public List<PartnerEntity> findAll(@RequestParam(required = false) String type) {
        return partnersService.findAll(type);
    }

    @PostMapping
    public PartnerEntity create(@RequestBody Map<String, Object> body) {
        return partnersService.create(body);
    }

    @PatchMapping("/{id}")
    public PartnerEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return partnersService.update(id, body);
    }
}
