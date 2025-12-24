package com.anurag.rag.service;

import com.anurag.rag.Other.IngestionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.stereotype.Service;

import java.nio.file.Paths;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class ChatService {

	private static final Logger log = LoggerFactory.getLogger(ChatService.class);

	private final ChatClient chatClient;
	private final VectorStore vectorStore;
	private final IngestionContext ingestionContext;

	public ChatService(ChatClient.Builder builder, VectorStore vectorStore, IngestionContext ingestionContext) {
		this.chatClient = builder.build();
		this.vectorStore = vectorStore;
		this.ingestionContext = ingestionContext;
	}

	public String chat(String message, String fileName) {
		var requestBuilder = SearchRequest.builder()
				.query(message)
				.topK(4);

		String targetFile = fileName;
		if (targetFile == null || targetFile.isBlank()) {
			targetFile = ingestionContext.getLastFile().orElse(null);
			if (targetFile == null) {
				return "No file specified and no recently ingested file found.";
			}
			log.info("No file param provided; using last ingested file: {}", targetFile);
		}

		String sanitizedFileName = Paths.get(targetFile).getFileName().toString().trim();
		sanitizedFileName = sanitizedFileName.replace("'", "''");
		requestBuilder.filterExpression("source == '" + sanitizedFileName + "'");
		log.info("Applying metadata filter for source: {}", sanitizedFileName);

		SearchRequest request = requestBuilder.build();
		List<Document> similarDocuments = vectorStore.similaritySearch(request);
		log.info("Retrieved {} documents for message '{}'", similarDocuments.size(), message);
		similarDocuments.forEach(doc -> log.debug("Doc source metadata: {}", doc.getMetadata().get("source")));

		String context = similarDocuments.stream()
				.map(Document::getText)
				.collect(Collectors.joining("\n"));

		String finalPrompt = "System: Use this data to answer the user: \n" + context +
				"\n\nUser Question: " + message;

		return chatClient.prompt()
				.user(finalPrompt)
				.call()
				.content();
	}
}

