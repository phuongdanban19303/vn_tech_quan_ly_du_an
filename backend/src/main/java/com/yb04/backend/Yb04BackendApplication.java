package com.yb04.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableAsync
public class Yb04BackendApplication {
    public static void main(String[] args) {
        SpringApplication.run(Yb04BackendApplication.class, args);
    }
}
