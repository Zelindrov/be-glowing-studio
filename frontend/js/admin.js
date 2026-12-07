const ADMIN_CATEGORY_LABELS = {
    aneis: "Anéis",
    brincos: "Brincos",
    colares: "Colares",
    pulseiras: "Pulseiras",
    aliancas: "Alianças",
    "prata-925": "Prata 925",
    "banhado-18k": "Banhado 18k",
};

const ADMIN_OCCASION_LABELS = {
    social: "Social",
    formatura: "Formatura",
    noiva: "Noiva",
    editorial: "Editorial",
};

const APPOINTMENT_STATUS_META = {
    pending: { label: "Pendente", classes: "bg-amber-100 text-amber-900" },
    confirmed: { label: "Confirmado", classes: "bg-emerald-100 text-emerald-900" },
    completed: { label: "Concluído", classes: "bg-sky-100 text-sky-900" },
    cancelled: { label: "Cancelado", classes: "bg-stone-200 text-stone-700" },
};

const CUSTOM_ORDER_STATUS_META = {
    new: { label: "Novo", classes: "bg-amber-100 text-amber-900" },
    quoted: { label: "Orçado", classes: "bg-indigo-100 text-indigo-900" },
    in_production: { label: "Em produção", classes: "bg-purple-100 text-purple-900" },
    delivered: { label: "Entregue", classes: "bg-emerald-100 text-emerald-900" },
};

const MATERIAL_LABELS = {
    "prata-925": "Prata 925",
    "ouro-18k": "Ouro 18k",
};

const ADMIN_SVG_PLACEHOLDER =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200" viewBox="0 0 160 200"><rect width="160" height="200" fill="#EFE9E3"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#A6823E" font-family="Georgia,serif" font-size="14" letter-spacing="2">BG</text></svg>'
    );

window.handleAdminImageError = function handleAdminImageError(imgElement) {
    imgElement.onerror = null;
    imgElement.src = ADMIN_SVG_PLACEHOLDER;
};

const adminState = {
    currentAdmin: null,
    activeTab: "appointments",
    products: [],
    services: [],
    appointments: [],
    customOrders: [],
    siteSettings: null,
    selectedAppointmentIds: new Set(),
    selectedCustomOrderIds: new Set(),
    pendingDeleteAction: null,
    productsById: new Map(),
    servicesById: new Map(),
};

function formatCurrency(value) {
    return (Number(value) || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });
}

function formatDateBR(isoDate) {
    if (!isoDate) {
        return "—";
    }
    const [year, month, day] = String(isoDate).split("-");
    if (!year || !month || !day) {
        return isoDate;
    }
    return `${day}/${month}/${year}`;
}

function sanitizePhoneDigits(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) {
        return "";
    }
    return digits.startsWith("55") ? digits : `55${digits}`;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
        window.lucide.createIcons();
    }
}

function showAdminToast(message, variant = "dark") {
    const container = document.getElementById("adminToastContainer");
    const toast = document.createElement("div");
    const colors =
        variant === "error"
            ? "bg-red-700 text-white"
            : variant === "success"
                ? "bg-emerald-700 text-white"
                : "bg-[#1C1917] text-[#FAF8F5]";
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs font-medium animate-fade-in ${colors}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3400);
}

function showLoginScreen(message = "") {
    BeGlowingAPI.clearAuthToken();
    adminState.currentAdmin = null;
    document.getElementById("adminPanelView").classList.add("hidden");
    document.getElementById("adminLoginView").classList.remove("hidden");
    const errorBox = document.getElementById("adminLoginError");
    if (message) {
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
    } else {
        errorBox.classList.add("hidden");
    }
    refreshIcons();
}

function showAdminPanel(admin) {
    adminState.currentAdmin = admin;
    document.getElementById("adminUserName").textContent = admin.name;
    document.getElementById("adminUserEmail").textContent = admin.email;
    document.getElementById("adminLoginView").classList.add("hidden");
    document.getElementById("adminPanelView").classList.remove("hidden");
    refreshIcons();
}

function handleApiFailure(error) {
    if (error && error.status === 401) {
        showLoginScreen("Sua sessão expirou. Faça login novamente.");
        return true;
    }
    showAdminToast(error ? error.message : "Ocorreu um erro inesperado.", "error");
    return false;
}

function updateImagePreview(previewElementId, rawUrl) {
    const preview = document.getElementById(previewElementId);
    if (!preview) {
        return;
    }
    const resolved = BeGlowingAPI.resolveMediaUrl(rawUrl);
    if (!resolved) {
        preview.classList.add("hidden");
        preview.removeAttribute("src");
        return;
    }
    preview.onerror = () => window.handleAdminImageError(preview);
    preview.src = resolved;
    preview.classList.remove("hidden");
}

function bindMediaUploader(config) {
    const fileInput = document.getElementById(config.fileInputId);
    const triggerBtn = document.getElementById(config.triggerBtnId);
    const urlInput = document.getElementById(config.urlInputId);
    const statusEl = document.getElementById(config.statusId);

    triggerBtn.addEventListener("click", () => {
        fileInput.click();
    });

    urlInput.addEventListener("input", () => {
        updateImagePreview(config.previewId, urlInput.value);
    });

    fileInput.addEventListener("change", async () => {
        const selectedFile = fileInput.files && fileInput.files[0];
        if (!selectedFile) {
            return;
        }
        statusEl.textContent = "Enviando e otimizando arquivo...";
        statusEl.classList.remove("hidden");
        triggerBtn.disabled = true;
        triggerBtn.classList.add("opacity-60");

        try {
            const response = await BeGlowingAPI.uploadMediaFile(selectedFile);
            urlInput.value = response.url;
            updateImagePreview(config.previewId, response.url);
            statusEl.textContent = "Arquivo enviado com sucesso!";
            showAdminToast("Mídia enviada com sucesso!", "success");
        } catch (error) {
            statusEl.classList.add("hidden");
            handleApiFailure(error);
        } finally {
            fileInput.value = "";
            triggerBtn.disabled = false;
            triggerBtn.classList.remove("opacity-60");
        }
    });
}

