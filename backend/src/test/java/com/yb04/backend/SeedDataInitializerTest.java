package com.yb04.backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.yb04.backend.config.SeedDataInitializer;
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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SeedDataInitializerTest {

    @Autowired private SeedDataInitializer seedDataInitializer;
    @Autowired private UserRepository userRepository;
    @Autowired private PartnerRepository partnerRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private LocationNodeRepository locationNodeRepository;
    @Autowired private ProjectAllocationRepository allocationRepository;
    @Autowired private BidPackageRepository bidPackageRepository;
    @Autowired private ProcurementBatchRepository procurementBatchRepository;
    @Autowired private DeliveryBatchRepository deliveryBatchRepository;
    @Autowired private ConstructionTaskRepository constructionTaskRepository;
    @Autowired private AcceptanceDossierRepository acceptanceDossierRepository;

    @Test
    void seedsAll86ProductsAndFullSpec002And003RecordsIntoDatabase() throws Exception {
        boolean seeded = seedDataInitializer.seedIfEmpty();
        assertThat(seeded).isTrue();
        assertThat(userRepository.count()).isEqualTo(6);
        assertThat(partnerRepository.count()).isGreaterThanOrEqualTo(15);
        assertThat(productRepository.count()).isEqualTo(86);
        assertThat(projectRepository.count()).isGreaterThanOrEqualTo(2);
        assertThat(locationNodeRepository.count()).isGreaterThanOrEqualTo(10);
        assertThat(allocationRepository.count()).isGreaterThanOrEqualTo(86);
        assertThat(bidPackageRepository.count()).isGreaterThanOrEqualTo(4);
        assertThat(procurementBatchRepository.count()).isGreaterThanOrEqualTo(4);
        assertThat(deliveryBatchRepository.count()).isGreaterThanOrEqualTo(3);
        assertThat(constructionTaskRepository.count()).isGreaterThanOrEqualTo(3);
        assertThat(acceptanceDossierRepository.count()).isGreaterThanOrEqualTo(2);

        // Idempotency: second call skips because users already exist
        assertThat(seedDataInitializer.seedIfEmpty()).isFalse();
    }
}
