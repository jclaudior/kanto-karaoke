package com.kanto;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class KantoApplication {

	public static void main(String[] args) {
		SpringApplication.run(KantoApplication.class, args);
	}

}
