package com.yb04.backend.module.products;

import com.yb04.backend.entity.ProductEntity;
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
@RequestMapping("/api/products")
public class ProductsController {
    private final ProductsService productsService;
    private final AuthService authService;

    public ProductsController(ProductsService productsService, AuthService authService) {
        this.productsService = productsService;
        this.authService = authService;
    }

    @GetMapping
    public List<ProductEntity> findAll(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String projectId
    ) {
        return productsService.findAll(category, projectId);
    }

    @PostMapping
    public ProductEntity create(@RequestBody Map<String, Object> body) {
        return productsService.create(body);
    }

    @PostMapping("/bulk")
    @SuppressWarnings("unchecked")
    public List<ProductEntity> bulkCreate(@RequestBody Map<String, Object> body) {
        Object raw = body != null ? (body.get("rows") != null ? body.get("rows") : body.get("items")) : null;
        List<Map<String, Object>> rows = raw instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
        return productsService.bulkUpsert(rows);
    }

    @PatchMapping("/{id}")
    public ProductEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        authService.assertLeader();
        return productsService.update(id, body);
    }
}
