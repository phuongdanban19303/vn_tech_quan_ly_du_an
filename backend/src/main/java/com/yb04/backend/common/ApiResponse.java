package com.yb04.backend.common;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

public class ApiResponse<T> {
    private static final ZoneOffset VN_OFFSET = ZoneOffset.ofHours(7);

    private final boolean success;
    private final int status;
    private final String code;
    private final String message;
    private final T data;
    private final String timestamp;

    public ApiResponse(boolean success, int status, String code, String message, T data, String timestamp) {
        this.success = success;
        this.status = status;
        this.code = code;
        this.message = message;
        this.data = data;
        this.timestamp = timestamp;
    }

    public static <T> ApiResponse<T> ok(T data) {
        return ok(data, "Thành công");
    }

    public static <T> ApiResponse<T> ok(T data, String message) {
        return new ApiResponse<>(true, 200, "OK", message, data, nowIsoVn());
    }

    public static <T> ApiResponse<T> error(int status, String code, String message) {
        return new ApiResponse<>(false, status, code, message, null, nowIsoVn());
    }

    private static String nowIsoVn() {
        return OffsetDateTime.now(VN_OFFSET).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
    }

    public boolean isSuccess() { return success; }
    public int getStatus() { return status; }
    public String getCode() { return code; }
    public String getMessage() { return message; }
    public T getData() { return data; }
    public String getTimestamp() { return timestamp; }
}
