const PRODUCTION_API_URL = "https://be-glowing-studio.onrender.com";

const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);
const IS_LOCAL_ENV = LOCAL_HOSTNAMES.has(window.location.hostname);

const API_BASE_URL = IS_LOCAL_ENV
    ? "http://127.0.0.1:8000"
    : PRODUCTION_API_URL.replace(/\/+$/, "");

const AUTH_TOKEN_STORAGE_KEY = "be_glowing_token";
const PER_ATTEMPT_TIMEOUT_MS = IS_LOCAL_ENV ? 8000 : 25000;
const TOTAL_RETRY_WINDOW_MS = 45000;
const COLD_START_THRESHOLD_MS = 2500;
const RETRYABLE_GATEWAY_STATUSES = new Set([502, 503, 504]);
const MAX_GET_ATTEMPTS = 4;
const GET_RETRY_DELAYS_MS = [2000, 3500, 5000];

const coldStartState = {
    pendingCount: 0,
    firstResponseReceived: false,
    bannerVisible: false,
    slowTimerId: null,
    onSlow: null,
    onReady: null,
};

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function renderDefaultWakeupBanner(visible) {
    const bannerId = "apiColdStartNotice";
    let banner = document.getElementById(bannerId);
    if (!visible) {
        if (banner) {
            banner.classList.add("hidden");
        }
        return;
    }
    if (!banner) {
        banner = document.createElement("div");
        banner.id = bannerId;
        banner.className =
            "fixed top-3 left-1/2 -translate-x-1/2 z-[65] px-4 py-2 rounded-full bg-[#1C1917]/95 text-[#FAF8F5] border border-[#C5A059]/40 shadow-lg text-xs font-medium tracking-wide flex items-center gap-2 pointer-events-none";
        banner.innerHTML =
            '<span class="w-2 h-2 rounded-full bg-[#C5A059] animate-pulse"></span><span>Acordando o servidor, aguarde alguns segundos...</span>';
        document.body.appendChild(banner);
    }
    banner.classList.remove("hidden");
}

function trackRequestStart() {
    coldStartState.pendingCount += 1;
    if (!coldStartState.firstResponseReceived && !coldStartState.slowTimerId) {
        coldStartState.slowTimerId = setTimeout(() => {
            coldStartState.slowTimerId = null;
            if (coldStartState.pendingCount > 0 && !coldStartState.firstResponseReceived) {
                coldStartState.bannerVisible = true;
                if (typeof coldStartState.onSlow === "function") {
                    coldStartState.onSlow();
                } else {
                    renderDefaultWakeupBanner(true);
                }
            }
        }, COLD_START_THRESHOLD_MS);
    }
}

function trackRequestEnd(receivedServerResponse) {
    coldStartState.pendingCount = Math.max(0, coldStartState.pendingCount - 1);
    if (receivedServerResponse) {
        coldStartState.firstResponseReceived = true;
    }
    if (coldStartState.pendingCount === 0 || coldStartState.firstResponseReceived) {
        if (coldStartState.slowTimerId) {
            clearTimeout(coldStartState.slowTimerId);
            coldStartState.slowTimerId = null;
        }
        if (coldStartState.bannerVisible) {
            coldStartState.bannerVisible = false;
            if (typeof coldStartState.onReady === "function") {
                coldStartState.onReady();
            } else {
                renderDefaultWakeupBanner(false);
            }
        }
    }
}

class ApiError extends Error {
    constructor(message, status, payload = null) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.payload = payload;
    }
}

function getAuthToken() {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

function setAuthToken(token) {
    if (token) {
        localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
        localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
}

function clearAuthToken() {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

function extractErrorMessage(payload, status) {
    if (payload && typeof payload === "object") {
        if (typeof payload.detail === "string") {
            return payload.detail;
        }
        if (Array.isArray(payload.detail) && payload.detail.length > 0) {
            const firstIssue = payload.detail[0];
            if (typeof firstIssue === "string") {
                return firstIssue;
            }
            if (firstIssue && typeof firstIssue.msg === "string") {
                const fieldPath = Array.isArray(firstIssue.loc)
                    ? firstIssue.loc.slice(1).join(".")
                    : "";
                return fieldPath ? `${fieldPath}: ${firstIssue.msg}` : firstIssue.msg;
            }
        }
    }
    if (status === 401) {
        return "Sessão expirada ou credenciais inválidas.";
    }
    if (status === 404) {
        return "Recurso não encontrado.";
    }
    if (status === 409) {
        return "Conflito com um registro já existente.";
    }
    if (status === 429) {
        return "Muitas tentativas. Aguarde 1 minuto e tente novamente.";
    }
    if (status === 502 || status === 503 || status === 504) {
        return "O servidor está inicializando. Aguarde alguns segundos e tente novamente.";
    }
    return "Não foi possível concluir sua solicitação. Tente novamente.";
}

function resolveMediaUrl(url) {
    if (!url) {
        return "";
    }
    const trimmed = String(url).trim();
    if (
        trimmed.startsWith("data:image/") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://")
    ) {
        return trimmed;
    }
    if (trimmed.startsWith("/uploads/")) {
        return `${API_BASE_URL}${trimmed}`;
    }
    return trimmed;
}

function buildQueryString(params = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            searchParams.set(key, String(value));
        }
    });
    const serialized = searchParams.toString();
    return serialized ? `?${serialized}` : "";
}

