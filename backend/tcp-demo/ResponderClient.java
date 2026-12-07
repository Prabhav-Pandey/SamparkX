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
 * SamparkX Field Responder TCP Client Demonstration.
 *
 * <p>Demonstrates a field unit connecting over TCP to receive live incident dispatches
 * and send acknowledgement / status update frames back to the Control Room.
 *
 * <p>Run with Java 25:
 *   java ResponderClient.java <organizationId> [host] [port] [authToken]
 */
public class ResponderClient {

    public static void main(String[] args) {
        String organizationId = args.length > 0 ? args[0] : "00000000-0000-0000-0000-000000000001";
        String host = args.length > 1 ? args[1] : "127.0.0.1";
        int port = args.length > 2 ? Integer.parseInt(args[2]) : 9090;
        String authToken = args.length > 3 ? args[3] : "samparkx-dev-tcp-secret";
        String clientId = "responder-" + (System.currentTimeMillis() % 10000);

        System.out.println("====================================================");
        System.out.println(" SamparkX Field Responder TCP Client");
        System.out.println(" Connecting to " + host + ":" + port + " as " + clientId);
        System.out.println(" Organization: " + organizationId);
        System.out.println("====================================================");

        try (Socket socket = new Socket(host, port)) {
            socket.setKeepAlive(true);

            DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
            DataOutputStream out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));

            // 1. Register as RESPONDER
            String registerJson = String.format(
                    "{\"type\":\"CLIENT_REGISTER\",\"clientId\":\"%s\",\"role\":\"RESPONDER\",\"organizationId\":\"%s\",\"authToken\":\"%s\",\"timestamp\":\"%s\"}",
                    escape(clientId), escape(organizationId), escape(authToken), Instant.now().toString()
            );
            writeFrame(out, registerJson);

            // 2. Listen for incoming incident broadcasts
            Thread listenerThread = new Thread(() -> {
                try {
                    while (!socket.isClosed()) {
                        String frame = readFrame(in);
                        if (frame == null) {
                            System.out.println("\n[TCP] Server closed connection.");
                            break;
                        }
                        System.out.println("\n[DISPATCH / EVENT] " + frame);
                        System.out.print("responder> ");
                    }
                } catch (IOException e) {
                    if (!socket.isClosed()) {
                        System.out.println("\n[TCP] Connection lost: " + e.getMessage());
                    }
                }
            }, "responder-listener");
            listenerThread.setDaemon(true);
            listenerThread.start();

            // 3. Interactive responder actions
            printHelp();
            Scanner scanner = new Scanner(System.in, StandardCharsets.UTF_8);
            while (!socket.isClosed()) {
                System.out.print("responder> ");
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
            case "accept" -> {
                String code = parts.length > 1 ? parts[1].trim() : "RX-DEMO-01";
                yield String.format(
                        "{\"type\":\"ASSIGNMENT_ACCEPTED\",\"clientId\":\"%s\",\"organizationId\":\"%s\",\"incidentCode\":\"%s\",\"status\":\"ACCEPTED\",\"message\":\"Responder accepted assignment\",\"timestamp\":\"%s\"}",
                        escape(clientId), escape(orgId), escape(code), now
                );
            }
            case "status" -> {
                String code = parts.length > 1 ? parts[1].trim() : "RX-DEMO-01";
                String status = parts.length > 2 ? parts[2].trim().toUpperCase() : "EN_ROUTE";
                String note = parts.length > 3 ? parts[3].trim() : "Responder status updated";
                String eventType = "RESOLVED".equals(status) ? "INCIDENT_RESOLVED" : "STATUS_UPDATED";
                yield String.format(
                        "{\"type\":\"%s\",\"clientId\":\"%s\",\"organizationId\":\"%s\",\"incidentCode\":\"%s\",\"status\":\"%s\",\"message\":\"%s\",\"timestamp\":\"%s\"}",
                        eventType, escape(clientId), escape(orgId), escape(code), escape(status), escape(note), now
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
        System.out.println("  accept|RX-1001");
        System.out.println("  status|RX-1001|EN_ROUTE|Proceeding to Gate 2");
        System.out.println("  status|RX-1001|ON_SITE|Arrived on scene");
        System.out.println("  status|RX-1001|RESOLVED|Situation stabilized");
        System.out.println("  ping");
        System.out.println("  quit\n");
    }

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
