import { SERVER_URL } from '../config/runtimeConfig';

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

const configureNativeSync = async ({
    clipsync,
    serverUrl = SERVER_URL,
    deviceId,
    fetchImpl = fetch,
    log = console.log,
} = {}) => {
    if (typeof clipsync?.configureSync !== 'function') {
        return { configured: false, reason: 'native_config_unavailable' };
    }

    if (!hasText(serverUrl) || !hasText(deviceId)) {
        return { configured: false, reason: 'missing_config_input' };
    }

    let body;
    try {
        const response = await fetchImpl(`${serverUrl}/api/sync/token`, {
            method: 'GET',
            credentials: 'include',
        });

        if (!response.ok) {
            return { configured: false, reason: 'token_request_failed' };
        }

        body = await response.json();
        if (!hasText(body?.token)) {
            return { configured: false, reason: 'missing_sync_token' };
        }
    } catch (error) {
        log('Native sync configuration failed:', error);
        return { configured: false, reason: 'sync_config_failed', error };
    }

    try {
        clipsync.configureSync(serverUrl, deviceId, body.token);
    } catch (error) {
        log('Native sync bridge call failed:', error);
        return { configured: false, reason: 'native_config_failed', error };
    }

    return { configured: true, token: body.token };
};

export {
    configureNativeSync,
};
