package com.yb04.backend.module.fulfillment;

import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProjectAllocationEntity;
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
@RequestMapping("/api/projects/{id}")
public class FulfillmentController {
    private final FulfillmentService fulfillmentService;

    public FulfillmentController(FulfillmentService fulfillmentService) {
        this.fulfillmentService = fulfillmentService;
    }

    @GetMapping("/procurements")
    public List<ProcurementBatchEntity> listProcurements(@PathVariable("id") String projectId) {
        return fulfillmentService.listProcurements(projectId);
    }

    @PostMapping("/procurements")
    public ProcurementBatchEntity createProcurement(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.createProcurement(projectId, body);
    }

    @PatchMapping("/procurements/{batchId}")
    public ProcurementBatchEntity updateProcurement(
            @PathVariable("id") String projectId,
            @PathVariable String batchId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateProcurement(projectId, batchId, body);
    }

    @PostMapping("/procurements/{batchId}/files")
    public ProcurementBatchEntity addProcurementFile(
            @PathVariable("id") String projectId,
            @PathVariable String batchId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.addProcurementFile(projectId, batchId, body);
    }

    @GetMapping("/deliveries")
    public List<DeliveryBatchEntity> listDeliveries(@PathVariable("id") String projectId) {
        return fulfillmentService.listDeliveries(projectId);
    }

    @PostMapping("/deliveries")
    public DeliveryBatchEntity createDelivery(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.createDelivery(projectId, body);
    }

    @PatchMapping("/deliveries/{batchId}")
    public DeliveryBatchEntity updateDelivery(
            @PathVariable("id") String projectId,
            @PathVariable String batchId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateDelivery(projectId, batchId, body);
    }

    @PostMapping("/deliveries/{batchId}/files")
    public DeliveryBatchEntity addDeliveryFile(
            @PathVariable("id") String projectId,
            @PathVariable String batchId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.addDeliveryFile(projectId, batchId, body);
    }

    @PatchMapping("/allocations/{allocId}/classification")
    public ProjectAllocationEntity updateClassification(
            @PathVariable("id") String projectId,
            @PathVariable String allocId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateClassification(projectId, allocId, body);
    }

    @GetMapping("/constructions")
    public List<ConstructionTaskEntity> listConstructions(@PathVariable("id") String projectId) {
        return fulfillmentService.listConstructions(projectId);
    }

    @PostMapping("/constructions")
    public ConstructionTaskEntity createConstruction(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.createConstruction(projectId, body);
    }

    @PatchMapping("/constructions/{taskId}")
    public ConstructionTaskEntity updateConstruction(
            @PathVariable("id") String projectId,
            @PathVariable String taskId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateConstruction(projectId, taskId, body);
    }

    @PostMapping("/constructions/{taskId}/commitment-files")
    public ConstructionTaskEntity addConstructionCommitment(
            @PathVariable("id") String projectId,
            @PathVariable String taskId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.addConstructionCommitment(projectId, taskId, body);
    }

    @GetMapping("/acceptance")
    public AcceptanceDossierEntity getAcceptance(@PathVariable("id") String projectId) {
        return fulfillmentService.getAcceptance(projectId);
    }

    @PatchMapping("/acceptance")
    public AcceptanceDossierEntity updateAcceptance(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateAcceptance(projectId, body);
    }

    @PostMapping("/acceptance/documents")
    public AcceptanceDossierEntity addAcceptanceDoc(
            @PathVariable("id") String projectId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.addAcceptanceDoc(projectId, body);
    }

    @PostMapping("/acceptance/documents/{docId}/files")
    public AcceptanceDossierEntity uploadAcceptanceDocFile(
            @PathVariable("id") String projectId,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.uploadAcceptanceDocFile(projectId, docId, body);
    }

    @PatchMapping("/acceptance/documents/{docId}")
    public AcceptanceDossierEntity updateAcceptanceDocStatus(
            @PathVariable("id") String projectId,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return fulfillmentService.updateAcceptanceDocStatus(projectId, docId, body);
    }
}
