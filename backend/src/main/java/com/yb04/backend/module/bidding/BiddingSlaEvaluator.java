package com.yb04.backend.module.bidding;

import com.yb04.backend.common.ValidationUtils;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class BiddingSlaEvaluator {
    public static final double TWO_DAY_BUFFER_HOURS = 48.0;
    public static final double ONE_DAY_BUFFER_HOURS = 24.0;
    public static final double CRITICAL_LAST_HOURS = 5.0;
    public static final double DOC_DUE_SOON_HOURS = 24.0;
    private static final double MS_PER_HOUR = 3_600_000.0;

    public String formatDurationDaysHours(Double hours) {
        if (hours == null || !Double.isFinite(hours)) {
            return "—";
        }
        double absHours = Math.abs(hours);
        if (absHours == 0.0) {
            return "0 phút";
        }
        if (absHours >= 24.0) {
            long days = (long) Math.floor(absHours / 24.0);
            long remHours = Math.round(absHours - days * 24.0);
            if (remHours >= 24) {
                days += 1;
                remHours = 0;
            }
            return remHours > 0 ? days + " ngày " + remHours + " giờ" : days + " ngày";
        }
        long wholeHours = (long) Math.floor(absHours);
        long minutes = Math.round((absHours - wholeHours) * 60.0);
        if (minutes >= 60) {
            wholeHours += 1;
            minutes = 0;
        }
        if (wholeHours >= 24) {
            return "1 ngày";
        }
        if (wholeHours == 0) {
            return Math.max(1, minutes) + " phút";
        }
        return minutes > 0 ? wholeHours + " giờ " + minutes + " phút" : wholeHours + " giờ";
    }

    @SuppressWarnings("unchecked")
    public String computeFirstCompleteAt(List<Map<String, Object>> documents) {
        if (documents == null || documents.isEmpty()) {
            return null;
        }
        List<Map<String, Object>> required = documents.stream()
                .filter(d -> d != null && !Boolean.FALSE.equals(d.get("isRequired")))
                .toList();
        if (required.isEmpty()) {
            return null;
        }
        Instant latest = null;
        String latestIso = null;
        for (Map<String, Object> doc : required) {
            Object rawFiles = doc.get("files");
            String firstUp = doc.get("firstUploadedAt") != null ? String.valueOf(doc.get("firstUploadedAt")) : null;
            if (!(rawFiles instanceof List<?> list) || list.isEmpty() || firstUp == null || firstUp.isBlank()) {
                return null;
            }
            Instant ts = ValidationUtils.parseIsoOrDate(firstUp, "Thời điểm nộp hồ sơ");
            if (latest == null || ts.isAfter(latest)) {
                latest = ts;
                latestIso = firstUp;
            }
        }
        return latestIso;
    }

    public String classifySlaRating(String referenceIso, String deadlineIso) {
        Instant ref = ValidationUtils.parseIsoOrDate(referenceIso, "Mốc tham chiếu");
        Instant deadline = ValidationUtils.parseIsoOrDate(deadlineIso, "Hạn nộp thầu");
        double remainingHours = (deadline.toEpochMilli() - ref.toEpochMilli()) / MS_PER_HOUR;

        if (remainingHours >= TWO_DAY_BUFFER_HOURS) {
            return "HOAN_THANH_TOT";
        }
        if (remainingHours >= ONE_DAY_BUFFER_HOURS) {
            return "HOAN_THANH";
        }
        if (remainingHours > CRITICAL_LAST_HOURS) {
            return "CHUA_DAP_UNG";
        }
        if (remainingHours >= 0.0) {
            return "YEU";
        }
        return "QUA_HAN";
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> evaluateStep3(Map<String, Object> step3, String nowIso) {
        String evalNow = (nowIso == null || nowIso.isBlank()) ? Instant.now().toString() : nowIso;
        Instant now = ValidationUtils.parseIsoOrDate(evalNow, "Thời điểm đánh giá");

        List<Map<String, Object>> docs = step3 != null && step3.get("requiredDocuments") instanceof List<?> raw
                ? (List<Map<String, Object>>) raw
                : List.of();
        List<Map<String, Object>> requiredDocs = docs.stream()
                .filter(d -> d != null && !Boolean.FALSE.equals(d.get("isRequired")))
                .toList();

        int uploadedCount = 0;
        int approvedCount = 0;
        List<Map<String, Object>> docDeadlines = new ArrayList<>();
        List<Map<String, Object>> alerts = new ArrayList<>();

        for (Map<String, Object> doc : requiredDocs) {
            boolean hasFile = doc.get("files") instanceof List<?> f && !f.isEmpty();
            if (hasFile) uploadedCount++;
            if ("approved".equals(doc.get("status"))) approvedCount++;

            String targetDueAt = doc.get("targetDueAt") != null ? String.valueOf(doc.get("targetDueAt")) : null;
            String docStatus = "on_track";
            Double remHours = null;
            if (targetDueAt != null && !targetDueAt.isBlank()) {
                Instant due = ValidationUtils.parseIsoOrDate(targetDueAt, "Hạn nội bộ hồ sơ");
                remHours = round2((due.toEpochMilli() - now.toEpochMilli()) / MS_PER_HOUR);
                if (!hasFile && remHours < 0) {
                    docStatus = "overdue_missing";
                    alerts.add(Map.of(
                            "code", "DOC_OVERDUE",
                            "severity", "high",
                            "message", "Hồ sơ \"" + doc.get("name") + "\" đã quá hạn nội bộ " + formatDurationDaysHours(remHours) + "."
                    ));
                } else if (!hasFile && remHours <= DOC_DUE_SOON_HOURS) {
                    docStatus = "due_soon";
                    alerts.add(Map.of(
                            "code", "DOC_DUE_SOON",
                            "severity", "medium",
                            "message", "Hồ sơ \"" + doc.get("name") + "\" sắp tới hạn nội bộ (còn " + formatDurationDaysHours(remHours) + ")."
                    ));
                }
            }

            Map<String, Object> dl = new LinkedHashMap<>();
            dl.put("docId", doc.get("id"));
            dl.put("docType", doc.get("docType"));
            dl.put("name", doc.get("name"));
            dl.put("hasFile", hasFile);
            dl.put("targetDueAt", targetDueAt);
            dl.put("remainingHoursToDocDue", remHours);
            dl.put("remainingLabel", formatDurationDaysHours(remHours));
            dl.put("docDeadlineStatus", docStatus);
            docDeadlines.add(dl);
        }

        String deadlineIso = step3 != null && step3.get("submissionDeadline") != null
                ? String.valueOf(step3.get("submissionDeadline"))
                : null;
        String firstCompleteAt = step3 != null && step3.get("firstCompleteAt") != null
                ? String.valueOf(step3.get("firstCompleteAt"))
                : computeFirstCompleteAt(docs);

        Double remainingHours = null;
        String slaRating = "CHUA_HOAN_THANH";
        if (deadlineIso != null && !deadlineIso.isBlank()) {
            Instant deadline = ValidationUtils.parseIsoOrDate(deadlineIso, "Hạn nộp thầu");
            remainingHours = round2((deadline.toEpochMilli() - now.toEpochMilli()) / MS_PER_HOUR);

            if (firstCompleteAt != null && !firstCompleteAt.isBlank()) {
                slaRating = classifySlaRating(firstCompleteAt, deadlineIso);
                if ("HOAN_THANH_TOT".equals(slaRating)) {
                    alerts.add(Map.of("code", "GOOD_BUFFER", "severity", "info", "message", "Đã hoàn tất đủ hồ sơ trước hạn đóng thầu >= 2 ngày."));
                }
            } else {
                if (remainingHours < 0) {
                    slaRating = "QUA_HAN";
                    alerts.add(Map.of("code", "OVERDUE", "severity", "critical", "message", "Đã quá hạn đóng thầu!"));
                } else if (remainingHours <= CRITICAL_LAST_HOURS) {
                    slaRating = "YEU";
                    alerts.add(Map.of("code", "CRITICAL_5H", "severity", "critical", "message", "Cảnh báo tối khẩn: còn " + formatDurationDaysHours(remainingHours) + " nhưng chưa đủ hồ sơ!"));
                } else if (remainingHours <= ONE_DAY_BUFFER_HOURS) {
                    alerts.add(Map.of("code", "WARNING_24H", "severity", "high", "message", "Còn dưới 24 giờ tới hạn đóng thầu (" + formatDurationDaysHours(remainingHours) + ")."));
                } else if (remainingHours <= TWO_DAY_BUFFER_HOURS) {
                    alerts.add(Map.of("code", "WARNING_48H", "severity", "medium", "message", "Còn dưới 2 ngày tới hạn đóng thầu (" + formatDurationDaysHours(remainingHours) + ")."));
                } else {
                    alerts.add(Map.of("code", "ENCOURAGE", "severity", "info", "message", "Khuyến khích hoàn tất toàn bộ hồ sơ trước hạn đóng thầu ít nhất 2 ngày."));
                }
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("slaRating", slaRating);
        result.put("firstCompleteAt", firstCompleteAt);
        result.put("submissionDeadline", deadlineIso);
        result.put("remainingHours", remainingHours);
        result.put("remainingLabel", formatDurationDaysHours(remainingHours));
        result.put("totalRequired", requiredDocs.size());
        result.put("uploadedRequiredCount", uploadedCount);
        result.put("approvedRequiredCount", approvedCount);
        result.put("documentDeadlines", docDeadlines);
        result.put("alerts", alerts);
        return result;
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