function switchAdminTab(tabName) {
    adminState.activeTab = tabName;
    const panelMap = {
        appointments: "tabAppointments",
        products: "tabProducts",
        services: "tabServices",
        "custom-orders": "tabCustomOrders",
        cover: "tabCover",
    };

    Object.entries(panelMap).forEach(([key, elementId]) => {
        document.getElementById(elementId).classList.toggle("hidden", key !== tabName);
    });

    document.querySelectorAll("#adminTabsNav [data-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
}

function renderDashboard(summary) {
    document.getElementById("kpiPendingAppointments").textContent = String(
        summary.pending_appointments_count
    );
    document.getElementById("kpiNewCustomOrders").textContent = String(
        summary.new_custom_orders_count
    );
    document.getElementById("kpiActiveProducts").textContent = String(
        summary.active_products_count
    );
    document.getElementById("kpiLowStockCount").textContent = String(summary.low_stock_count);

    const banner = document.getElementById("lowStockAlertBanner");
    const list = document.getElementById("lowStockAlertList");
    const lowStockProducts = Array.isArray(summary.low_stock_products)
        ? summary.low_stock_products
        : [];

    if (lowStockProducts.length === 0) {
        banner.classList.add("hidden");
        list.innerHTML = "";
        return;
    }

    banner.classList.remove("hidden");
    list.innerHTML = lowStockProducts
        .map(
            (item) => `
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-amber-300 text-xs font-medium text-amber-950">
                <span>${escapeHtml(item.name)}</span>
                <span class="px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-bold">
                    ${item.stock_quantity} un.
                </span>
            </span>
        `
        )
        .join("");
}

function updateAppointmentsSelectionUI() {
    const validIds = new Set(adminState.appointments.map((item) => item.id));
    adminState.selectedAppointmentIds.forEach((id) => {
        if (!validIds.has(id)) {
            adminState.selectedAppointmentIds.delete(id);
        }
    });
    const selectedCount = adminState.selectedAppointmentIds.size;
    const totalCount = adminState.appointments.length;
    document.getElementById("appointmentsSelectedCount").textContent = String(selectedCount);
    document.getElementById("appointmentsDeleteSelectedBtn").disabled = selectedCount === 0;
    document.getElementById("appointmentsDeleteAllBtn").disabled = totalCount === 0;
    const selectAllCheckbox = document.getElementById("appointmentsSelectAll");
    selectAllCheckbox.disabled = totalCount === 0;
    selectAllCheckbox.checked = totalCount > 0 && selectedCount === totalCount;
}

function updateCustomOrdersSelectionUI() {
    const validIds = new Set(adminState.customOrders.map((item) => item.id));
    adminState.selectedCustomOrderIds.forEach((id) => {
        if (!validIds.has(id)) {
            adminState.selectedCustomOrderIds.delete(id);
        }
    });
    const selectedCount = adminState.selectedCustomOrderIds.size;
    const totalCount = adminState.customOrders.length;
    document.getElementById("customOrdersSelectedCount").textContent = String(selectedCount);
    document.getElementById("customOrdersDeleteSelectedBtn").disabled = selectedCount === 0;
    document.getElementById("customOrdersDeleteAllBtn").disabled = totalCount === 0;
    const selectAllCheckbox = document.getElementById("customOrdersSelectAll");
    selectAllCheckbox.disabled = totalCount === 0;
    selectAllCheckbox.checked = totalCount > 0 && selectedCount === totalCount;
}

function openTwoStepDeleteModal(action) {
    adminState.pendingDeleteAction = action;
    document.getElementById("twoStepModalTitle").textContent = action.title || "Confirmar Exclusão";
    document.getElementById("twoStepSummaryText").textContent = action.summary;
    document.getElementById("twoStepSummaryRepeat").textContent = action.summary;
    document.getElementById("twoStepUnderstandCheckbox").checked = false;
    document.getElementById("twoStepContinueBtn").disabled = true;
    document.getElementById("twoStepConfirmInput").value = "";
    document.getElementById("twoStepConfirmDeleteBtn").disabled = true;
    document.getElementById("twoStepStage1").classList.remove("hidden");
    document.getElementById("twoStepStage2").classList.add("hidden");
    document.getElementById("twoStepDeleteModal").classList.remove("hidden");
    refreshIcons();
}

function closeTwoStepDeleteModal() {
    document.getElementById("twoStepDeleteModal").classList.add("hidden");
    adminState.pendingDeleteAction = null;
}

async function executePendingDeleteAction() {
    const action = adminState.pendingDeleteAction;
    if (!action) {
        return;
    }
    const confirmBtn = document.getElementById("twoStepConfirmDeleteBtn");
    confirmBtn.disabled = true;
    confirmBtn.classList.add("opacity-70");

    try {
        if (action.kind === "appointment-single") {
            await BeGlowingAPI.deleteMakeupAppointment(action.id);
            adminState.selectedAppointmentIds.delete(action.id);
            showAdminToast("Agendamento apagado com sucesso.", "success");
            await Promise.all([loadDashboard(), loadAppointments()]);
        } else if (action.kind === "appointment-batch") {
            await BeGlowingAPI.deleteMakeupAppointmentsBatch({
                ids: action.ids,
                delete_all: false,
            });
            action.ids.forEach((id) => adminState.selectedAppointmentIds.delete(id));
            showAdminToast("Agendamentos selecionados apagados.", "success");
            await Promise.all([loadDashboard(), loadAppointments()]);
        } else if (action.kind === "appointment-all") {
            await BeGlowingAPI.deleteMakeupAppointmentsBatch({
                ids: null,
                delete_all: true,
            });
            adminState.selectedAppointmentIds.clear();
            showAdminToast("Todos os agendamentos foram apagados.", "success");
            await Promise.all([loadDashboard(), loadAppointments()]);
        } else if (action.kind === "order-single") {
            await BeGlowingAPI.deleteCustomOrder(action.id);
            adminState.selectedCustomOrderIds.delete(action.id);
            showAdminToast("Pedido sob encomenda apagado com sucesso.", "success");
            await Promise.all([loadDashboard(), loadCustomOrders()]);
        } else if (action.kind === "order-batch") {
            await BeGlowingAPI.deleteCustomOrdersBatch({
                ids: action.ids,
                delete_all: false,
            });
            action.ids.forEach((id) => adminState.selectedCustomOrderIds.delete(id));
            showAdminToast("Pedidos selecionados apagados.", "success");
            await Promise.all([loadDashboard(), loadCustomOrders()]);
        } else if (action.kind === "order-all") {
            await BeGlowingAPI.deleteCustomOrdersBatch({
                ids: null,
                delete_all: true,
            });
            adminState.selectedCustomOrderIds.clear();
            showAdminToast("Todos os pedidos sob encomenda foram apagados.", "success");
            await Promise.all([loadDashboard(), loadCustomOrders()]);
        }
        closeTwoStepDeleteModal();
    } catch (error) {
        handleApiFailure(error);
    } finally {
        confirmBtn.classList.remove("opacity-70");
        confirmBtn.disabled =
            document.getElementById("twoStepConfirmInput").value.trim().toUpperCase() !== "APAGAR";
    }
}

function renderAppointments() {
    const container = document.getElementById("appointmentsList");
    updateAppointmentsSelectionUI();
    if (adminState.appointments.length === 0) {
        container.innerHTML =
            '<div class="bg-white rounded-2xl border border-brand-subtle p-10 text-center text-sm text-[#78716C]">Nenhum agendamento encontrado com os filtros atuais.</div>';
        return;
    }

    container.innerHTML = adminState.appointments
        .map((appt) => {
            const service = adminState.servicesById.get(appt.service_id);
            const serviceName = service ? service.name : `Serviço #${appt.service_id}`;
            const statusMeta = APPOINTMENT_STATUS_META[appt.status] || {
                label: appt.status,
                classes: "bg-stone-100 text-stone-700",
            };
            const locationText =
                appt.location_type === "studio"
                    ? "No Glam Beauty Studio"
                    : `A Domicílio — ${appt.client_address || "Endereço não informado"}`;
            const jewelryNames = (appt.interested_product_ids || []).map((pid) => {
                const product = adminState.productsById.get(pid);
                return product ? product.name : `Joia #${pid}`;
            });
            const phoneDigits = sanitizePhoneDigits(appt.client_whatsapp);
            const isSelected = adminState.selectedAppointmentIds.has(appt.id);

            return `
                <article class="bg-white rounded-2xl border border-brand-subtle p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div class="flex items-start gap-3.5 flex-1">
                        <input
                            type="checkbox"
                            data-select-appointment="${appt.id}"
                            ${isSelected ? "checked" : ""}
                            aria-label="Selecionar agendamento"
                            class="mt-1 rounded border-[#D6CEC2] text-brand-ink focus:ring-[#C5A059] cursor-pointer"
                        >
                        <div class="space-y-2 flex-1">
                            <div class="flex flex-wrap items-center gap-2.5">
                                <span class="px-3 py-1 rounded-full text-[11px] font-semibold ${statusMeta.classes}">
                                    ${escapeHtml(statusMeta.label)}
                                </span>
                                <span class="text-xs font-semibold text-brand-ink">
                                    ${formatDateBR(appt.appointment_date)} · ${escapeHtml(appt.start_time)} às ${escapeHtml(appt.end_time)}
                                </span>
                                <span class="text-xs text-brand-gold font-semibold">${escapeHtml(serviceName)}</span>
                            </div>

                            <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                                <span class="font-semibold text-brand-ink">${escapeHtml(appt.client_name)}</span>
                                <a
                                    href="https://wa.me/${phoneDigits}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                                >
                                    <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                                    ${escapeHtml(appt.client_whatsapp)}
                                </a>
                                <span class="text-xs text-[#57534E]">${escapeHtml(locationText)}</span>
                            </div>

                            ${
                                jewelryNames.length > 0
                                    ? `<div class="pt-1 flex flex-wrap items-center gap-1.5">
                                        <span class="text-[11px] uppercase tracking-wider text-brand-gold font-semibold mr-1">Cross-sell:</span>
                                        ${jewelryNames
                                            .map(
                                                (name) =>
                                                    `<span class="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-brand-subtle text-xs text-brand-ink">${escapeHtml(name)}</span>`
                                            )
                                            .join("")}
                                    </div>`
                                    : ""
                            }

                            ${
                                appt.notes
                                    ? `<p class="text-xs text-[#78716C] italic">Obs.: ${escapeHtml(appt.notes)}</p>`
                                    : ""
                            }
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            data-appt-id="${appt.id}"
                            data-appt-status="confirmed"
                            class="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors ${
                                appt.status === "confirmed"
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                            }"
                        >
                            Confirmar
                        </button>
                        <button
                            type="button"
                            data-appt-id="${appt.id}"
                            data-appt-status="completed"
                            class="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors ${
                                appt.status === "completed"
                                    ? "bg-sky-600 text-white border-sky-600"
                                    : "border-sky-300 text-sky-800 hover:bg-sky-50"
                            }"
                        >
                            Concluir
                        </button>
                        <button
                            type="button"
                            data-appt-id="${appt.id}"
                            data-appt-status="cancelled"
                            class="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors ${
                                appt.status === "cancelled"
                                    ? "bg-stone-600 text-white border-stone-600"
                                    : "border-red-200 text-red-700 hover:bg-red-50"
                            }"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            data-delete-appointment="${appt.id}"
                            aria-label="Apagar agendamento"
                            class="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                        >
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </article>
            `;
        })
        .join("");

    container.querySelectorAll("[data-select-appointment]").forEach((checkbox) => {
        checkbox.addEventListener("change", () => {
            const appointmentId = Number(checkbox.dataset.selectAppointment);
            if (checkbox.checked) {
                adminState.selectedAppointmentIds.add(appointmentId);
            } else {
                adminState.selectedAppointmentIds.delete(appointmentId);
            }
            updateAppointmentsSelectionUI();
        });
    });

    container.querySelectorAll("[data-delete-appointment]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const appointmentId = Number(btn.dataset.deleteAppointment);
            const appt = adminState.appointments.find((item) => item.id === appointmentId);
            const summary = appt
                ? `Você está prestes a apagar o agendamento de "${appt.client_name}" (${formatDateBR(appt.appointment_date)} às ${appt.start_time}).`
                : "Você está prestes a apagar este agendamento.";
            openTwoStepDeleteModal({
                kind: "appointment-single",
                id: appointmentId,
                title: "Apagar Agendamento",
                summary,
            });
        });
    });

    container.querySelectorAll("[data-appt-status]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const appointmentId = Number(btn.dataset.apptId);
            const nextStatus = btn.dataset.apptStatus;
            try {
                await BeGlowingAPI.updateMakeupAppointment(appointmentId, {
                    status: nextStatus,
                });
                showAdminToast("Status do agendamento atualizado.", "success");
                await Promise.all([loadDashboard(), loadAppointments()]);
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    refreshIcons();
}

function renderAdminProducts() {
    const container = document.getElementById("adminProductsList");
    if (adminState.products.length === 0) {
        container.innerHTML =
            '<div class="bg-white rounded-2xl border border-brand-subtle p-10 text-center text-sm text-[#78716C]">Nenhuma joia cadastrada ainda.</div>';
        return;
    }

    container.innerHTML = adminState.products
        .map((product) => {
            const categoryLabel = ADMIN_CATEGORY_LABELS[product.category] || product.category;
            return `
                <article class="bg-white rounded-2xl border border-brand-subtle p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start gap-4 flex-1 min-w-0">
                        <img
                            src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(product.image_url))}"
                            alt="${escapeHtml(product.name)}"
                            onerror="handleAdminImageError(this)"
                            class="w-16 h-20 rounded-xl object-cover bg-[#EFE9E3] shrink-0"
                        >
                        <div class="min-w-0 flex-1">
                            <span class="text-[10px] uppercase tracking-[0.2em] text-brand-gold font-semibold">${escapeHtml(categoryLabel)}</span>
                            <h4 class="font-editorial text-2xl text-brand-ink leading-tight">${escapeHtml(product.name)}</h4>
                            <p class="text-xs text-[#78716C] truncate mt-0.5">${escapeHtml(product.material_details)}</p>
                            <div class="mt-2.5 flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    data-toggle-featured="${product.id}"
                                    class="px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                        product.is_featured
                                            ? "bg-brand-ink text-[#FAF8F5] border-brand-ink"
                                            : "border-[#D6CEC2] text-[#78716C] hover:text-brand-ink"
                                    }"
                                >
                                    ${product.is_featured ? "Destaque: Sim" : "Destaque: Não"}
                                </button>
                                <button
                                    type="button"
                                    data-toggle-cross-sell="${product.id}"
                                    class="px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                        product.cross_sell_makeup
                                            ? "bg-brand-gold text-white border-brand-gold"
                                            : "border-[#D6CEC2] text-[#78716C] hover:text-brand-ink"
                                    }"
                                >
                                    ${product.cross_sell_makeup ? "Cross-Sell Make: Sim" : "Cross-Sell Make: Não"}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-end gap-3 shrink-0">
                        <div>
                            <label class="block text-[10px] uppercase tracking-wider text-[#78716C] mb-1">Preço (R$)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                data-edit-price="${product.id}"
                                value="${Number(product.price).toFixed(2)}"
                                class="input-editorial w-28 py-1.5 text-xs"
                            >
                        </div>
                        <div>
                            <label class="block text-[10px] uppercase tracking-wider text-[#78716C] mb-1">Estoque</label>
                            <input
                                type="number"
                                min="0"
                                data-edit-stock="${product.id}"
                                value="${product.stock_quantity}"
                                class="input-editorial w-20 py-1.5 text-xs"
                            >
                        </div>
                        <button
                            type="button"
                            data-save-product="${product.id}"
                            class="btn-primary px-4 py-2 rounded-full text-xs font-semibold"
                        >
                            Salvar
                        </button>
                        <button
                            type="button"
                            data-edit-product="${product.id}"
                            class="px-3.5 py-2 rounded-full border border-[#D6CEC2] text-xs font-medium text-brand-ink hover:bg-[#FAF8F5]"
                        >
                            Editar
                        </button>
                        <button
                            type="button"
                            data-delete-product="${product.id}"
                            aria-label="Excluir peça"
                            class="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                        >
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </article>
            `;
        })
        .join("");

    container.querySelectorAll("[data-save-product]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const productId = Number(btn.dataset.saveProduct);
            const priceInput = container.querySelector(`[data-edit-price="${productId}"]`);
            const stockInput = container.querySelector(`[data-edit-stock="${productId}"]`);
            const price = Number(priceInput.value);
            const stockQuantity = Number(stockInput.value);
            if (Number.isNaN(price) || price < 0 || Number.isNaN(stockQuantity) || stockQuantity < 0) {
                showAdminToast("Informe valores válidos para preço e estoque.", "error");
                return;
            }
            try {
                await BeGlowingAPI.updateProduct(productId, {
                    price,
                    stock_quantity: stockQuantity,
                });
                showAdminToast("Peça atualizada com sucesso.", "success");
                await Promise.all([loadDashboard(), loadProducts()]);
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    container.querySelectorAll("[data-toggle-featured]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const productId = Number(btn.dataset.toggleFeatured);
            const product = adminState.productsById.get(productId);
            if (!product) {
                return;
            }
            try {
                await BeGlowingAPI.updateProduct(productId, {
                    is_featured: !product.is_featured,
                });
                showAdminToast("Destaque atualizado.", "success");
                await loadProducts();
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    container.querySelectorAll("[data-toggle-cross-sell]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const productId = Number(btn.dataset.toggleCrossSell);
            const product = adminState.productsById.get(productId);
            if (!product) {
                return;
            }
            try {
                await BeGlowingAPI.updateProduct(productId, {
                    cross_sell_makeup: !product.cross_sell_makeup,
                });
                showAdminToast("Configuração de cross-sell atualizada.", "success");
                await loadProducts();
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    container.querySelectorAll("[data-edit-product]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const product = adminState.productsById.get(Number(btn.dataset.editProduct));
            if (!product) {
                return;
            }
            populateProductFormForEdit(product);
        });
    });

    container.querySelectorAll("[data-delete-product]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const productId = Number(btn.dataset.deleteProduct);
            const product = adminState.productsById.get(productId);
            if (!window.confirm(`Deseja realmente excluir "${product ? product.name : "esta peça"}"?`)) {
                return;
            }
            try {
                await BeGlowingAPI.deleteProduct(productId);
                showAdminToast("Peça removida do catálogo.", "success");
                await Promise.all([loadDashboard(), loadProducts()]);
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    refreshIcons();
}

function renderAdminServices() {
    const container = document.getElementById("adminServicesList");
    if (adminState.services.length === 0) {
        container.innerHTML =
            '<div class="col-span-full bg-white rounded-2xl border border-brand-subtle p-10 text-center text-sm text-[#78716C]">Nenhum serviço cadastrado.</div>';
        return;
    }

    container.innerHTML = adminState.services
        .map((service) => {
            const occasion = ADMIN_OCCASION_LABELS[service.occasion_tag] || service.occasion_tag;
            return `
                <article class="bg-white rounded-2xl border border-brand-subtle p-5 shadow-xs flex flex-col justify-between gap-4">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-full bg-[#EFE9E3] text-[#A6823E] text-[11px] font-semibold uppercase tracking-wider">${escapeHtml(occasion)}</span>
                            <span class="text-xs text-[#78716C]">${service.duration_minutes} min · ${service.includes_lashes ? "Com cílios" : "Sem cílios"}</span>
                        </div>
                        <h4 class="font-editorial text-2xl text-brand-ink mt-2">${escapeHtml(service.name)}</h4>
                        <p class="text-xs text-[#57534E] mt-1.5 leading-relaxed">${escapeHtml(service.description)}</p>
                    </div>
                    <div class="pt-3 border-t border-brand-subtle flex items-center justify-between gap-3">
                        <span class="font-editorial text-2xl font-semibold text-brand-ink">${formatCurrency(service.price)}</span>
                        <div class="flex items-center gap-2">
                            <button
                                type="button"
                                data-edit-service="${service.id}"
                                class="px-4 py-1.5 rounded-full border border-[#D6CEC2] text-xs font-medium text-brand-ink hover:bg-[#FAF8F5]"
                            >
                                Editar
                            </button>
                            <button
                                type="button"
                                data-delete-service="${service.id}"
                                class="px-3.5 py-1.5 rounded-full border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                                Excluir
                            </button>
                        </div>
                    </div>
                </article>
            `;
        })
        .join("");

    container.querySelectorAll("[data-edit-service]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const service = adminState.servicesById.get(Number(btn.dataset.editService));
            if (!service) {
                return;
            }
            populateServiceFormForEdit(service);
        });
    });

    container.querySelectorAll("[data-delete-service]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const serviceId = Number(btn.dataset.deleteService);
            const service = adminState.servicesById.get(serviceId);
            if (!window.confirm(`Deseja excluir o serviço "${service ? service.name : ""}"?`)) {
                return;
            }
            try {
                await BeGlowingAPI.deleteMakeupService(serviceId);
                showAdminToast("Serviço removido.", "success");
                await loadServices();
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });
}

function populateProductFormForEdit(product) {
    document.getElementById("productFormTitle").textContent = "Editar Joia";
    document.getElementById("productEditId").value = String(product.id);
    document.getElementById("prodName").value = product.name;
    document.getElementById("prodCategory").value = product.category;
    document.getElementById("prodPrice").value = Number(product.price).toFixed(2);
    document.getElementById("prodInstallments").value = String(product.installments_count || 3);
    document.getElementById("prodStock").value = String(product.stock_quantity);
    document.getElementById("prodWarranty").value = product.warranty_info;
    document.getElementById("prodImageUrl").value = product.image_url;
    document.getElementById("prodHoverImageUrl").value = product.hover_image_url || "";
    document.getElementById("prodMaterialDetails").value = product.material_details;
    document.getElementById("prodIsFeatured").checked = Boolean(product.is_featured);
    document.getElementById("prodCrossSell").checked = Boolean(product.cross_sell_makeup);
    updateImagePreview("prodImagePreview", product.image_url);
    updateImagePreview("prodHoverImagePreview", product.hover_image_url || "");
    document.getElementById("productFormCancelBtn").classList.remove("hidden");
    document.getElementById("productCreateForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetProductForm() {
    document.getElementById("productFormTitle").textContent = "Cadastrar Nova Joia";
    document.getElementById("productEditId").value = "";
    document.getElementById("productCreateForm").reset();
    document.getElementById("prodInstallments").value = "3";
    document.getElementById("prodStock").value = "5";
    document.getElementById("prodWarranty").value = "Garantia de 3 meses no banho";
    document.getElementById("prodImageUploadStatus").classList.add("hidden");
    document.getElementById("prodHoverImageUploadStatus").classList.add("hidden");
    updateImagePreview("prodImagePreview", "");
    updateImagePreview("prodHoverImagePreview", "");
    document.getElementById("productFormCancelBtn").classList.add("hidden");
    document.getElementById("productFormError").classList.add("hidden");
}

function populateServiceFormForEdit(service) {
    document.getElementById("serviceFormTitle").textContent = "Editar Serviço de Maquiagem";
    document.getElementById("serviceEditId").value = String(service.id);
    document.getElementById("svcName").value = service.name;
    document.getElementById("svcOccasionTag").value = service.occasion_tag;
    document.getElementById("svcDuration").value = String(service.duration_minutes);
    document.getElementById("svcPrice").value = Number(service.price).toFixed(2);
    document.getElementById("svcImageUrl").value = service.image_url;
    updateImagePreview("svcImagePreview", service.image_url);
    document.getElementById("svcDescription").value = service.description;
    document.getElementById("svcIncludesLashes").checked = Boolean(service.includes_lashes);
    document.getElementById("serviceFormCancelBtn").classList.remove("hidden");
    document.getElementById("serviceForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetServiceForm() {
    document.getElementById("serviceFormTitle").textContent = "Novo Serviço de Maquiagem";
    document.getElementById("serviceEditId").value = "";
    document.getElementById("serviceForm").reset();
    document.getElementById("svcIncludesLashes").checked = true;
    document.getElementById("svcImageUploadStatus").classList.add("hidden");
    updateImagePreview("svcImagePreview", "");
    document.getElementById("serviceFormCancelBtn").classList.add("hidden");
    document.getElementById("serviceFormError").classList.add("hidden");
}

function renderCustomOrders() {
    const container = document.getElementById("adminCustomOrdersList");
    updateCustomOrdersSelectionUI();
    if (adminState.customOrders.length === 0) {
        container.innerHTML =
            '<div class="bg-white rounded-2xl border border-brand-subtle p-10 text-center text-sm text-[#78716C]">Nenhum pedido sob encomenda encontrado.</div>';
        return;
    }

    container.innerHTML = adminState.customOrders
        .map((order) => {
            const statusMeta = CUSTOM_ORDER_STATUS_META[order.status] || {
                label: order.status,
                classes: "bg-stone-100 text-stone-700",
            };
            const materialLabel = MATERIAL_LABELS[order.material] || order.material;
            const phoneDigits = sanitizePhoneDigits(order.client_whatsapp);
            const isSelected = adminState.selectedCustomOrderIds.has(order.id);

            return `
                <article class="bg-white rounded-2xl border border-brand-subtle p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start gap-3.5 flex-1">
                        <input
                            type="checkbox"
                            data-select-custom-order="${order.id}"
                            ${isSelected ? "checked" : ""}
                            aria-label="Selecionar pedido sob encomenda"
                            class="mt-1 rounded border-[#D6CEC2] text-brand-ink focus:ring-[#C5A059] cursor-pointer"
                        >
                        <div class="space-y-2 flex-1">
                            <div class="flex flex-wrap items-center gap-2.5">
                                <span class="px-3 py-1 rounded-full text-[11px] font-semibold ${statusMeta.classes}">
                                    ${escapeHtml(statusMeta.label)}
                                </span>
                                <span class="text-sm font-semibold text-brand-ink">${escapeHtml(order.jewelry_type)}</span>
                                <span class="text-xs text-brand-gold font-semibold">${escapeHtml(materialLabel)}</span>
                                <span class="text-xs text-[#78716C]">Data desejada: ${formatDateBR(order.desired_date)}</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                                <span class="font-semibold text-brand-ink">${escapeHtml(order.client_name)}</span>
                                <a
                                    href="https://wa.me/${phoneDigits}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                                >
                                    <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                                    ${escapeHtml(order.client_whatsapp)}
                                </a>
                            </div>
                            <p class="text-xs text-[#57534E] leading-relaxed">${escapeHtml(order.engraving_or_details)}</p>
                        </div>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                        <select data-custom-order-status="${order.id}" class="input-editorial w-auto py-2 text-xs">
                            <option value="new" ${order.status === "new" ? "selected" : ""}>Novo</option>
                            <option value="quoted" ${order.status === "quoted" ? "selected" : ""}>Orçado</option>
                            <option value="in_production" ${order.status === "in_production" ? "selected" : ""}>Em produção</option>
                            <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>Entregue</option>
                        </select>
                        <button
                            type="button"
                            data-delete-custom-order="${order.id}"
                            aria-label="Apagar pedido sob encomenda"
                            class="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                        >
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </article>
            `;
        })
        .join("");

    container.querySelectorAll("[data-select-custom-order]").forEach((checkbox) => {
        checkbox.addEventListener("change", () => {
            const orderId = Number(checkbox.dataset.selectCustomOrder);
            if (checkbox.checked) {
                adminState.selectedCustomOrderIds.add(orderId);
            } else {
                adminState.selectedCustomOrderIds.delete(orderId);
            }
            updateCustomOrdersSelectionUI();
        });
    });

    container.querySelectorAll("[data-delete-custom-order]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const orderId = Number(btn.dataset.deleteCustomOrder);
            const order = adminState.customOrders.find((item) => item.id === orderId);
            const summary = order
                ? `Você está prestes a apagar o pedido sob encomenda de "${order.client_name}" (${order.jewelry_type}).`
                : "Você está prestes a apagar este pedido sob encomenda.";
            openTwoStepDeleteModal({
                kind: "order-single",
                id: orderId,
                title: "Apagar Pedido Sob Encomenda",
                summary,
            });
        });
    });

    container.querySelectorAll("[data-custom-order-status]").forEach((select) => {
        select.addEventListener("change", async () => {
            const orderId = Number(select.dataset.customOrderStatus);
            try {
                await BeGlowingAPI.updateCustomOrder(orderId, { status: select.value });
                showAdminToast("Status da encomenda atualizado.", "success");
                await Promise.all([loadDashboard(), loadCustomOrders()]);
            } catch (error) {
                handleApiFailure(error);
            }
        });
    });

    refreshIcons();
}

async function loadDashboard() {
    const summary = await BeGlowingAPI.getAdminDashboard();
    renderDashboard(summary);
}

async function loadProducts() {
    const products = await BeGlowingAPI.getProducts();
    adminState.products = products;
    adminState.productsById = new Map(products.map((item) => [item.id, item]));
    renderAdminProducts();
}

async function loadServices() {
    const services = await BeGlowingAPI.getMakeupServices();
    adminState.services = services;
    adminState.servicesById = new Map(services.map((item) => [item.id, item]));
    renderAdminServices();
}

async function loadAppointments() {
    const statusValue = document.getElementById("appointmentsStatusFilter").value;
    const dateValue = document.getElementById("appointmentsDateFilter").value;
    const appointments = await BeGlowingAPI.getMakeupAppointments({
        status: statusValue || undefined,
        target_date: dateValue || undefined,
    });
    adminState.appointments = appointments;
    renderAppointments();
}

async function loadCustomOrders() {
    const statusValue = document.getElementById("customOrdersStatusFilter").value;
    const orders = await BeGlowingAPI.getCustomOrders({
        status: statusValue || undefined,
    });
    adminState.customOrders = orders;
    renderCustomOrders();
}

async function loadSiteSettings() {
    const settings = await BeGlowingAPI.getSiteSettings();
    adminState.siteSettings = settings;
    const urlInput = document.getElementById("coverHeroUrl");
    urlInput.value = settings.hero_image_url;
    updateImagePreview("coverHeroPreview", settings.hero_image_url);
}

async function loadAllAdminData() {
    try {
        await Promise.all([loadDashboard(), loadProducts(), loadServices(), loadSiteSettings()]);
        await Promise.all([loadAppointments(), loadCustomOrders()]);
    } catch (error) {
        handleApiFailure(error);
    }
}

async function handleLoginSubmit(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const errorBox = document.getElementById("adminLoginError");
    const submitBtn = document.getElementById("adminLoginSubmitBtn");
    errorBox.classList.add("hidden");
    errorBox.textContent = "";

    const email = document.getElementById("adminLoginEmail").value.trim();
    const password = document.getElementById("adminLoginPassword").value;
    if (!email || !password) {
        errorBox.textContent = "Informe seu e-mail e senha para entrar.";
        errorBox.classList.remove("hidden");
        return false;
    }

    submitBtn.disabled = true;
    submitBtn.classList.add("opacity-70");

    try {
        const response = await BeGlowingAPI.login(email, password);
        if (!response || !response.access_token) {
            throw new Error("Resposta de autenticação inválida do servidor.");
        }
        BeGlowingAPI.setAuthToken(response.access_token);
        document.getElementById("adminLoginForm").reset();
        showAdminPanel(response.admin);
        await loadAllAdminData();
        showAdminToast(`Bem-vinda, ${response.admin.name}!`, "success");
    } catch (error) {
        const message =
            error && error.message
                ? error.message
                : "Não foi possível realizar o login. Verifique suas credenciais.";
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
    } finally {
        submitBtn.disabled = false;
        submitBtn.classList.remove("opacity-70");
    }
    return false;
}

async function handleCreateProductSubmit(event) {
    event.preventDefault();
    const errorBox = document.getElementById("productFormError");
    const submitBtn = document.getElementById("productFormSubmitBtn");
    errorBox.classList.add("hidden");
    submitBtn.disabled = true;

    const editId = document.getElementById("productEditId").value;
    const hoverUrlValue = document.getElementById("prodHoverImageUrl").value.trim();
    const payload = {
        name: document.getElementById("prodName").value.trim(),
        category: document.getElementById("prodCategory").value,
        material_details: document.getElementById("prodMaterialDetails").value.trim(),
        warranty_info: document.getElementById("prodWarranty").value.trim(),
        price: Number(document.getElementById("prodPrice").value),
        installments_count: Number(document.getElementById("prodInstallments").value),
        stock_quantity: Number(document.getElementById("prodStock").value),
        image_url: document.getElementById("prodImageUrl").value.trim(),
        hover_image_url: hoverUrlValue || null,
        is_featured: document.getElementById("prodIsFeatured").checked,
        cross_sell_makeup: document.getElementById("prodCrossSell").checked,
        is_active: true,
    };

    try {
        if (editId) {
            await BeGlowingAPI.updateProduct(Number(editId), payload);
            showAdminToast("Joia atualizada com sucesso!", "success");
        } else {
            await BeGlowingAPI.createProduct({ ...payload, slug: null });
            showAdminToast("Nova joia cadastrada com sucesso!", "success");
        }
        resetProductForm();
        await Promise.all([loadDashboard(), loadProducts()]);
    } catch (error) {
        if (!handleApiFailure(error)) {
            errorBox.textContent = error.message;
            errorBox.classList.remove("hidden");
        }
    } finally {
        submitBtn.disabled = false;
    }
}

async function handleServiceSubmit(event) {
    event.preventDefault();
    const errorBox = document.getElementById("serviceFormError");
    const submitBtn = document.getElementById("serviceFormSubmitBtn");
    errorBox.classList.add("hidden");
    submitBtn.disabled = true;

    const editId = document.getElementById("serviceEditId").value;
    const payload = {
        name: document.getElementById("svcName").value.trim(),
        occasion_tag: document.getElementById("svcOccasionTag").value,
        duration_minutes: Number(document.getElementById("svcDuration").value),
        price: Number(document.getElementById("svcPrice").value),
        image_url: document.getElementById("svcImageUrl").value.trim(),
        description: document.getElementById("svcDescription").value.trim(),
        includes_lashes: document.getElementById("svcIncludesLashes").checked,
        is_active: true,
    };

    try {
        if (editId) {
            await BeGlowingAPI.updateMakeupService(Number(editId), payload);
            showAdminToast("Serviço atualizado com sucesso!", "success");
        } else {
            await BeGlowingAPI.createMakeupService(payload);
            showAdminToast("Serviço cadastrado com sucesso!", "success");
        }
        resetServiceForm();
        await Promise.all([loadServices(), loadAppointments()]);
    } catch (error) {
        if (!handleApiFailure(error)) {
            errorBox.textContent = error.message;
            errorBox.classList.remove("hidden");
        }
    } finally {
        submitBtn.disabled = false;
    }
}

async function handleCoverSubmit(event) {
    event.preventDefault();
    const errorBox = document.getElementById("coverFormError");
    const saveBtn = document.getElementById("coverSaveBtn");
    errorBox.classList.add("hidden");
    saveBtn.disabled = true;

    try {
        const heroUrl = document.getElementById("coverHeroUrl").value.trim();
        const updated = await BeGlowingAPI.updateSiteSettings({
            hero_image_url: heroUrl,
        });
        adminState.siteSettings = updated;
        document.getElementById("coverHeroUrl").value = updated.hero_image_url;
        updateImagePreview("coverHeroPreview", updated.hero_image_url);
        showAdminToast("Capa da loja atualizada com sucesso!", "success");
    } catch (error) {
        if (!handleApiFailure(error)) {
            errorBox.textContent = error.message;
            errorBox.classList.remove("hidden");
        }
    } finally {
        saveBtn.disabled = false;
    }
}

function bindAdminEvents() {
    document.getElementById("adminLoginForm").addEventListener("submit", handleLoginSubmit);

    document.getElementById("adminLogoutBtn").addEventListener("click", () => {
        showLoginScreen();
        showAdminToast("Sessão encerrada com segurança.");
    });

    document.getElementById("adminRefreshBtn").addEventListener("click", async () => {
        await loadAllAdminData();
        showAdminToast("Dados atualizados.");
    });

    document.querySelectorAll("#adminTabsNav [data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => switchAdminTab(btn.dataset.tab));
    });

    document.getElementById("appointmentsStatusFilter").addEventListener("change", () => {
        loadAppointments().catch(handleApiFailure);
    });
    document.getElementById("appointmentsDateFilter").addEventListener("change", () => {
        loadAppointments().catch(handleApiFailure);
    });
    document.getElementById("appointmentsClearFiltersBtn").addEventListener("click", () => {
        document.getElementById("appointmentsStatusFilter").value = "";
        document.getElementById("appointmentsDateFilter").value = "";
        loadAppointments().catch(handleApiFailure);
    });

    document.getElementById("productCreateForm").addEventListener("submit", handleCreateProductSubmit);
    document.getElementById("productFormCancelBtn").addEventListener("click", resetProductForm);
    document.getElementById("serviceForm").addEventListener("submit", handleServiceSubmit);
    document.getElementById("serviceFormCancelBtn").addEventListener("click", resetServiceForm);
    document.getElementById("coverForm").addEventListener("submit", handleCoverSubmit);

    document.getElementById("customOrdersStatusFilter").addEventListener("change", () => {
        loadCustomOrders().catch(handleApiFailure);
    });

    document.getElementById("appointmentsSelectAll").addEventListener("change", (event) => {
        if (event.target.checked) {
            adminState.appointments.forEach((item) => adminState.selectedAppointmentIds.add(item.id));
        } else {
            adminState.selectedAppointmentIds.clear();
        }
        renderAppointments();
    });

    document.getElementById("appointmentsDeleteSelectedBtn").addEventListener("click", () => {
        const ids = Array.from(adminState.selectedAppointmentIds);
        if (ids.length === 0) {
            return;
        }
        openTwoStepDeleteModal({
            kind: "appointment-batch",
            ids,
            title: "Apagar Agendamentos Selecionados",
            summary: `Você está prestes a apagar ${ids.length} agendamento(s) selecionado(s).`,
        });
    });

    document.getElementById("appointmentsDeleteAllBtn").addEventListener("click", () => {
        if (adminState.appointments.length === 0) {
            return;
        }
        openTwoStepDeleteModal({
            kind: "appointment-all",
            title: "Apagar Todos os Agendamentos",
            summary: "Você está prestes a apagar TODOS os agendamentos de maquiagem registrados no sistema.",
        });
    });

    document.getElementById("customOrdersSelectAll").addEventListener("change", (event) => {
        if (event.target.checked) {
            adminState.customOrders.forEach((item) => adminState.selectedCustomOrderIds.add(item.id));
        } else {
            adminState.selectedCustomOrderIds.clear();
        }
        renderCustomOrders();
    });

    document.getElementById("customOrdersDeleteSelectedBtn").addEventListener("click", () => {
        const ids = Array.from(adminState.selectedCustomOrderIds);
        if (ids.length === 0) {
            return;
        }
        openTwoStepDeleteModal({
            kind: "order-batch",
            ids,
            title: "Apagar Pedidos Selecionados",
            summary: `Você está prestes a apagar ${ids.length} pedido(s) sob encomenda selecionado(s).`,
        });
    });

    document.getElementById("customOrdersDeleteAllBtn").addEventListener("click", () => {
        if (adminState.customOrders.length === 0) {
            return;
        }
        openTwoStepDeleteModal({
            kind: "order-all",
            title: "Apagar Todos os Pedidos",
            summary: "Você está prestes a apagar TODOS os pedidos sob encomenda registrados no sistema.",
        });
    });

    document.getElementById("twoStepCloseBtn").addEventListener("click", closeTwoStepDeleteModal);
    document.getElementById("twoStepCancelBtn1").addEventListener("click", closeTwoStepDeleteModal);
    document.getElementById("twoStepDeleteModal").addEventListener("click", (event) => {
        if (event.target.id === "twoStepDeleteModal") {
            closeTwoStepDeleteModal();
        }
    });

    document.getElementById("twoStepUnderstandCheckbox").addEventListener("change", (event) => {
        document.getElementById("twoStepContinueBtn").disabled = !event.target.checked;
    });

    document.getElementById("twoStepContinueBtn").addEventListener("click", () => {
        document.getElementById("twoStepStage1").classList.add("hidden");
        document.getElementById("twoStepStage2").classList.remove("hidden");
        document.getElementById("twoStepConfirmInput").focus();
    });

    document.getElementById("twoStepBackBtn").addEventListener("click", () => {
        document.getElementById("twoStepStage2").classList.add("hidden");
        document.getElementById("twoStepStage1").classList.remove("hidden");
    });

    document.getElementById("twoStepConfirmInput").addEventListener("input", (event) => {
        const isConfirmed = event.target.value.trim().toUpperCase() === "APAGAR";
        document.getElementById("twoStepConfirmDeleteBtn").disabled = !isConfirmed;
    });

    document
        .getElementById("twoStepConfirmDeleteBtn")
        .addEventListener("click", executePendingDeleteAction);

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeTwoStepDeleteModal();
        }
    });

    bindMediaUploader({
        fileInputId: "prodImageFile",
        triggerBtnId: "prodImageUploadBtn",
        urlInputId: "prodImageUrl",
        statusId: "prodImageUploadStatus",
        previewId: "prodImagePreview",
    });
    bindMediaUploader({
        fileInputId: "prodHoverImageFile",
        triggerBtnId: "prodHoverImageUploadBtn",
        urlInputId: "prodHoverImageUrl",
        statusId: "prodHoverImageUploadStatus",
        previewId: "prodHoverImagePreview",
    });
    bindMediaUploader({
        fileInputId: "svcImageFile",
        triggerBtnId: "svcImageUploadBtn",
        urlInputId: "svcImageUrl",
        statusId: "svcImageUploadStatus",
        previewId: "svcImagePreview",
    });
    bindMediaUploader({
        fileInputId: "coverHeroFile",
        triggerBtnId: "coverHeroUploadBtn",
        urlInputId: "coverHeroUrl",
        statusId: "coverHeroUploadStatus",
        previewId: "coverHeroPreview",
    });
}

