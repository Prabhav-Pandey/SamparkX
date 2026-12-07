package com.samparkx.networking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.samparkx.dto.TcpEventMessage;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Framed TCP Message Protocol for SamparkX.
 *
 * <p>TCP is a byte-stream protocol, NOT a message-oriented protocol: a single read()
 * on a Socket InputStream may return half a JSON object or two concatenated JSON objects.
 * To solve this, SamparkX uses Newline-Delimited JSON (NDJSON) framing:
 * every JSON payload is encoded as UTF-8 bytes and terminated by a single '\n' (0x0A) byte.
 */
public final class TcpProtocol {

    private static final int MAX_FRAME_BYTES = 64 * 1024; // 64 KB guard against malformed frames

    private TcpProtocol() {
    }

    /**
     * Reads exactly one newline-delimited JSON frame from a DataInputStream.
     * Blocks until '\n' is received or the stream reaches EOF.
     *
     * @return decoded TcpEventMessage, or null if the peer closed the connection cleanly.
     */
    public static TcpEventMessage readMessage(DataInputStream in, ObjectMapper mapper) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(256);
        while (true) {
            int b;
            try {
                b = in.readUnsignedByte();
            } catch (EOFException eof) {
                if (buffer.size() == 0) {
                    return null; // Clean peer disconnect
                }
                throw eof; // Mid-frame disconnect
            }

            if (b == '\n') {
                String json = buffer.toString(StandardCharsets.UTF_8).trim();
                if (json.isEmpty()) {
                    buffer.reset();
                    continue; // Ignore empty keepalive lines
                }
                return mapper.readValue(json, TcpEventMessage.class);
            }

            if (b != '\r') {
                if (buffer.size() >= MAX_FRAME_BYTES) {
                    throw new IOException("Frame exceeded maximum allowed size of " + MAX_FRAME_BYTES + " bytes");
                }
                buffer.write(b);
            }
        }
    }

    /**
     * Serializes a TcpEventMessage as UTF-8 JSON followed by '\n' and flushes the DataOutputStream.
     */
    public static void writeMessage(DataOutputStream out, ObjectMapper mapper, TcpEventMessage message) throws IOException {
        byte[] jsonBytes = mapper.writeValueAsBytes(message);
        out.write(jsonBytes);
        out.writeByte('\n');
        out.flush();
    }
}
