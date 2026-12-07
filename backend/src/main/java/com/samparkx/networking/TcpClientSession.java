package com.samparkx.networking;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samparkx.dto.TcpClientInfo;
import com.samparkx.dto.TcpEventMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.Socket;
import java.time.Instant;
import java.util.Set;

/**
 * Dedicated worker Runnable handling one persistent TCP Socket connection.
 *
 * <p>Lifecycle:
 * 1. Wraps socket InputStream/OutputStream in DataInputStream/DataOutputStream.
 * 2. Requires a valid CLIENT_REGISTER handshake before accepting or receiving events.
 * 3. Loops reading framed NDJSON messages until the client disconnects or an error occurs.
 * 4. Cleans up socket resources and unregisters from TcpEventServer in finally block.
 */
public class TcpClientSession implements Runnable {

    private static final Logger log = LoggerFactory.getLogger(TcpClientSession.class);
    private static final Set<String> ALLOWED_ROLES = Set.of("ADMIN", "RESPONDER");

    private final Socket socket;
    private final TcpEventServer server;
    private final ObjectMapper objectMapper;
    private final String connectedAt;
    private final Object writeLock = new Object();

    private DataInputStream in;
    private DataOutputStream out;

    private volatile boolean registered = false;
    private volatile String clientId;
    private volatile String organizationId;
    private volatile String role;

    public TcpClientSession(Socket socket, TcpEventServer server, ObjectMapper objectMapper) {
        this.socket = socket;
        this.server = server;
        this.objectMapper = objectMapper;
        this.connectedAt = Instant.now().toString();
    }

    @Override
    public void run() {
        String remoteAddress = socket.getRemoteSocketAddress() != null
                ? socket.getRemoteSocketAddress().toString()
                : "unknown";
        log.info("Accepted TCP socket connection from {}", remoteAddress);

        try {
            // Wrap raw Socket streams with buffered DataInputStream / DataOutputStream
            this.in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
            this.out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));

            // Step 1: Client Registration Handshake
            TcpEventMessage registerMsg = TcpProtocol.readMessage(in, objectMapper);
            if (registerMsg == null) {
                return;
            }
            if (!handleRegistration(registerMsg)) {
                return;
            }

            // Step 2: Persistent Message Read Loop
            while (!socket.isClosed()) {
                TcpEventMessage incoming;
                try {
                    incoming = TcpProtocol.readMessage(in, objectMapper);
                } catch (JsonProcessingException jsonEx) {
                    log.warn("Malformed JSON frame from client {}: {}", clientId, jsonEx.getMessage());
                    sendError("Malformed JSON payload");
                    continue;
                }
                if (incoming == null) {
                    log.info("TCP client {} disconnected cleanly", clientId);
                    break;
                }
                handleIncomingMessage(incoming);
            }
        } catch (IOException e) {
            log.info("TCP connection closed for client {} ({}): {}", clientId, remoteAddress, e.getMessage());
        } finally {
            cleanup();
        }
    }

    private boolean handleRegistration(TcpEventMessage msg) throws IOException {
        if (!"CLIENT_REGISTER".equals(msg.getType())) {
            sendError("First message must be CLIENT_REGISTER");
            return false;
        }
        if (isBlank(msg.getClientId()) || isBlank(msg.getOrganizationId()) || isBlank(msg.getRole())) {
            sendError("CLIENT_REGISTER requires clientId, organizationId, and role");
            return false;
        }

        String normalizedRole = msg.getRole().trim().toUpperCase();
        if (!ALLOWED_ROLES.contains(normalizedRole)) {
            sendError("Invalid role. Expected ADMIN or RESPONDER");
            return false;
        }

        if (!server.authorizeClient(msg.getAuthToken(), msg.getOrganizationId().trim())) {
            sendError("Unauthorized TCP client credentials for organization");
            return false;
        }

        this.clientId = msg.getClientId().trim();
        this.organizationId = msg.getOrganizationId().trim();
        this.role = normalizedRole;
        this.registered = true;

        server.registerClient(this);

        // Acknowledge registration to this client
        TcpEventMessage ack = new TcpEventMessage();
        ack.setType("CLIENT_CONNECTED");
        ack.setClientId(this.clientId);
        ack.setOrganizationId(this.organizationId);
        ack.setRole(this.role);
        ack.setMessage("Registered with SamparkX TCP Event Server");
        send(ack);

        // Notify other clients & SSE dashboards in the same organization
        TcpEventMessage broadcast = new TcpEventMessage();
        broadcast.setType("CLIENT_CONNECTED");
        broadcast.setClientId(this.clientId);
        broadcast.setOrganizationId(this.organizationId);
        broadcast.setRole(this.role);
        broadcast.setMessage(this.role + " TCP client '" + this.clientId + "' connected");
        server.routeEvent(broadcast, this.clientId);

        return true;
    }

    private void handleIncomingMessage(TcpEventMessage incoming) {
        if (!registered) {
            return;
        }
        // Stamp authoritative client & organization identity on the server side
        incoming.setClientId(this.clientId);
        incoming.setOrganizationId(this.organizationId);
        incoming.setRole(this.role);
        if (isBlank(incoming.getTimestamp())) {
            incoming.setTimestamp(Instant.now().toString());
        }

        if ("PING".equals(incoming.getType())) {
            TcpEventMessage pong = new TcpEventMessage();
            pong.setType("PONG");
            pong.setClientId(this.clientId);
            pong.setOrganizationId(this.organizationId);
            send(pong);
            return;
        }

        log.info("Received TCP event [{}] from client={} org={}", incoming.getType(), clientId, organizationId);
        server.routeEvent(incoming, null);
    }

    public boolean send(TcpEventMessage message) {
        if (socket.isClosed() || out == null) {
            return false;
        }
        synchronized (writeLock) {
            try {
                TcpProtocol.writeMessage(out, objectMapper, message);
                return true;
            } catch (IOException e) {
                log.debug("Failed sending TCP message to {}: {}", clientId, e.getMessage());
                return false;
            }
        }
    }

    private void sendError(String errorMessage) {
        TcpEventMessage err = new TcpEventMessage();
        err.setType("ERROR");
        err.setMessage(errorMessage);
        send(err);
    }

    private void cleanup() {
        if (registered && clientId != null) {
            server.unregisterClient(this);
            TcpEventMessage disconnected = new TcpEventMessage();
            disconnected.setType("CLIENT_DISCONNECTED");
            disconnected.setClientId(clientId);
            disconnected.setOrganizationId(organizationId);
            disconnected.setRole(role);
            disconnected.setMessage(role + " TCP client '" + clientId + "' disconnected");
            server.routeEvent(disconnected, clientId);
        }
        try {
            if (!socket.isClosed()) {
                socket.close();
            }
        } catch (IOException ignored) {
        }
    }

    public String getClientId() {
        return clientId;
    }

    public String getOrganizationId() {
        return organizationId;
    }

    public String getRole() {
        return role;
    }

    public TcpClientInfo toInfo() {
        String addr = socket.getRemoteSocketAddress() != null
                ? socket.getRemoteSocketAddress().toString()
                : "unknown";
        return new TcpClientInfo(clientId, organizationId, role, addr, connectedAt);
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
