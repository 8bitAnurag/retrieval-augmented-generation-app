package com.anurag.rag.Other;

import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;


@Component
public class IngestionContext {

	private final AtomicReference<String> lastFile = new AtomicReference<>();

	public void setLastFile(String fileName) {
		lastFile.set(fileName);
	}

	public Optional<String> getLastFile() {
		return Optional.ofNullable(lastFile.get());
	}
}

