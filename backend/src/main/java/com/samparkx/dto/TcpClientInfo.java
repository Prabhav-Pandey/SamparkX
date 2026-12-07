package com.samparkx.dto;

public record TcpClientInfo(
        String clientId,
        String organizationId,
        String role,
        String remoteAddress,
        String connectedAt
) {
}
