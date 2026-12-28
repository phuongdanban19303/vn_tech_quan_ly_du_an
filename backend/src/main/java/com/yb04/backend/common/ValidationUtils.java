package com.yb04.backend.common;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;

public final class ValidationUtils {
    public static final long MAX_FILE_SIZE_BYTES = 25L * 1024L * 1024L;
    public static final ZoneOffset VN_ZONE_OFFSET = ZoneOffset.ofHours(7);
    public static final Set<String> FORBIDDEN_EXTENSIONS = Set.of(".exe", ".bat", ".sh", ".js");
    private static final DateTimeFormatter VN_DISPLAY_DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter VN_DISPLAY_DATETIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");

    private ValidationUtils() {
    }

    public static String requireNonEmpty(String value, String fieldLabel) {
        if (value == null || value.trim().isEmpty()) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    fieldLabel + " không được để trống."
            );
        }
        return value.trim();
    }

    public static String optionalString(String value) {
        return value == null ? "" : value.trim();
    }

    public static double requireNonNegative(Double value, String fieldLabel) {
        if (value == null || !Double.isFinite(value) || value < 0) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    fieldLabel + " phải là số >= 0."
            );
        }
        return value;
    }

    public static int requirePositiveInt(Integer value, String fieldLabel) {
        if (value == null || value <= 0) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    fieldLabel + " phải là số nguyên > 0."
            );
        }
        return value;
    }

    public static int requireNonNegativeInt(Integer value, String fieldLabel) {
        if (value == null || value < 0) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    fieldLabel + " phải là số nguyên >= 0."
            );
        }
        return value;
    }

    public static String requireEnum(String value, Collection<String> allowed, String fieldLabel) {
        String normalized = requireNonEmpty(value, fieldLabel);
        if (!allowed.contains(normalized)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_ENUM_VALUE,
                    fieldLabel + " \"" + normalized + "\" không hợp lệ."
            );
        }
        return normalized;
    }

    public static Instant parseIsoOrDate(String value, String fieldLabel) {
        String trimmed = requireNonEmpty(value, fieldLabel);
        try {
            if (trimmed.length() == 10 && trimmed.charAt(4) == '-' && trimmed.charAt(7) == '-') {
                return LocalDate.parse(trimmed).atStartOfDay().toInstant(VN_ZONE_OFFSET);
            }
            return OffsetDateTime.parse(trimmed).toInstant();
        } catch (Exception ex) {
            try {
                return Instant.parse(trimmed);
            } catch (Exception ex2) {
                try {
                    return LocalDateTime.parse(trimmed).toInstant(VN_ZONE_OFFSET);
                } catch (Exception ex3) {
                    throw DomainException.badRequest(
                            ErrorCode.INVALID_INPUT,
                            fieldLabel + " không đúng định dạng ngày/giờ ISO hợp lệ."
                    );
                }
            }
        }
    }

    public static String optionalIsoOrDate(String value, String fieldLabel) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        parseIsoOrDate(value, fieldLabel);
        return value.trim();
    }

    public static String formatVnDisplayDateTime(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        String trimmed = value.trim();
        try {
            Instant instant = parseIsoOrDate(trimmed, "Ngày");
            OffsetDateTime odt = instant.atOffset(VN_ZONE_OFFSET);
            if (trimmed.length() == 10 && trimmed.charAt(4) == '-' && trimmed.charAt(7) == '-') {
                return odt.format(VN_DISPLAY_DATE_FMT);
            }
            return odt.format(VN_DISPLAY_DATETIME_FMT);
        } catch (Exception ex) {
            return trimmed;
        }
    }

    public static void validateDateRange(String startDate, String endDate, String startLabel, String endLabel) {
        if (startDate == null || startDate.isBlank() || endDate == null || endDate.isBlank()) {
            return;
        }
        Instant start = parseIsoOrDate(startDate, startLabel);
        Instant end = parseIsoOrDate(endDate, endLabel);
        if (end.isBefore(start)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_DATE_RANGE,
                    endLabel + " không được nhỏ hơn " + startLabel + "."
            );
        }
    }

    public static String extractExtension(String fileName) {
        String cleaned = requireNonEmpty(fileName, "Tên file");
        int dotIdx = cleaned.lastIndexOf('.');
        if (dotIdx <= 0 || dotIdx == cleaned.length() - 1) {
            return "";
        }
        return cleaned.substring(dotIdx).toLowerCase(Locale.ROOT);
    }

    public static String validateAttachmentExtensionAndSize(
            String fileName,
            Long sizeBytes,
            Set<String> allowedExtensions,
            String stepLabel
    ) {
        String ext = extractExtension(fileName);
        if (ext.isEmpty() || FORBIDDEN_EXTENSIONS.contains(ext) || !allowedExtensions.contains(ext)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_FILE_TYPE,
                    "Định dạng file \"" + (ext.isEmpty() ? "không xác định" : ext) + "\" không hợp lệ cho " + stepLabel + "."
            );
        }
        if (sizeBytes == null || sizeBytes <= 0) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Dung lượng file phải > 0."
            );
        }
        if (sizeBytes > MAX_FILE_SIZE_BYTES) {
            throw DomainException.badRequest(
                    ErrorCode.FILE_TOO_LARGE,
                    "Dung lượng file vượt quá giới hạn 25MB."
            );
        }
        return ext;
    }
}