async function fetchWithTimeout(url, fetchOptions, timeoutMs) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            ...fetchOptions,
            signal: controller.signal,
        });
    } finally {
        clearTimeout(timeoutId);
    }
}

async function apiRequest(path, options = {}) {
    const {
        method = "GET",
        body = undefined,
        auth = false,
        headers = {},
    } = options;

    const normalizedMethod = method.toUpperCase();
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const requestHeaders = { ...headers };
    if (body !== undefined && !isFormData) {
        requestHeaders["Content-Type"] = "application/json";
    }
    if (auth) {
        const token = getAuthToken();
        if (token) {
            requestHeaders["Authorization"] = `Bearer ${token}`;
        }
    }

    const fetchOptions = {
        method: normalizedMethod,
        headers: requestHeaders,
        body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    };
    if (normalizedMethod === "GET") {
        fetchOptions.cache = "no-store";
    }

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const targetUrl = `${API_BASE_URL}${normalizedPath}`;

    const startedAt = Date.now();
    const maxAttempts = normalizedMethod === "GET" ? MAX_GET_ATTEMPTS : 1;
    let response = null;
    let gotServerResponse = false;

    trackRequestStart();
    try {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            const elapsedMs = Date.now() - startedAt;
            const remainingWindowMs = TOTAL_RETRY_WINDOW_MS - elapsedMs;
            const attemptTimeoutMs = Math.min(PER_ATTEMPT_TIMEOUT_MS, remainingWindowMs);
            if (attemptTimeoutMs <= 0) {
                throw new ApiError(
                    "O servidor demorou para responder. Tente novamente em instantes.",
                    408
                );
            }

            try {
                response = await fetchWithTimeout(
                    targetUrl,
                    fetchOptions,
                    attemptTimeoutMs
                );
            } catch (err) {
                const isAbort = err && err.name === "AbortError";
                const canRetry =
                    normalizedMethod === "GET" &&
                    attempt < maxAttempts - 1;
                if (canRetry) {
                    const delay = GET_RETRY_DELAYS_MS[attempt] || 2000;
                    if (Date.now() - startedAt + delay < TOTAL_RETRY_WINDOW_MS) {
                        await sleep(delay);
                        continue;
                    }
                }
                if (isAbort) {
                    throw new ApiError(
                        "Tempo limite de conexão atingido. Tente novamente em instantes.",
                        408
                    );
                }
                throw new ApiError(
                    "Não foi possível conectar ao servidor. Verifique se a API está ativa.",
                    0
                );
            }

            const shouldRetryGateway =
                normalizedMethod === "GET" &&
                RETRYABLE_GATEWAY_STATUSES.has(response.status) &&
                attempt < maxAttempts - 1;
            if (shouldRetryGateway) {
                const delay = GET_RETRY_DELAYS_MS[attempt] || 2000;
                if (Date.now() - startedAt + delay < TOTAL_RETRY_WINDOW_MS) {
                    await sleep(delay);
                    continue;
                }
            }

            gotServerResponse = !RETRYABLE_GATEWAY_STATUSES.has(response.status);
            break;
        }
    } finally {
        trackRequestEnd(gotServerResponse);
    }

    if (response.status === 204) {
        return null;
    }

    let payload = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        try {
            payload = await response.json();
        } catch {
            payload = null;
        }
    }

    if (!response.ok) {
        if (response.status === 401 && auth) {
            clearAuthToken();
        }
        throw new ApiError(
            extractErrorMessage(payload, response.status),
            response.status,
            payload
        );
    }

    return payload;
}

