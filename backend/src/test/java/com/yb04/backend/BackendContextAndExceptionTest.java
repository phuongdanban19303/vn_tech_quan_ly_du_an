package com.yb04.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class BackendContextAndExceptionTest {

    @Test
    void contextLoadsAndValidationEnforcesGuardClauses() {
        assertThat(ValidationUtils.requireNonEmpty("  YB04 ", "Mã dự án")).isEqualTo("YB04");

        assertThatThrownBy(() -> ValidationUtils.requireNonEmpty("   ", "Mã dự án"))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getCode()).isEqualTo(ErrorCode.INVALID_INPUT);
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                });

        assertThatThrownBy(() -> ValidationUtils.validateAttachmentExtensionAndSize(
                "virus.exe", 1024L, Set.of(".pdf"), "STEP1"))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).getCode()).isEqualTo(ErrorCode.INVALID_FILE_TYPE));

        assertThatThrownBy(() -> ValidationUtils.validateAttachmentExtensionAndSize(
                "huge.pdf", ValidationUtils.MAX_FILE_SIZE_BYTES + 1, Set.of(".pdf"), "STEP1"))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> assertThat(((DomainException) ex).getCode()).isEqualTo(ErrorCode.FILE_TOO_LARGE));
    }
}
