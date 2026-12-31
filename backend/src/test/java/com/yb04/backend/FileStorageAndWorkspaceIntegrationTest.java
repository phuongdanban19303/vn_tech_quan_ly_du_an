package com.yb04.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.config.SeedDataInitializer;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class FileStorageAndWorkspaceIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private SeedDataInitializer seedDataInitializer;
    @Autowired private TestAuthSupport authSupport;

    @Test
    void uploadsStreamsBlocksExecutableAndEnforcesWorkspaceScopingAndFileApprovalLock() throws Exception {
        seedDataInitializer.seedIfEmpty();
        String leaderBearer = authSupport.leaderBearer();
        String staffBearer = authSupport.staffBearer();
        String leaderJwt = leaderBearer.substring(7);

        // 1. Multipart upload real PDF bytes + download raw binary via ?token=
        byte[] pdfBytes = "%PDF-1.4 YB04 Real File Test".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile multipartFile = new MockMultipartFile(
                "file",
                "Bien-ban-test.pdf",
                "application/pdf",
                pdfBytes
        );
        MvcResult uploadRes = mockMvc.perform(multipart("/api/files/upload")
                        .file(multipartFile)
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.fileName").value("Bien-ban-test.pdf"))
                .andExpect(jsonPath("$.data.fileId").isNotEmpty())
                .andReturn();

        JsonNode uploadData = objectMapper.readTree(uploadRes.getResponse().getContentAsString()).path("data");
        String fileUrl = uploadData.path("fileUrl").asText();

        MvcResult downloadRes = mockMvc.perform(get(fileUrl + "?token=" + leaderJwt))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(downloadRes.getResponse().getContentAsByteArray()).isEqualTo(pdfBytes);

        // 2. Base64 upload + reject .exe blocked extension
        String b64 = Base64.getEncoder().encodeToString("hello-base64".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(post("/api/files/upload-base64")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"ghi-chu.pdf\",\"mimeType\":\"application/pdf\",\"contentBase64\":\"" + b64 + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fileUrl").isNotEmpty());

        mockMvc.perform(post("/api/files/upload-base64")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"malware.exe\",\"mimeType\":\"application/octet-stream\",\"contentBase64\":\"" + b64 + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE_TYPE"));

        // 3. Workspace bootstrap scoping: LEADER sees all projects; STAFF only sees assigned
        MvcResult leaderBoot = mockMvc.perform(get("/api/workspace/bootstrap").header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.users.length()").value(6))
                .andExpect(jsonPath("$.data.projects.length()").value(2))
                .andReturn();
        assertThat(objectMapper.readTree(leaderBoot.getResponse().getContentAsString())
                .path("data").path("users").get(0).has("passwordHash")).isFalse();

        // New staff with no assigned projects sees 0 projects
        String newStaffBearer = authSupport.ensureUserAndBearerToken(
                "user-isolated", "Nhân viên Mới", "newstaff@vntech.vn", "STAFF"
        );
        mockMvc.perform(get("/api/workspace/bootstrap").header("Authorization", newStaffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projects.length()").value(0));

        // 4. Attachment approval lock: Staff uploads to their own procurement batch -> Leader approves -> Staff blocked from deleting (403) -> Leader can delete
        JsonNode bootProcs = objectMapper.readTree(leaderBoot.getResponse().getContentAsString()).path("data").path("procurements");
        String staffProcId = null;
        String staffProcProjectId = null;
        for (JsonNode p : bootProcs) {
            if ("user-2".equals(p.path("assigneeId").asText())) {
                staffProcId = p.path("id").asText();
                staffProcProjectId = p.path("projectId").asText();
                break;
            }
        }
        assertThat(staffProcId).isNotBlank();

        MvcResult procAdd = mockMvc.perform(post("/api/projects/" + staffProcProjectId + "/procurements/" + staffProcId + "/files")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"docType\":\"HD_VAO\",\"fileName\":\"HD-Staff-Lock.pdf\",\"sizeBytes\":1234,\"fileId\":\""
                                + uploadData.path("fileId").asText() + "\",\"fileUrl\":\"" + fileUrl + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode docs = objectMapper.readTree(procAdd.getResponse().getContentAsString()).path("data").path("documents");
        String addedFileId = docs.get(docs.size() - 1).path("id").asText();

        mockMvc.perform(patch("/api/attachments/approval")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entityType\":\"procurement\",\"entityId\":\"" + staffProcId + "\",\"fileId\":\"" + addedFileId + "\",\"approve\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.approvalStatus").value("approved"));

        mockMvc.perform(delete("/api/attachments")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entityType\":\"procurement\",\"entityId\":\"" + staffProcId + "\",\"fileId\":\"" + addedFileId + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("DOCUMENT_LOCKED_APPROVED"));

        mockMvc.perform(delete("/api/attachments")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entityType\":\"procurement\",\"entityId\":\"" + staffProcId + "\",\"fileId\":\"" + addedFileId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deletedFileId").value(addedFileId));

        // 5. Strict Delete RBAC: non-uploader staff cannot delete another user's pending attachment (403); uploader can delete own pending attachment (200)
        MvcResult staffUpload2 = mockMvc.perform(post("/api/projects/" + staffProcProjectId + "/procurements/" + staffProcId + "/files")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"docType\":\"HD_VAO\",\"fileName\":\"HD-Staff-Own.pdf\",\"sizeBytes\":500,\"fileId\":\""
                                + uploadData.path("fileId").asText() + "\",\"fileUrl\":\"" + fileUrl + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode docs2 = objectMapper.readTree(staffUpload2.getResponse().getContentAsString()).path("data").path("documents");
        String ownFileId = docs2.get(docs2.size() - 1).path("id").asText();

        mockMvc.perform(delete("/api/attachments")
                        .header("Authorization", newStaffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entityType\":\"procurement\",\"entityId\":\"" + staffProcId + "\",\"fileId\":\"" + ownFileId + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(delete("/api/attachments")
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entityType\":\"procurement\",\"entityId\":\"" + staffProcId + "\",\"fileId\":\"" + ownFileId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deletedFileId").value(ownFileId));
    }
}
