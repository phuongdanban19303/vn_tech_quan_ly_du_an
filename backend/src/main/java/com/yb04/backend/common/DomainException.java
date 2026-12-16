package com.yb04.backend.common;

import org.springframework.http.HttpStatus;

public class DomainException extends RuntimeException {
    private final ErrorCode code;
    private final HttpStatus status;

    public DomainException(ErrorCode code, HttpStatus status, String message) {
        super(message);
        this.code = code;
        this.status = status;
    }

    public static DomainException badRequest(ErrorCode code, String message) {
        return new DomainException(code, HttpStatus.BAD_REQUEST, message);
    }

    public static DomainException notFound(ErrorCode code, String message) {
        return new DomainException(code, HttpStatus.NOT_FOUND, message);
    }

    public static DomainException conflict(ErrorCode code, String message) {
        return new DomainException(code, HttpStatus.CONFLICT, message);
    }

    public ErrorCode getCode() {
        return code;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
