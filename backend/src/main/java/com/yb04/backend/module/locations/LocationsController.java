package com.yb04.backend.module.locations;

import com.yb04.backend.entity.LocationNodeEntity;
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

    public LocationsController(LocationsService locationsService) {
        this.locationsService = locationsService;
    }

    @GetMapping
    public List<LocationNodeEntity> findAll(@RequestParam(required = false) String projectId) {
        return locationsService.findAll(projectId);
    }

    @PostMapping
    public LocationNodeEntity create(@RequestBody Map<String, Object> body) {
        return locationsService.create(body);
    }

    @PatchMapping("/{id}")
    public LocationNodeEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return locationsService.update(id, body);
    }
}
