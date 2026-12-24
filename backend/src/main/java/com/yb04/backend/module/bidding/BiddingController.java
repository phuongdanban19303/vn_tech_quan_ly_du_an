package com.yb04.backend.module.bidding;

import com.yb04.backend.entity.BidPackageEntity;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/bid-packages")
public class BiddingController {
    private final BiddingService biddingService;

    public BiddingController(BiddingService biddingService) {
        this.biddingService = biddingService;
    }

    @GetMapping
    public List<BidPackageEntity> findAll(
            @RequestParam(required = false) String folderPeriod,
            @RequestParam(required = false) String overallStatus,
            @RequestParam(required = false) String query
    ) {
        return biddingService.findAll(folderPeriod, overallStatus, query);
    }

    @PostMapping
    public BidPackageEntity create(@RequestBody Map<String, Object> body) {
        return biddingService.create(body);
    }

    @PatchMapping("/{id}")
    public BidPackageEntity update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.update(id, body);
    }

    @PatchMapping("/{id}/step1")
    public BidPackageEntity updateStep1(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.updateStep1(id, body);
    }

    @PostMapping("/{id}/step1/files")
    public BidPackageEntity addStep1File(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.addStep1File(id, body);
    }

    @PatchMapping("/{id}/step2")
    public BidPackageEntity updateStep2(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.updateStep2(id, body);
    }

    @PostMapping("/{id}/step2/files")
    public BidPackageEntity addStep2File(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.addStep2File(id, body);
    }

    @PatchMapping("/{id}/step3")
    public BidPackageEntity updateStep3(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.updateStep3(id, body);
    }

    @PostMapping("/{id}/step3/finalize")
    public BidPackageEntity finalizeStep3(
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        return biddingService.finalizeStep3(id, body);
    }

    @PostMapping("/{id}/step3/documents")
    public BidPackageEntity addStep3Document(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.addStep3Document(id, body);
    }

    @PatchMapping("/{id}/step3/documents/{docId}")
    public BidPackageEntity updateStep3Document(
            @PathVariable String id,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return biddingService.updateStep3Document(id, docId, body);
    }

    @PostMapping("/{id}/step3/documents/{docId}/files")
    public BidPackageEntity addStep3DocumentFile(
            @PathVariable String id,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return biddingService.addStep3DocumentFile(id, docId, body);
    }

    @DeleteMapping("/{id}/step3/documents/{docId}/files/{fileId}")
    public BidPackageEntity deleteStep3DocumentFile(
            @PathVariable String id,
            @PathVariable String docId,
            @PathVariable String fileId
    ) {
        return biddingService.deleteStep3DocumentFile(id, docId, fileId);
    }

    @PatchMapping("/{id}/step3/documents/{docId}/review")
    public BidPackageEntity reviewStep3Document(
            @PathVariable String id,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return biddingService.reviewStep3Document(id, docId, body);
    }

    @PostMapping("/{id}/step3/documents/{docId}/request-unlock")
    public BidPackageEntity requestUnlockStep3Document(
            @PathVariable String id,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return biddingService.requestUnlockStep3Document(id, docId, body);
    }

    @PostMapping("/{id}/step3/documents/{docId}/unlock")
    public BidPackageEntity unlockApprovedStep3Document(
            @PathVariable String id,
            @PathVariable String docId,
            @RequestBody Map<String, Object> body
    ) {
        return biddingService.unlockApprovedStep3Document(id, docId, body);
    }

    @GetMapping("/{id}/step3/evaluation")
    public Map<String, Object> evaluateStep3(
            @PathVariable String id,
            @RequestParam(required = false) String now
    ) {
        return biddingService.evaluateStep3(id, now);
    }

    @PatchMapping("/{id}/step4")
    public BidPackageEntity updateStep4(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.updateStep4(id, body);
    }

    @PostMapping("/{id}/step4/files")
    public BidPackageEntity addStep4File(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return biddingService.addStep4File(id, body);
    }

    @PostMapping("/{id}/convert-to-project")
    public Map<String, Object> convertToProject(
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        return biddingService.convertToProject(id, body);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String id
    ) {
        return biddingService.delete(authHeader, id);
    }
}
