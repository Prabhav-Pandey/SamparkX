package com.samparkx;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SamparkXApplication {

    public static void main(String[] args) {
        SpringApplication.run(SamparkXApplication.class, args);
    }
}
