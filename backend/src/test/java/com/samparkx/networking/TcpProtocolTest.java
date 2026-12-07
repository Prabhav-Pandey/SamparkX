package com.samparkx.networking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.samparkx.dto.TcpEventMessage;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class TcpProtocolTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void roundTripsFramedNdjsonMessages() throws Exception {
        ByteArrayOutputStream outBytes = new ByteArrayOutputStream();
        DataOutputStream out = new DataOutputStream(outBytes);

        TcpEventMessage first = new TcpEventMessage();
        first.setType("INCIDENT_CREATED");
        first.setOrganizationId("org-123");
        first.setIncidentCode("RX-1001");
        first.setSeverity("HIGH");

        TcpEventMessage second = new TcpEventMessage();
        second.setType("STATUS_UPDATED");
        second.setOrganizationId("org-123");
        second.setIncidentCode("RX-1001");
        second.setStatus("EN_ROUTE");

        TcpProtocol.writeMessage(out, mapper, first);
        TcpProtocol.writeMessage(out, mapper, second);

        DataInputStream in = new DataInputStream(new ByteArrayInputStream(outBytes.toByteArray()));
        TcpEventMessage decodedFirst = TcpProtocol.readMessage(in, mapper);
        TcpEventMessage decodedSecond = TcpProtocol.readMessage(in, mapper);
        TcpEventMessage eof = TcpProtocol.readMessage(in, mapper);

        assertNotNull(decodedFirst);
        assertEquals("INCIDENT_CREATED", decodedFirst.getType());
        assertEquals("RX-1001", decodedFirst.getIncidentCode());

        assertNotNull(decodedSecond);
        assertEquals("STATUS_UPDATED", decodedSecond.getType());
        assertEquals("EN_ROUTE", decodedSecond.getStatus());

        assertNull(eof);
    }
}
