package com.samparkx.controller;

import com.samparkx.dto.PublishEventRequest;
import com.samparkx.dto.TcpClientInfo;
import com.samparkx.dto.TcpEventMessage;
import com.samparkx.networking.TcpEventServer;
import com.samparkx.security.SupabaseAuthService;
import com.samparkx.service.SseBroadcastService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class EventStreamController {

    private final TcpEventServer tcpEventServer;
    private final SseBroadcastService sseBroadcastService;
    private final SupabaseAuthService supabaseAuthService;

    public EventStreamController(
            TcpEventServer tcpEventServer,
            SseBroadcastService sseBroadcastService,
            SupabaseAuthService supabaseAuthService
    ) {
        this.tcpEventServer = tcpEventServer;
        this.sseBroadcastService = sseBroadcastService;
        this.supabaseAuthService = supabaseAuthService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "service", "SamparkX Backend",
                "tcpServerRunning", tcpEventServer.isRunning(),
                "tcpPort", tcpEventServer.getTcpPort(),
                "activeTcpClients", tcpEventServer.getActiveClientCount(),
                "activeSseSubscribers", sseBroadcastService.getTotalSubscriberCount(),
                "timestamp", Instant.now().toString()
        );
    }

    @GetMapping(value = "/events/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamOrganizationEvents(
            @RequestParam String organizationId,
            @RequestParam String token
    ) {
        SupabaseAuthService.AuthenticatedUser user = supabaseAuthService
                .verifyOrgMember(token, organizationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized SSE stream request"));

        return sseBroadcastService.subscribe(organizationId, user.userId(), user.roleInOrg());
    }

    @PostMapping("/events/publish")
    public ResponseEntity<TcpEventMessage> publishEvent(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody PublishEventRequest request
    ) {
        SupabaseAuthService.AuthenticatedUser user = supabaseAuthService
                .verifyOrgMember(authorization, request.getOrganizationId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized event publish request"));

        TcpEventMessage event = new TcpEventMessage();
        event.setType(request.getType());
        event.setClientId("web-" + user.userId().substring(0, Math.min(8, user.userId().length())));
        event.setRole(user.roleInOrg());
        event.setOrganizationId(request.getOrganizationId());
        event.setEventId(request.getEventId());
        event.setIncidentId(request.getIncidentId());
        event.setIncidentCode(request.getIncidentCode());
        event.setTitle(request.getTitle());
        event.setSeverity(request.getSeverity());
        event.setStatus(request.getStatus());
        event.setResponderId(request.getResponderId());
        event.setResponderName(request.getResponderName());
        event.setActorId(user.userId());
        event.setActorName(user.email());
        event.setMessage(request.getMessage());
        event.setMetadata(request.getMetadata());
        event.setTimestamp(Instant.now().toString());

        // Broadcasts to both connected Java TCP clients and SSE browser subscribers
        tcpEventServer.routeEvent(event, null);

        return ResponseEntity.ok(event);
    }

    @GetMapping("/tcp/clients")
    public List<TcpClientInfo> listConnectedTcpClients(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam String organizationId
    ) {
        supabaseAuthService
                .verifyOrgMember(authorization, organizationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized"));

        return tcpEventServer.getConnectedClientsForOrganization(organizationId);
    }
}
