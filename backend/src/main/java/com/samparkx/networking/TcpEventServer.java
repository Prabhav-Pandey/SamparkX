package com.samparkx.networking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.samparkx.dto.TcpClientInfo;
import com.samparkx.dto.TcpEventMessage;
import com.samparkx.security.SupabaseAuthService;
import com.samparkx.service.SseBroadcastService;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Core Java TCP Socket Server for SamparkX.
 *
 * <p>Architecture:
 * - Binds a java.net.ServerSocket to a configurable TCP port (default 9090).
 * - Runs an acceptor loop thread calling ServerSocket.accept() for incoming client Sockets.
 * - Dispatches each accepted Socket to a dedicated TcpClientSession on an ExecutorService thread pool.
 * - Maintains a thread-safe ConcurrentHashMap registry of authenticated clients.
 * - Routes & broadcasts events strictly within the target organizationId and forwards them to SSE.
 */
@Service
public class TcpEventServer {

    private static final Logger log = LoggerFactory.getLogger(TcpEventServer.class);

    @Value("${samparkx.tcp.port:9090}")
    private int tcpPort;

    @Value("${samparkx.tcp.max-clients:200}")
    private int maxClients;

    @Value("${samparkx.tcp.shared-secret:samparkx-dev-tcp-secret}")
    private String sharedSecret;

    private final ObjectMapper objectMapper;
    private final SupabaseAuthService supabaseAuthService;
    private final SseBroadcastService sseBroadcastService;

    // Thread-safe client registry keyed by clientId
    private final Map<String, TcpClientSession> clients = new ConcurrentHashMap<>();
    private final ExecutorService clientPool = Executors.newCachedThreadPool();

    private ServerSocket serverSocket;
    private Thread acceptorThread;
    private volatile boolean running = false;

    public TcpEventServer(
            ObjectMapper objectMapper,
            SupabaseAuthService supabaseAuthService,
            SseBroadcastService sseBroadcastService
    ) {
        this.objectMapper = objectMapper;
        this.supabaseAuthService = supabaseAuthService;
        this.sseBroadcastService = sseBroadcastService;
    }

    @PostConstruct
    public void start() {
        try {
            serverSocket = new ServerSocket(tcpPort);
            running = true;

            acceptorThread = new Thread(this::acceptConnections, "samparkx-tcp-acceptor");
            acceptorThread.setDaemon(true);
            acceptorThread.start();

            log.info("SamparkX Java TCP Event Server listening on port {}", tcpPort);
        } catch (IOException e) {
            log.error("Failed to start SamparkX TCP Event Server on port {}: {}", tcpPort, e.getMessage());
        }
    }

    private void acceptConnections() {
        while (running && serverSocket != null && !serverSocket.isClosed()) {
            try {
                // Blocking call waiting for a client TCP handshake
                Socket clientSocket = serverSocket.accept();
                if (clients.size() >= maxClients) {
                    log.warn("Max TCP clients ({}) reached; rejecting connection", maxClients);
                    clientSocket.close();
                    continue;
                }
                clientSocket.setKeepAlive(true);
                TcpClientSession session = new TcpClientSession(clientSocket, this, objectMapper);
                clientPool.submit(session);
            } catch (IOException e) {
                if (running) {
                    log.error("Error accepting TCP client connection: {}", e.getMessage());
                }
            }
        }
    }

    public boolean authorizeClient(String authToken, String organizationId) {
        if (authToken == null || authToken.isBlank()) {
            return false;
        }
        // 1. Allow CLI demo clients authenticating with the configured TCP secret
        if (sharedSecret != null && !sharedSecret.isBlank() && sharedSecret.equals(authToken.trim())) {
            return true;
        }
        // 2. Allow authenticated Supabase users belonging to the target organization
        return supabaseAuthService.verifyOrgMember(authToken, organizationId).isPresent();
    }

    public void registerClient(TcpClientSession session) {
        TcpClientSession previous = clients.put(session.getClientId(), session);
        if (previous != null && previous != session) {
            log.info("Replaced existing TCP session for clientId={}", session.getClientId());
        }
        log.info("Registered TCP client: id={}, role={}, org={}",
                session.getClientId(), session.getRole(), session.getOrganizationId());
    }

    public void unregisterClient(TcpClientSession session) {
        clients.remove(session.getClientId(), session);
        log.info("Unregistered TCP client: id={}, org={}", session.getClientId(), session.getOrganizationId());
    }

    /**
     * Routes an event to all authorized TCP clients in the same organization
     * AND pushes the event to connected browser dashboards via SSE.
     */
    public void routeEvent(TcpEventMessage event, String excludeClientId) {
        String orgId = event.getOrganizationId();
        if (orgId == null || orgId.isBlank()) {
            return;
        }

        // 1. Broadcast to authorized Java TCP clients in the same organization
        for (TcpClientSession client : clients.values()) {
            if (!orgId.equals(client.getOrganizationId())) {
                continue;
            }
            if (excludeClientId != null && excludeClientId.equals(client.getClientId())) {
                continue;
            }
            client.send(event);
        }

        // 2. Broadcast to authorized browser subscribers via Server-Sent Events
        sseBroadcastService.broadcastToOrganization(orgId, event);
    }

    public List<TcpClientInfo> getConnectedClientsForOrganization(String organizationId) {
        return clients.values().stream()
                .filter(c -> organizationId.equals(c.getOrganizationId()))
                .map(TcpClientSession::toInfo)
                .toList();
    }

    public int getActiveClientCount() {
        return clients.size();
    }

    public int getTcpPort() {
        return tcpPort;
    }

    public boolean isRunning() {
        return running && serverSocket != null && !serverSocket.isClosed();
    }

    @PreDestroy
    public void stop() {
        running = false;
        try {
            if (serverSocket != null && !serverSocket.isClosed()) {
                serverSocket.close();
            }
        } catch (IOException ignored) {
        }
        clientPool.shutdownNow();
        log.info("SamparkX Java TCP Event Server stopped");
    }
}
