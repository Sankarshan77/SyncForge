package com.syncforge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

@SpringBootApplication
@EnableJpaRepositories(basePackages = "com.syncforge")
@EntityScan(basePackages = "com.syncforge")
public class SyncforgeBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(SyncforgeBackendApplication.class, args);
	}

}
