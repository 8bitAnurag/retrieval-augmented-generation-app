package com.anurag.rag.service;

import com.anurag.rag.Other.IngestionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.reader.tika.TikaDocumentReader;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@Service
public class DocumentService {

	private static final Logger log = LoggerFactory.getLogger(DocumentService.class);

	private final VectorStore vectorStore;
	private final IngestionContext ingestionContext;

	public DocumentService(VectorStore vectorStore, IngestionContext ingestionContext) {
		this.vectorStore = vectorStore;
		this.ingestionContext = ingestionContext;
	}

	public String ingest(MultipartFile file) {
		
		Resource resource = file.getResource();
		TikaDocumentReader reader = new TikaDocumentReader(resource);
		List<Document> documents = reader.get();
		
		String originalFileName = file.getOriginalFilename();
		for (Document doc : documents) {
			doc.getMetadata().put("source", originalFileName);
		}
		
		var splitter = new TokenTextSplitter(300, 100, 5, 10000, true);
		List<Document> splitDocuments = splitter.apply(documents);
		for (Document chunk : splitDocuments) {
			chunk.getMetadata().put("source", originalFileName);
		}
		
		vectorStore.accept(splitDocuments);
		log.info("Ingested {} chunks for {}", splitDocuments.size(), originalFileName);
		ingestionContext.setLastFile(originalFileName);

		return "Processed " + originalFileName + " with " + splitDocuments.size() + " chunks.";
	}
}

