import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Scanner;

/**
 * SamparkX Control Room TCP Client Demonstration.
 *
 * <p>Demonstrates real Java TCP socket programming:
 * - Connects to TcpEventServer using java.net.Socket (default localhost:9090).
 * - Wraps InputStream/OutputStream in DataInputStream/DataOutputStream.
 * - Registers as an ADMIN control room client for a specific organizationId.
 * - Spawns a dedicated listener Thread to receive framed NDJSON broadcasts asynchronously.
 * - Allows the operator to send INCIDENT_CREATED, INCIDENT_ASSIGNED, or PING frames from stdin.
 *
 * <p>Run with Java 25:
 *   java ControlRoomClient.java <organizationId> [host] [port] [authToken]
 */
public class ControlRoomClient {

    public static void main(String[] args) {
        String organizationId = args.length > 0 ? args[0] : "00000000-0000-0000-0000-000000000001";
        String host = args.length > 1 ? args[1] : "127.0.0.1";
        int port = args.length > 2 ? Integer.parseInt(args[2]) : 9090;
        String authToken = args.length > 3 ? args[3] : "samparkx-dev-tcp-secret";
        String clientId = "control-room-" + (System.currentTimeMillis() % 10000);

        System.out.println("====================================================");
        System.out.println(" SamparkX Control Room TCP Client");
        System.out.println(" Connecting to " + host + ":" + port + " as " + clientId);
        System.out.println(" Organization: " + organizationId);
        System.out.println("====================================================");

        try (Socket socket = new Socket(host, port)) {
            socket.setKeepAlive(true);

            DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
            DataOutputStream out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));

            // 1. Send CLIENT_REGISTER handshake frame (newline-delimited JSON)
            String registerJson = String.format(
                    "{\"type\":\"CLIENT_REGISTER\",\"clientId\":\"%s\",\"role\":\"ADMIN\",\"organizationId\":\"%s\",\"authToken\":\"%s\",\"timestamp\":\"%s\"}",
                    escape(clientId), escape(organizationId), escape(authToken), Instant.now().toString()
            );
            writeFrame(out, registerJson);

            // 2. Start background Thread to read incoming server broadcasts
            Thread listenerThread = new Thread(() -> {
                try {
                    while (!socket.isClosed()) {
                        String frame = readFrame(in);
                        if (frame == null) {
                            System.out.println("\n[TCP] Server closed connection.");
                            break;
                        }
                        System.out.println("\n[BROADCAST RECEIVED] " + frame);
                        System.out.print("control-room> ");
                    }
                } catch (IOException e) {
                    if (!socket.isClosed()) {
                        System.out.println("\n[TCP] Connection lost: " + e.getMessage());
                    }
                }
            }, "control-room-listener");
            listenerThread.setDaemon(true);
            listenerThread.start();

            // 3. Interactive command loop on main thread
            printHelp();
            Scanner scanner = new Scanner(System.in, StandardCharsets.UTF_8);
            while (!socket.isClosed()) {
                System.out.print("control-room> ");
                if (!scanner.hasNextLine()) {
                    break;
                }
                String line = scanner.nextLine().trim();
                if (line.isEmpty()) {
                    continue;
                }
                if ("quit".equalsIgnoreCase(line) || "exit".equalsIgnoreCase(line)) {
                    break;
                }
                if ("help".equalsIgnoreCase(line)) {
                    printHelp();
                    continue;
                }

                String jsonPayload = buildCommandPayload(line, clientId, organizationId);
                if (jsonPayload != null) {
                    writeFrame(out, jsonPayload);
                    System.out.println("[SENT] " + jsonPayload);
                }
            }
        } catch (IOException e) {
            System.err.println("[ERROR] Could not connect to SamparkX TCP server: " + e.getMessage());
        }
    }

    private static String buildCommandPayload(String line, String clientId, String orgId) {
        String[] parts = line.split("\\|", -1);
        String cmd = parts[0].trim().toLowerCase();
        String now = Instant.now().toString();

        return switch (cmd) {
            case "create" -> {
                String code = parts.length > 1 ? parts[1].trim() : "RX-DEMO-01";
                String severity = parts.length > 2 ? parts[2].trim().toUpperCase() : "HIGH";
                String title = parts.length > 3 ? parts[3].trim() : "Emergency Incident Reported";
                yield String.format(
                        "{\"type\":\"INCIDENT_CREATED\",\"clientId\":\"%s\",\"organizationId\":\"%s\",\"incidentCode\":\"%s\",\"severity\":\"%s\",\"status\":\"REPORTED\",\"title\":\"%s\",\"timestamp\":\"%s\"}",
                        escape(clientId), escape(orgId), escape(code), escape(severity), escape(title), now
                );
            }
            case "assign" -> {
                String code = parts.length > 1 ? parts[1].trim() : "RX-DEMO-01";
                String responder = parts.length > 2 ? parts[2].trim() : "responder-01";
                yield String.format(
                        "{\"type\":\"INCIDENT_ASSIGNED\",\"clientId\":\"%s\",\"organizationId\":\"%s\",\"incidentCode\":\"%s\",\"status\":\"ASSIGNED\",\"responderName\":\"%s\",\"timestamp\":\"%s\"}",
                        escape(clientId), escape(orgId), escape(code), escape(responder), now
                );
            }
            case "ping" -> String.format(
                    "{\"type\":\"PING\",\"clientId\":\"%s\",\"organizationId\":\"%s\",\"timestamp\":\"%s\"}",
                    escape(clientId), escape(orgId), now
            );
            default -> {
                System.out.println("Unknown command. Type 'help' for examples.");
                yield null;
            }
        };
    }

    private static void printHelp() {
        System.out.println("\nCommands:");
        System.out.println("  create|RX-1001|HIGH|Medical emergency at Gate 2");
        System.out.println("  assign|RX-1001|Responder Priya");
        System.out.println("  ping");
        System.out.println("  quit\n");
    }

    /**
     * Reads one newline-delimited JSON frame from DataInputStream.
     * Ensures partial TCP reads are reassembled until '\n'.
     */
    private static String readFrame(DataInputStream in) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(256);
        while (true) {
            int b;
            try {
                b = in.readUnsignedByte();
            } catch (EOFException eof) {
                return buffer.size() == 0 ? null : buffer.toString(StandardCharsets.UTF_8);
            }
            if (b == '\n') {
                String s = buffer.toString(StandardCharsets.UTF_8).trim();
                if (s.isEmpty()) {
                    buffer.reset();
                    continue;
                }
                return s;
            }
            if (b != '\r') {
                buffer.write(b);
            }
        }
    }

    private static void writeFrame(DataOutputStream out, String json) throws IOException {
        out.write(json.getBytes(StandardCharsets.UTF_8));
        out.writeByte('\n');
        out.flush();
    }

    private static String escape(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
