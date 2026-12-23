package com.yb04.backend.module.files;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.StoredFileEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthContextHolder;
import com.yb04.backend.repository.StoredFileRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class FileStorageService {
    private static final long MAX_FILE_SIZE_BYTES = 25L * 1024L * 1024L;
    private static final Set<String> BLOCKED_EXTENSIONS = Set.of(
            ".exe", ".bat", ".cmd", ".sh", ".ps1", ".msi", ".js", ".vbs", ".scr", ".com"
    );

    private final Path uploadRoot;
    private final StoredFileRepository storedFileRepository;

    public FileStorageService(
            @Value("${app.upload.dir:uploads}") String uploadDir,
            StoredFileRepository storedFileRepository
    ) {
        this.uploadRoot = Path.of(uploadDir).toAbsolutePath().normalize();
        this.storedFileRepository = storedFileRepository;
    }

    public Map<String, Object> storeMultipart(MultipartFile file) {
        return storeMultipart(file, null);
    }

    public Map<String, Object> storeMultipart(MultipartFile file, String relativePath) {
        if (file == null || file.isEmpty()) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Vui lòng chọn file hợp lệ để tải lên.");
        }
        String originalName = sanitizeFileName(file.getOriginalFilename());
        validateFilePolicy(originalName, file.getSize());
        try {
            Map<String, Object> saved = saveBytes(originalName, file.getContentType(), file.getBytes());
            String safeRelPath = sanitizeRelativePath(relativePath);
            if (!safeRelPath.isEmpty()) {
                saved.put("relativePath", safeRelPath);
            }
            return saved;
        } catch (IOException ex) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.INTERNAL_SERVER_ERROR, "Không thể lưu file lên máy chủ.");
        }
    }

    public Map<String, Object> storeBase64(String fileName, String mimeType, String base64OrDataUrl) {
        return storeBase64(fileName, mimeType, base64OrDataUrl, null);
    }

    public Map<String, Object> storeBase64(String fileName, String mimeType, String base64OrDataUrl, String relativePath) {
        String originalName = sanitizeFileName(fileName);
        if (base64OrDataUrl == null || base64OrDataUrl.isBlank()) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Nội dung file trống.");
        }
        String pureBase64 = base64OrDataUrl;
        String resolvedMime = mimeType;
        int commaIdx = base64OrDataUrl.indexOf(',');
        if (base64OrDataUrl.startsWith("data:") && commaIdx > 0) {
            String meta = base64OrDataUrl.substring(5, commaIdx);
            int semiIdx = meta.indexOf(';');
            if ((resolvedMime == null || resolvedMime.isBlank()) && semiIdx > 0) {
                resolvedMime = meta.substring(0, semiIdx);
            }
            pureBase64 = base64OrDataUrl.substring(commaIdx + 1);
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(pureBase64);
        } catch (IllegalArgumentException ex) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Nội dung Base64 của file không hợp lệ.");
        }
        validateFilePolicy(originalName, bytes.length);
        Map<String, Object> saved = saveBytes(originalName, resolvedMime, bytes);
        String safeRelPath = sanitizeRelativePath(relativePath);
        if (!safeRelPath.isEmpty()) {
            saved.put("relativePath", safeRelPath);
        }
        return saved;
    }

    public StoredFileContent loadFileContent(String fileId) {
        StoredFileEntity meta = storedFileRepository.findById(fileId)
                .orElseThrow(() -> new DomainException(
                        ErrorCode.ENTITY_NOT_FOUND, HttpStatus.NOT_FOUND, "Không tìm thấy file tài liệu \"" + fileId + "\"."));
        Path targetPath = uploadRoot.resolve(meta.getStoredFileName()).normalize();
        if (!targetPath.startsWith(uploadRoot) || !Files.exists(targetPath)) {
            throw new DomainException(ErrorCode.ENTITY_NOT_FOUND, HttpStatus.NOT_FOUND, "File vật lý không tồn tại trên máy chủ.");
        }
        try {
            byte[] bytes = Files.readAllBytes(targetPath);
            return new StoredFileContent(meta, bytes);
        } catch (IOException ex) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.INTERNAL_SERVER_ERROR, "Không thể đọc nội dung file từ máy chủ.");
        }
    }

    private Map<String, Object> saveBytes(String originalName, String mimeType, byte[] bytes) {
        try {
            Files.createDirectories(uploadRoot);
            String id = "file-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
            String ext = extractExtension(originalName);
            String storedName = id + ext;
            Files.write(uploadRoot.resolve(storedName), bytes);

            UserEntity actor = AuthContextHolder.getCurrentUser();
            String nowIso = OffsetDateTime.now(ZoneOffset.ofHours(7)).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
            String resolvedMime = (mimeType != null && !mimeType.isBlank()) ? mimeType : guessMimeByExtension(ext);

            StoredFileEntity entity = new StoredFileEntity();
            entity.setId(id);
            entity.setOriginalFileName(originalName);
            entity.setStoredFileName(storedName);
            entity.setMimeType(resolvedMime);
            entity.setSizeBytes((long) bytes.length);
            entity.setUploadedBy(actor != null ? actor.getId() : null);
            entity.setUploadedAt(nowIso);
            storedFileRepository.save(entity);

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("id", id);
            res.put("fileId", id);
            res.put("fileName", originalName);
            res.put("mimeType", resolvedMime);
            res.put("sizeBytes", bytes.length);
            res.put("uploadedBy", entity.getUploadedBy());
            res.put("uploadedAt", nowIso);
            res.put("fileUrl", "/api/files/" + id + "/content");
            return res;
        } catch (IOException ex) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.INTERNAL_SERVER_ERROR, "Không thể ghi file xuống ổ đĩa.");
        }
    }

    private void validateFilePolicy(String fileName, long sizeBytes) {
        if (sizeBytes <= 0) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "File tải lên không được rỗng.");
        }
        if (sizeBytes > MAX_FILE_SIZE_BYTES) {
            throw new DomainException(ErrorCode.FILE_TOO_LARGE, HttpStatus.BAD_REQUEST, "Dung lượng file vượt quá 25MB.");
        }
        String ext = extractExtension(fileName).toLowerCase();
        if (BLOCKED_EXTENSIONS.contains(ext)) {
            throw new DomainException(ErrorCode.INVALID_FILE_TYPE, HttpStatus.BAD_REQUEST, "Định dạng file \"" + ext + "\" bị cấm tải lên vì lý do bảo mật.");
        }
    }

    public static String sanitizeRelativePath(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String normalized = raw.replace('\\', '/').trim();
        String[] segments = normalized.split("/");
        StringBuilder out = new StringBuilder();
        for (String segment : segments) {
            String cleaned = segment.trim();
            if (cleaned.isEmpty() || ".".equals(cleaned) || "..".equals(cleaned)) {
                continue;
            }
            if (out.length() > 0) {
                out.append('/');
            }
            out.append(cleaned);
        }
        return out.toString();
    }

    private String sanitizeFileName(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Tên file không được để trống.");
        }
        String base = Path.of(raw).getFileName().toString().trim();
        if (base.isEmpty()) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Tên file không hợp lệ.");
        }
        return base;
    }

    private String extractExtension(String name) {
        int dot = name.lastIndexOf('.');
        return dot >= 0 ? name.substring(dot) : "";
    }

    private String guessMimeByExtension(String ext) {
        return switch (ext.toLowerCase()) {
            case ".pdf" -> "application/pdf";
            case ".png" -> "image/png";
            case ".jpg", ".jpeg" -> "image/jpeg";
            case ".webp" -> "image/webp";
            case ".docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case ".xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case ".csv" -> "text/csv;charset=utf-8";
            case ".txt" -> "text/plain;charset=utf-8";
            default -> "application/octet-stream";
        };
    }

    public record StoredFileContent(StoredFileEntity meta, byte[] bytes) {}
}
