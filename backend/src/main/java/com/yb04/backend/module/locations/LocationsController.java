package com.yb04.backend.module.locations;

import com.yb04.backend.entity.LocationNodeEntity;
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
@RequestMapping("/api/locations")
public class LocationsController {
    private final LocationsService locationsService;
    private final AuthService authService;

    public LocationsController(LocationsService locationsService, AuthService authService) {
        this.locationsService = locationsService;
        this.authService = authService;
    }

    @GetMapping
    public List<LocationNodeEntity> findAll(@RequestParam(required = false) String projectId) {
        return locationsService.findAll(projectId);
    }

    @PostMapping
    public LocationNodeEntity create(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return locationsService.create(body);
    }

    @PostMapping("/bulk")
    @SuppressWarnings("unchecked")
    public List<LocationNodeEntity> bulkCreate(@RequestBody Map<String, Object> body) {
        authService.assertLeader();
        String projectId = body != null && body.get("projectId") != null ? String.valueOf(body.get("projectId")) : null;
        Object raw = body != null ? (body.get("rows") != null ? body.get("rows") : body.get("items")) : null;
        List<Map<String, Object>> rows = raw instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
        return locationsService.bulkCreate(projectId, rows);
    }

    @PatchMapping("/{id}")
    public LocationNodeEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return locationsService.update(id, body);
    }
}
