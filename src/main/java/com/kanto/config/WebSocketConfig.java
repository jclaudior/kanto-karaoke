package com.kanto.config;

import com.kanto.security.GroupAuthorizationService;
import com.kanto.security.KantoUserPrincipal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.core.Authentication;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.security.Principal;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final Pattern GROUP_TOPIC_PATTERN = Pattern.compile("^/topic/groups/(\\d+)(?:/(?:games|gartic|password|impostor))?$");

    private final GroupAuthorizationService groupAuthorizationService;
    private final String corsAllowedOrigins;

    public WebSocketConfig(
            GroupAuthorizationService groupAuthorizationService,
            @Value("${kanto.app.cors-allowed-origins:http://localhost:5173,http://localhost:8080}") String corsAllowedOrigins
    ) {
        this.groupAuthorizationService = groupAuthorizationService;
        this.corsAllowedOrigins = corsAllowedOrigins;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        String[] origins = Arrays.stream(corsAllowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toArray(String[]::new);

        registry.addEndpoint("/ws")
                .setAllowedOrigins(origins)
                .withSockJS();
        registry.addEndpoint("/ws")
                .setAllowedOrigins(origins);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null) {
                    return message;
                }
                if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    String destination = accessor.getDestination();
                    if (destination == null) {
                        throw new MessagingException("Destino WebSocket inválido.");
                    }
                    Matcher matcher = GROUP_TOPIC_PATTERN.matcher(destination);
                    if (!matcher.matches()) {
                        throw new MessagingException("Canal WebSocket não permitido.");
                    }
                    Principal principal = accessor.getUser();
                    if (!(principal instanceof Authentication auth) || !(auth.getPrincipal() instanceof KantoUserPrincipal user)) {
                        throw new MessagingException("Autenticação necessária para receber atualizações em tempo real.");
                    }
                    Long groupId = Long.parseLong(matcher.group(1));
                    if (!groupAuthorizationService.isActiveMember(groupId, user.getId())) {
                        throw new MessagingException("Acesso negado ao canal deste grupo.");
                    }
                }
                if (StompCommand.SEND.equals(accessor.getCommand())) {
                    throw new MessagingException("Envio direto via WebSocket não é permitido. Utilize a API REST.");
                }
                return message;
            }
        });
    }
}
