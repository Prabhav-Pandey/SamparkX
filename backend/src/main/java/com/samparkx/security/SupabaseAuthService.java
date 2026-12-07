package com.samparkx.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class SupabaseAuthService {

    private static final Logger log = LoggerFactory.getLogger(SupabaseAuthService.class);
    private static final Duration CACHE_TTL = Duration.ofSeconds(60);

    public record AuthenticatedUser(String userId, String email, String roleInOrg) {}

    private record CachedAuth(AuthenticatedUser user, Instant expiresAt) {}

    @Value("${samparkx.supabase.url:}")
    private String supabaseUrl;

    @Value("${samparkx.supabase.anon-key:}")
    private String supabaseAnonKey;

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final Map<String, CachedAuth> membershipCache = new ConcurrentHashMap<>();

    public SupabaseAuthService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    @PostConstruct
    void loadEnvFallbackIfNeeded() {
        if (isBlank(supabaseUrl) || isBlank(supabaseAnonKey)) {
            for (Path candidate : List.of(Path.of(".env.local"), Path.of("../.env.local"))) {
                if (Files.isRegularFile(candidate)) {
                    try {
                        for (String line : Files.readAllLines(candidate)) {
                            String trimmed = line.trim();
                            if (trimmed.isEmpty() || trimmed.startsWith("#") || !trimmed.contains("=")) {
                                continue;
                            }
                            int idx = trimmed.indexOf('=');
                            String key = trimmed.substring(0, idx).trim();
                            String val = trimmed.substring(idx + 1).trim();
                            if ((val.startsWith("\"") && val.endsWith("\"")) || (val.startsWith("'") && val.endsWith("'"))) {
                                val = val.substring(1, val.length() - 1);
                            }
                            if ("VITE_SUPABASE_URL".equals(key) && isBlank(supabaseUrl)) {
                                supabaseUrl = val;
                            } else if ("VITE_SUPABASE_ANON_KEY".equals(key) && isBlank(supabaseAnonKey)) {
                                supabaseAnonKey = val;
                            }
                        }
                    } catch (IOException e) {
                        log.warn("Could not read env file {}: {}", candidate, e.getMessage());
                    }
                }
            }
        }
        if (isBlank(supabaseUrl) || isBlank(supabaseAnonKey)) {
            log.warn("Supabase URL or anon key is not configured. Authenticated endpoints will reject requests.");
        } else {
            log.info("SupabaseAuthService initialized for {}", supabaseUrl);
        }
    }

    public Optional<AuthenticatedUser> verifyOrgMember(String bearerToken, String organizationId) {
        if (isBlank(bearerToken) || isBlank(organizationId) || isBlank(supabaseUrl) || isBlank(supabaseAnonKey)) {
            return Optional.empty();
        }
        String token = bearerToken.startsWith("Bearer ") ? bearerToken.substring(7).trim() : bearerToken.trim();
        if (token.isEmpty()) {
            return Optional.empty();
        }

        String cacheKey = token.hashCode() + ":" + organizationId;
        CachedAuth cached = membershipCache.get(cacheKey);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) {
            return Optional.of(cached.user());
        }

        try {
            HttpRequest userReq = HttpRequest.newBuilder()
                    .uri(URI.create(supabaseUrl + "/auth/v1/user"))
                    .header("apikey", supabaseAnonKey)
                    .header("Authorization", "Bearer " + token)
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> userResp = httpClient.send(userReq, HttpResponse.BodyHandlers.ofString());
            if (userResp.statusCode() != 200) {
                return Optional.empty();
            }

            JsonNode userJson = objectMapper.readTree(userResp.body());
            String userId = userJson.path("id").asText(null);
            String email = userJson.path("email").asText("");
            if (isBlank(userId)) {
                return Optional.empty();
            }

            String encodedOrg = URLEncoder.encode(organizationId, StandardCharsets.UTF_8);
            String encodedUser = URLEncoder.encode(userId, StandardCharsets.UTF_8);
            String memberUrl = supabaseUrl + "/rest/v1/organization_members?organization_id=eq."
                    + encodedOrg + "&user_id=eq." + encodedUser + "&status=eq.ACTIVE&select=role";

            HttpRequest memberReq = HttpRequest.newBuilder()
                    .uri(URI.create(memberUrl))
                    .header("apikey", supabaseAnonKey)
                    .header("Authorization", "Bearer " + token)
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> memberResp = httpClient.send(memberReq, HttpResponse.BodyHandlers.ofString());
            if (memberResp.statusCode() != 200) {
                return Optional.empty();
            }

            JsonNode rows = objectMapper.readTree(memberResp.body());
            if (!rows.isArray() || rows.isEmpty()) {
                return Optional.empty();
            }

            String role = rows.get(0).path("role").asText("RESPONDER");
            AuthenticatedUser authUser = new AuthenticatedUser(userId, email, role);
            membershipCache.put(cacheKey, new CachedAuth(authUser, Instant.now().plus(CACHE_TTL)));
            return Optional.of(authUser);
        } catch (Exception e) {
            log.debug("Supabase token verification failed: {}", e.getMessage());
            return Optional.empty();
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
