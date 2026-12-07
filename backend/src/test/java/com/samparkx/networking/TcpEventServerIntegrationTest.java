package com.samparkx.networking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.samparkx.dto.TcpEventMessage;
import com.samparkx.security.SupabaseAuthService;
import com.samparkx.service.SseBroadcastService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.Socket;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TcpEventServerIntegrationTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private TcpEventServer server;
    private int port;

    @BeforeEach
    void setUp() {
        SupabaseAuthService authService = new SupabaseAuthService(mapper);
        SseBroadcastService sseService = new SseBroadcastService();
        server = new TcpEventServer(mapper, authService, sseService);
        port = 19090 + (int) (System.currentTimeMillis() % 1000);
        ReflectionTestUtils.setField(server, "tcpPort", port);
        ReflectionTestUtils.setField(server, "maxClients", 50);
        ReflectionTestUtils.setField(server, "sharedSecret", "test-secret");
        server.start();
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop();
        }
    }

    @Test
    void routesEventsWithinOrganizationAndIsolatesOtherOrgs() throws Exception {
        try (Socket adminSocket = new Socket("127.0.0.1", port);
             Socket responderSocket = new Socket("127.0.0.1", port);
             Socket otherOrgSocket = new Socket("127.0.0.1", port)) {

            adminSocket.setSoTimeout(3000);
            responderSocket.setSoTimeout(3000);
            otherOrgSocket.setSoTimeout(500);

            DataOutputStream adminOut = new DataOutputStream(new BufferedOutputStream(adminSocket.getOutputStream()));
            DataInputStream adminIn = new DataInputStream(new BufferedInputStream(adminSocket.getInputStream()));

            DataOutputStream respOut = new DataOutputStream(new BufferedOutputStream(responderSocket.getOutputStream()));
            DataInputStream respIn = new DataInputStream(new BufferedInputStream(responderSocket.getInputStream()));

            DataOutputStream otherOut = new DataOutputStream(new BufferedOutputStream(otherOrgSocket.getOutputStream()));
            DataInputStream otherIn = new DataInputStream(new BufferedInputStream(otherOrgSocket.getInputStream()));

            // Register clients
            sendRegister(adminOut, "ctrl-1", "ADMIN", "org-A");
            assertEquals("CLIENT_CONNECTED", TcpProtocol.readMessage(adminIn, mapper).getType());

            sendRegister(respOut, "resp-1", "RESPONDER", "org-A");
            assertEquals("CLIENT_CONNECTED", TcpProtocol.readMessage(respIn, mapper).getType());
            // Admin also receives notification of resp-1 connecting in org-A
            TcpEventMessage peerConn = TcpProtocol.readMessage(adminIn, mapper);
            assertEquals("CLIENT_CONNECTED", peerConn.getType());

            sendRegister(otherOut, "ctrl-2", "ADMIN", "org-B");
            assertEquals("CLIENT_CONNECTED", TcpProtocol.readMessage(otherIn, mapper).getType());

            // Admin in org-A sends INCIDENT_CREATED
            TcpEventMessage incident = new TcpEventMessage();
            incident.setType("INCIDENT_CREATED");
            incident.setOrganizationId("org-A");
            incident.setIncidentCode("RX-777");
            incident.setSeverity("CRITICAL");
            TcpProtocol.writeMessage(adminOut, mapper, incident);

            // Admin & Responder in org-A receive it
            TcpEventMessage respReceived = TcpProtocol.readMessage(respIn, mapper);
            assertNotNull(respReceived);
            assertEquals("INCIDENT_CREATED", respReceived.getType());
            assertEquals("RX-777", respReceived.getIncidentCode());

            // Client in org-B must NOT receive org-A's event (soTimeout triggers)
            assertThrows(java.net.SocketTimeoutException.class, () -> TcpProtocol.readMessage(otherIn, mapper));
        }
    }

    private void sendRegister(DataOutputStream out, String clientId, String role, String orgId) throws Exception {
        TcpEventMessage reg = new TcpEventMessage();
        reg.setType("CLIENT_REGISTER");
        reg.setClientId(clientId);
        reg.setRole(role);
        reg.setOrganizationId(orgId);
        reg.setAuthToken("test-secret");
        TcpProtocol.writeMessage(out, mapper, reg);
    }
}
