package com.samparkx.service;

import com.samparkx.dto.TcpEventMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class SseBroadcastService {

    private static final Logger log = LoggerFactory.getLogger(SseBroadcastService.class);

    public record SseSubscriber(String userId, String role, SseEmitter emitter) {}

    private final Map<String, CopyOnWriteArrayList<SseSubscriber>> orgSubscribers = new ConcurrentHashMap<>();

    public SseEmitter subscribe(String organizationId, String userId, String role) {
        SseEmitter emitter = new SseEmitter(0L);
        SseSubscriber subscriber = new SseSubscriber(userId, role, emitter);

        orgSubscribers
                .computeIfAbsent(organizationId, k -> new CopyOnWriteArrayList<>())
                .add(subscriber);

        Runnable cleanup = () -> removeSubscriber(organizationId, subscriber);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            TcpEventMessage connected = new TcpEventMessage();
            connected.setType("SSE_CONNECTED");
            connected.setOrganizationId(organizationId);
            connected.setMessage("Connected to SamparkX live command stream");
            connected.setTimestamp(Instant.now().toString());
            emitter.send(SseEmitter.event()
                    .name("SSE_CONNECTED")
                    .data(connected));
        } catch (IOException e) {
            removeSubscriber(organizationId, subscriber);
        }

        return emitter;
    }

    public void broadcastToOrganization(String organizationId, TcpEventMessage event) {
        if (organizationId == null || organizationId.isBlank()) {
            return;
        }
        List<SseSubscriber> subscribers = orgSubscribers.get(organizationId);
        if (subscribers == null || subscribers.isEmpty()) {
            return;
        }

        for (SseSubscriber subscriber : subscribers) {
            if (!isAuthorizedForSubscriber(subscriber, event)) {
                continue;
            }
            try {
                String eventName = event.getType() != null ? event.getType() : "EVENT";
                subscriber.emitter().send(SseEmitter.event()
                        .name(eventName)
                        .data(event));
            } catch (Exception e) {
                log.debug("Removing dead SSE subscriber for user {}: {}", subscriber.userId(), e.getMessage());
                removeSubscriber(organizationId, subscriber);
            }
        }
    }

    /**
     * Enforces organization + role-level isolation on live SSE events:
     * - ADMIN receives all events in their organization.
     * - RESPONDER receives connection/system events and incident events where they are the assigned responder.
     */
    private boolean isAuthorizedForSubscriber(SseSubscriber subscriber, TcpEventMessage event) {
        if ("ADMIN".equalsIgnoreCase(subscriber.role())) {
            return true;
        }
        String type = event.getType();
        if ("CLIENT_CONNECTED".equals(type) || "CLIENT_DISCONNECTED".equals(type) || "EVENT_UPDATED".equals(type)) {
            return true;
        }
        if (event.getResponderId() != null && event.getResponderId().equals(subscriber.userId())) {
            return true;
        }
        return event.getActorId() != null && event.getActorId().equals(subscriber.userId());
    }

    @Scheduled(fixedRate = 25000)
    public void sendHeartbeats() {
        orgSubscribers.forEach((orgId, list) -> {
            for (SseSubscriber sub : list) {
                try {
                    sub.emitter().send(SseEmitter.event().comment("heartbeat"));
                } catch (Exception e) {
                    removeSubscriber(orgId, sub);
                }
            }
        });
    }

    public int getTotalSubscriberCount() {
        return orgSubscribers.values().stream().mapToInt(List::size).sum();
    }

    private void removeSubscriber(String organizationId, SseSubscriber subscriber) {
        CopyOnWriteArrayList<SseSubscriber> list = orgSubscribers.get(organizationId);
        if (list != null) {
            list.remove(subscriber);
            if (list.isEmpty()) {
                orgSubscribers.remove(organizationId, list);
            }
        }
    }
}