function setAdminColdStartNotice(visible) {
    const noticeId = "adminColdStartNotice";
    let notice = document.getElementById(noticeId);
    if (!visible) {
        if (notice) {
            notice.classList.add("hidden");
        }
        return;
    }
    if (!notice) {
        notice = document.createElement("div");
        notice.id = noticeId;
        notice.className =
            "fixed top-3 left-1/2 -translate-x-1/2 z-[65] px-4 py-2 rounded-full bg-[#1C1917]/95 text-[#FAF8F5] border border-[#C5A059]/40 shadow-lg text-xs font-medium tracking-wide flex items-center gap-2 pointer-events-none";
        notice.innerHTML =
            '<span class="w-2 h-2 rounded-full bg-[#C5A059] animate-pulse"></span><span>Acordando o servidor, aguarde alguns segundos...</span>';
        document.body.appendChild(notice);
    }
    notice.classList.remove("hidden");
}

async function initializeAdmin() {
    BeGlowingAPI.setColdStartHandlers({
        onSlow: () => setAdminColdStartNotice(true),
        onReady: () => setAdminColdStartNotice(false),
    });
    bindAdminEvents();
    refreshIcons();

    const token = BeGlowingAPI.getAuthToken();
    if (!token) {
        showLoginScreen();
        return;
    }

    try {
        const admin = await BeGlowingAPI.getMe();
        showAdminPanel(admin);
        await loadAllAdminData();
    } catch (error) {
        if (error && error.status === 401) {
            showLoginScreen("Sua sessão expirou. Faça login novamente.");
        } else {
            showLoginScreen(error.message);
        }
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeAdmin);
} else {
    initializeAdmin();
}
