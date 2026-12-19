package com.yb04.backend.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.LocationNodeEntity;
import com.yb04.backend.entity.PartnerEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.entity.ProjectAllocationEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.LocationNodeRepository;
import com.yb04.backend.repository.PartnerRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProductRepository;
import com.yb04.backend.repository.ProjectAllocationRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.UserRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Order(10)
public class SeedDataInitializer implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(SeedDataInitializer.class);

    private final boolean seedEnabled;
    private final String seedFilePath;
    private final ObjectMapper mapper;
    private final UserRepository userRepository;
    private final PartnerRepository partnerRepository;
    private final ProductRepository productRepository;
    private final ProjectRepository projectRepository;
    private final LocationNodeRepository locationNodeRepository;
    private final ProjectAllocationRepository allocationRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProcurementBatchRepository procurementBatchRepository;
    private final DeliveryBatchRepository deliveryBatchRepository;
    private final ConstructionTaskRepository constructionTaskRepository;
    private final AcceptanceDossierRepository acceptanceDossierRepository;

    public SeedDataInitializer(
            @Value("${app.seed.enabled:true}") boolean seedEnabled,
            @Value("${app.seed.file-path:data/seed.json}") String seedFilePath,
            ObjectMapper objectMapper,
            UserRepository userRepository,
            PartnerRepository partnerRepository,
            ProductRepository productRepository,
            ProjectRepository projectRepository,
            LocationNodeRepository locationNodeRepository,
            ProjectAllocationRepository allocationRepository,
            BidPackageRepository bidPackageRepository,
            ProcurementBatchRepository procurementBatchRepository,
            DeliveryBatchRepository deliveryBatchRepository,
            ConstructionTaskRepository constructionTaskRepository,
            AcceptanceDossierRepository acceptanceDossierRepository
    ) {
        this.seedEnabled = seedEnabled;
        this.seedFilePath = seedFilePath;
        this.mapper = objectMapper.copy().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        this.userRepository = userRepository;
        this.partnerRepository = partnerRepository;
        this.productRepository = productRepository;
        this.projectRepository = projectRepository;
        this.locationNodeRepository = locationNodeRepository;
        this.allocationRepository = allocationRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.procurementBatchRepository = procurementBatchRepository;
        this.deliveryBatchRepository = deliveryBatchRepository;
        this.constructionTaskRepository = constructionTaskRepository;
        this.acceptanceDossierRepository = acceptanceDossierRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        if (!seedEnabled || userRepository.count() > 0) {
            return;
        }
        seedIfEmpty();
    }

    @Transactional
    public boolean seedIfEmpty() throws IOException {
        if (userRepository.count() > 0) {
            return false;
        }
        Path resolved = resolveSeedPath();
        if (resolved == null) {
            LOGGER.warn("Seed file not found at '{}', skipping initial database seed.", seedFilePath);
            return false;
        }

        JsonNode root = mapper.readTree(Files.readString(resolved));
        saveArray(root, "users", new TypeReference<List<UserEntity>>() {}, users -> {
            for (UserEntity u : users) {
                if (u.getPasswordHash() == null || u.getPasswordHash().isBlank()) {
                    u.setPasswordHash(AuthService.hashPassword(AuthService.DEFAULT_DEMO_PASSWORD));
                }
                if ("user-1".equals(u.getId())) {
                    u.setSystemRole(AuthService.ROLE_LEADER);
                } else if (u.getSystemRole() == null || u.getSystemRole().isBlank()) {
                    u.setSystemRole(AuthService.ROLE_STAFF);
                }
            }
            userRepository.saveAll(users);
        });
        saveArray(root, "partners", new TypeReference<List<PartnerEntity>>() {}, partnerRepository::saveAll);
        saveArray(root, "products", new TypeReference<List<ProductEntity>>() {}, productRepository::saveAll);
        saveArray(root, "projects", new TypeReference<List<ProjectEntity>>() {}, projectRepository::saveAll);
        saveArray(root, "locations", new TypeReference<List<LocationNodeEntity>>() {}, locationNodeRepository::saveAll);
        saveArray(root, "allocations", new TypeReference<List<ProjectAllocationEntity>>() {}, allocationRepository::saveAll);
        saveArray(root, "bidPackages", new TypeReference<List<BidPackageEntity>>() {}, bidPackageRepository::saveAll);
        saveArray(root, "procurements", new TypeReference<List<ProcurementBatchEntity>>() {}, procurementBatchRepository::saveAll);
        saveArray(root, "deliveries", new TypeReference<List<DeliveryBatchEntity>>() {}, deliveryBatchRepository::saveAll);
        saveArray(root, "constructions", new TypeReference<List<ConstructionTaskEntity>>() {}, constructionTaskRepository::saveAll);
        saveArray(root, "acceptances", new TypeReference<List<AcceptanceDossierEntity>>() {}, acceptanceDossierRepository::saveAll);

        LOGGER.info("Seeded PostgreSQL/JPA database from {}", resolved.toAbsolutePath());
        return true;
    }

    private Path resolveSeedPath() {
        List<Path> candidates = List.of(
                Path.of(seedFilePath),
                Path.of("backend").resolve(seedFilePath)
        );
        for (Path candidate : candidates) {
            if (Files.exists(candidate)) {
                return candidate;
            }
        }
        return null;
    }

    private <T> void saveArray(
            JsonNode root,
            String fieldName,
            TypeReference<List<T>> typeRef,
            java.util.function.Consumer<List<T>> saver
    ) {
        JsonNode node = root.get(fieldName);
        if (node == null || !node.isArray() || node.isEmpty()) {
            return;
        }
        List<T> items = mapper.convertValue(node, typeRef);
        saver.accept(items);
    }
}
