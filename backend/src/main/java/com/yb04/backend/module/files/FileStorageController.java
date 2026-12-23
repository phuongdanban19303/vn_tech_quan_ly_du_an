package com.yb04.backend.module.files;

import com.yb04.backend.common.ApiResponse;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/files")
public class FileStorageController {
    private final FileStorageService fileStorageService;

    public FileStorageController(FileStorageService fileStorageService) {
        this.fileStorageService = fileStorageService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<Map<String, Object>> uploadMultipart(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "relativePath", required = false) String relativePath
    ) {
        return ApiResponse.ok(fileStorageService.storeMultipart(file, relativePath), "Đã tải file lên máy chủ.");
    }

    @PostMapping(value = "/upload-base64", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ApiResponse<Map<String, Object>> uploadBase64(@RequestBody Map<String, Object> body) {
        String fileName = body != null && body.get("fileName") != null ? String.valueOf(body.get("fileName")) : "";
        String mimeType = body != null && body.get("mimeType") != null ? String.valueOf(body.get("mimeType")) : "";
        String relativePath = body != null && body.get("relativePath") != null ? String.valueOf(body.get("relativePath")) : null;
        Object rawContent = body != null ? (body.get("dataUrl") != null ? body.get("dataUrl") : body.get("contentBase64")) : null;
        String dataUrl = rawContent != null ? String.valueOf(rawContent) : "";
        return ApiResponse.ok(fileStorageService.storeBase64(fileName, mimeType, dataUrl, relativePath), "Đã tải file lên máy chủ.");
    }

    @GetMapping("/{fileId}/content")
    public ResponseEntity<byte[]> getFileContent(@PathVariable String fileId) {
        FileStorageService.StoredFileContent loaded = fileStorageService.loadFileContent(fileId);
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(loaded.meta().getMimeType());
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        String encodedName = URLEncoder.encode(loaded.meta().getOriginalFileName(), StandardCharsets.UTF_8)
                .replace("+", "%20");
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename*=UTF-8''" + encodedName)
                .body(loaded.bytes());
    }
}