const BeGlowingAPI = {
    baseUrl: API_BASE_URL,
    AUTH_TOKEN_STORAGE_KEY,
    ApiError,
    resolveMediaUrl,
    getAuthToken,
    setAuthToken,
    clearAuthToken,
    setColdStartHandlers(handlers = {}) {
        coldStartState.onSlow = typeof handlers.onSlow === "function" ? handlers.onSlow : null;
        coldStartState.onReady = typeof handlers.onReady === "function" ? handlers.onReady : null;
    },

    login(email, password) {
        return apiRequest("/auth/login", {
            method: "POST",
            body: { email, password },
        });
    },

    getMe() {
        return apiRequest("/auth/me", {
            method: "GET",
            auth: true,
        });
    },

    getProducts(filters = {}) {
        const query = buildQueryString({
            category: filters.category,
            search: filters.search,
            featured: filters.featured,
            cross_sell_only: filters.cross_sell_only ? "true" : undefined,
        });
        return apiRequest(`/products${query}`);
    },

    getProductBySlug(slug) {
        return apiRequest(`/products/${encodeURIComponent(slug)}`);
    },

    createProduct(payload) {
        return apiRequest("/products", {
            method: "POST",
            body: payload,
            auth: true,
        });
    },

    updateProduct(productId, payload) {
        return apiRequest(`/products/${productId}`, {
            method: "PATCH",
            body: payload,
            auth: true,
        });
    },

    deleteProduct(productId) {
        return apiRequest(`/products/${productId}`, {
            method: "DELETE",
            auth: true,
        });
    },

    getMakeupServices() {
        return apiRequest("/makeup/services");
    },

    createMakeupService(payload) {
        return apiRequest("/makeup/services", {
            method: "POST",
            body: payload,
            auth: true,
        });
    },

    updateMakeupService(serviceId, payload) {
        return apiRequest(`/makeup/services/${serviceId}`, {
            method: "PATCH",
            body: payload,
            auth: true,
        });
    },

    deleteMakeupService(serviceId) {
        return apiRequest(`/makeup/services/${serviceId}`, {
            method: "DELETE",
            auth: true,
        });
    },

    getAvailableSlots(targetDate, serviceId) {
        const query = buildQueryString({
            target_date: targetDate,
            service_id: serviceId,
        });
        return apiRequest(`/makeup/available-slots${query}`);
    },

    createMakeupAppointment(payload) {
        return apiRequest("/makeup/appointments", {
            method: "POST",
            body: payload,
        });
    },

    getMakeupAppointments(filters = {}) {
        const query = buildQueryString({
            status: filters.status,
            target_date: filters.target_date,
        });
        return apiRequest(`/makeup/appointments${query}`, {
            method: "GET",
            auth: true,
        });
    },

    updateMakeupAppointment(appointmentId, payload) {
        return apiRequest(`/makeup/appointments/${appointmentId}`, {
            method: "PATCH",
            body: payload,
            auth: true,
        });
    },

    deleteMakeupAppointment(appointmentId) {
        return apiRequest(`/makeup/appointments/${appointmentId}`, {
            method: "DELETE",
            auth: true,
        });
    },

    deleteMakeupAppointmentsBatch(payload) {
        return apiRequest("/makeup/appointments/delete-batch", {
            method: "POST",
            body: payload,
            auth: true,
        });
    },

    createCustomOrder(payload) {
        return apiRequest("/custom-orders", {
            method: "POST",
            body: payload,
        });
    },

    getCustomOrders(filters = {}) {
        const query = buildQueryString({
            status: filters.status,
        });
        return apiRequest(`/custom-orders${query}`, {
            method: "GET",
            auth: true,
        });
    },

    updateCustomOrder(orderId, payload) {
        return apiRequest(`/custom-orders/${orderId}`, {
            method: "PATCH",
            body: payload,
            auth: true,
        });
    },

    deleteCustomOrder(orderId) {
        return apiRequest(`/custom-orders/${orderId}`, {
            method: "DELETE",
            auth: true,
        });
    },

    deleteCustomOrdersBatch(payload) {
        return apiRequest("/custom-orders/delete-batch", {
            method: "POST",
            body: payload,
            auth: true,
        });
    },

    getAdminDashboard() {
        return apiRequest("/admin/dashboard", {
            method: "GET",
            auth: true,
        });
    },

    uploadMediaFile(file) {
        const formData = new FormData();
        formData.append("file", file);
        return apiRequest("/admin/upload", {
            method: "POST",
            body: formData,
            auth: true,
        });
    },

    getSiteSettings() {
        return apiRequest("/settings");
    },

    updateSiteSettings(payload) {
        return apiRequest("/admin/settings", {
            method: "PATCH",
            body: payload,
            auth: true,
        });
    },
};

window.BeGlowingAPI = BeGlowingAPI;
