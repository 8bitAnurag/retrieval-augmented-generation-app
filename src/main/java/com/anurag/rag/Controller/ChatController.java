package com.anurag.rag.Controller;

import com.anurag.rag.service.ChatService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ChatController {
	
	private final ChatService chatService;
	
	public ChatController(ChatService chatService) {
		this.chatService = chatService;
	}
	
	@GetMapping("/api/chat")
	public String chat(@RequestParam("message") String message,
			@RequestParam(value = "file", required = false) String fileName) {
		return chatService.chat(message, fileName);
	}
}
