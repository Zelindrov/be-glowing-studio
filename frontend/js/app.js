const STORE_WHATSAPP_NUMBER = "554896147646";
const STUDIO_ADDRESS = "Rua Tácito Pinho, 149 — Campo de Fora, Laguna - SC";
const FREE_SHIPPING_THRESHOLD = 150;
const CART_STORAGE_KEY = "be_glowing_cart_v1";

const CATEGORY_LABELS = {
    aneis: "Anéis",
    brincos: "Brincos",
    colares: "Colares",
    pulseiras: "Pulseiras",
    aliancas: "Alianças",
    "prata-925": "Prata 925",
    "banhado-18k": "Banhado 18k",
};

const OCCASION_LABELS = {
    social: "Social",
    formatura: "Formatura",
    noiva: "Noiva",
    editorial: "Editorial",
};

const FALLBACK_IMAGES = {
    aneis: "https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=800&q=80",
    brincos: "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80",
    colares: "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80",
    pulseiras: "https://images.unsplash.com/photo-1611591437281-460bfbe1220a?auto=format&fit=crop&w=800&q=80",
    aliancas: "https://images.unsplash.com/photo-1603561591411-07134e71a2a9?auto=format&fit=crop&w=800&q=80",
    "prata-925": "https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=800&q=80",
    "banhado-18k": "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80",
    social: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80",
    formatura: "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?auto=format&fit=crop&w=800&q=80",
    noiva: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80",
    editorial: "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=800&q=80",
    default: "https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?auto=format&fit=crop&w=800&q=80",
};

const SVG_PLACEHOLDER =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750"><rect width="600" height="750" fill="#EFE9E3"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#A6823E" font-family="Georgia,serif" font-size="28" letter-spacing="4">BE GLOWING</text></svg>'
    );

const appState = {
    products: [],
    crossSellProducts: [],
    makeupServices: [],
    selectedCategory: "",
    searchQuery: "",
    selectedSlot: "",
    selectedCrossSellIds: new Set(),
    activeModalProduct: null,
    cart: loadCartFromStorage(),
    searchDebounceTimer: null,
};

function formatCurrency(value) {
    const amount = Number(value) || 0;
    return amount.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });
}

function formatDateBR(isoDate) {
    if (!isoDate) {
        return "";
    }
    const [year, month, day] = String(isoDate).split("-");
    if (!year || !month || !day) {
        return isoDate;
    }
    return `${day}/${month}/${year}`;
}

function getTodayIsoDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getFallbackImage(key) {
    return FALLBACK_IMAGES[key] || FALLBACK_IMAGES.default;
}

function buildWhatsappUrl(message) {
    return `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

window.handleEditorialImageError = function handleEditorialImageError(imgElement, fallbackKey) {
    const fallbackUrl = getFallbackImage(fallbackKey);
    if (imgElement.dataset.fallbackApplied === "1") {
        imgElement.onerror = null;
        imgElement.src = SVG_PLACEHOLDER;
        return;
    }
    imgElement.dataset.fallbackApplied = "1";
    imgElement.src = fallbackUrl;
};

let activeErrorToastTimer = null;

function showToast(message, variant = "dark") {
    const container = document.getElementById("toastContainer");
    if (!container) {
        return;
    }
    if (variant === "error") {
        const existingErrorToast = container.querySelector('[data-toast-variant="error"]');
        if (existingErrorToast) {
            existingErrorToast.textContent = message;
            if (activeErrorToastTimer) {
                clearTimeout(activeErrorToastTimer);
            }
            activeErrorToastTimer = setTimeout(() => {
                existingErrorToast.remove();
                activeErrorToastTimer = null;
            }, 3400);
            return;
        }
    }
    const toast = document.createElement("div");
    toast.dataset.toastVariant = variant;
    const colorClasses =
        variant === "error"
            ? "bg-red-700 text-white"
            : variant === "success"
                ? "bg-emerald-700 text-white"
                : "bg-[#1C1917] text-[#FAF8F5]";
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs font-medium tracking-wide animate-fade-in ${colorClasses}`;
    toast.textContent = message;
    container.appendChild(toast);
    const timerId = setTimeout(() => {
        toast.remove();
        if (variant === "error") {
            activeErrorToastTimer = null;
        }
    }, 3400);
    if (variant === "error") {
        activeErrorToastTimer = timerId;
    }
}

function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
        window.lucide.createIcons();
    }
}

function loadCartFromStorage() {
    try {
        const raw = localStorage.getItem(CART_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveCartToStorage() {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(appState.cart));
}

function addToCart(product) {
    if (!product || product.stock_quantity <= 0) {
        showToast("Esta peça está temporariamente esgotada.", "error");
        return;
    }
    const existing = appState.cart.find((item) => item.id === product.id);
    if (existing) {
        if (existing.quantity >= product.stock_quantity) {
            showToast("Limite de estoque disponível atingido para esta peça.", "error");
            return;
        }
        existing.quantity += 1;
    } else {
        appState.cart.push({
            id: product.id,
            slug: product.slug,
            name: product.name,
            category: product.category,
            price: Number(product.price),
            image_url: BeGlowingAPI.resolveMediaUrl(product.image_url),
            stock_quantity: product.stock_quantity,
            stock_quantity: product.stock_quantity,
            quantity: 1,
        });
    }
    saveCartToStorage();
    renderCart();
    showToast(`"${product.name}" adicionada à sacola.`, "success");
}

function updateCartQuantity(productId, delta) {
    const index = appState.cart.findIndex((item) => item.id === productId);
    if (index === -1) {
        return;
    }
    const item = appState.cart[index];
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
        appState.cart.splice(index, 1);
    } else if (nextQty <= item.stock_quantity) {
        item.quantity = nextQty;
    } else {
        showToast("Quantidade máxima em estoque atingida.", "error");
        return;
    }
    saveCartToStorage();
    renderCart();
}

function removeCartItem(productId) {
    appState.cart = appState.cart.filter((item) => item.id !== productId);
    saveCartToStorage();
    renderCart();
}

function renderCart() {
    const badge = document.getElementById("cartBadgeCount");
    const itemsContainer = document.getElementById("cartItemsContainer");
    const emptyState = document.getElementById("cartEmptyState");
    const footer = document.getElementById("cartFooter");
    const subtotalEl = document.getElementById("cartSubtotal");
    const shippingText = document.getElementById("cartShippingText");
    const shippingBar = document.getElementById("cartShippingBar");

    const totalItems = appState.cart.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = appState.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    if (totalItems > 0) {
        badge.textContent = String(totalItems);
        badge.classList.remove("hidden");
    } else {
        badge.textContent = "0";
        badge.classList.add("hidden");
    }

    const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
    shippingBar.style.width = `${progress}%`;
    if (subtotal >= FREE_SHIPPING_THRESHOLD) {
        shippingText.textContent = "Parabéns! Você ganhou Frete Grátis neste pedido.";
    } else {
        const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
        shippingText.textContent = `Faltam ${formatCurrency(remaining)} para ganhar Frete Grátis.`;
    }

    if (appState.cart.length === 0) {
        itemsContainer.innerHTML = "";
        emptyState.classList.remove("hidden");
        footer.classList.add("hidden");
        refreshIcons();
        return;
    }

    emptyState.classList.add("hidden");
    footer.classList.remove("hidden");
    subtotalEl.textContent = formatCurrency(subtotal);

    itemsContainer.innerHTML = appState.cart
        .map(
            (item) => `
            <div class="flex gap-4 p-3.5 rounded-2xl bg-white border border-brand-subtle">
                <img
                    src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(item.image_url))}"
                    alt="${escapeHtml(item.name)}"
                    onerror="handleEditorialImageError(this, '${escapeHtml(item.category)}')"
                    class="w-20 h-24 rounded-xl object-cover bg-[#EFE9E3] shrink-0"
                >
                <div class="flex-1 min-w-0 flex flex-col justify-between">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <h4 class="text-sm font-medium text-brand-ink leading-snug">${escapeHtml(item.name)}</h4>
                            <p class="text-xs text-[#78716C] mt-0.5">${formatCurrency(item.price)} cada</p>
                        </div>
                        <button
                            type="button"
                            data-cart-remove="${item.id}"
                            aria-label="Remover item"
                            class="text-[#A8A29E] hover:text-red-600 transition-colors p-1"
                        >
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="flex items-center justify-between mt-3">
                        <div class="inline-flex items-center rounded-full border border-[#D6CEC2] bg-[#FAF8F5]">
                            <button type="button" data-cart-dec="${item.id}" class="px-2.5 py-1 text-xs font-semibold text-brand-ink hover:text-brand-gold">-</button>
                            <span class="px-2.5 text-xs font-semibold text-brand-ink">${item.quantity}</span>
                            <button type="button" data-cart-inc="${item.id}" class="px-2.5 py-1 text-xs font-semibold text-brand-ink hover:text-brand-gold">+</button>
                        </div>
                        <span class="text-sm font-semibold text-brand-ink">${formatCurrency(item.price * item.quantity)}</span>
                    </div>
                </div>
            </div>
        `
        )
        .join("");

    itemsContainer.querySelectorAll("[data-cart-inc]").forEach((btn) => {
        btn.addEventListener("click", () => updateCartQuantity(Number(btn.dataset.cartInc), 1));
    });
    itemsContainer.querySelectorAll("[data-cart-dec]").forEach((btn) => {
        btn.addEventListener("click", () => updateCartQuantity(Number(btn.dataset.cartDec), -1));
    });
    itemsContainer.querySelectorAll("[data-cart-remove]").forEach((btn) => {
        btn.addEventListener("click", () => removeCartItem(Number(btn.dataset.cartRemove)));
    });
    refreshIcons();
}

function openCartDrawer() {
    const backdrop = document.getElementById("cartDrawerBackdrop");
    const panel = document.getElementById("cartDrawerPanel");
    backdrop.classList.remove("hidden");
    requestAnimationFrame(() => {
        panel.classList.add("open");
    });
}

function closeCartDrawer() {
    const backdrop = document.getElementById("cartDrawerBackdrop");
    const panel = document.getElementById("cartDrawerPanel");
    panel.classList.remove("open");
    setTimeout(() => {
        backdrop.classList.add("hidden");
    }, 280);
}

function checkoutCartViaWhatsapp() {
    if (appState.cart.length === 0) {
        return;
    }
    const subtotal = appState.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const lines = [
        "Olá, Be Glowing! Gostaria de finalizar meu pedido de joias:",
        ...appState.cart.map(
            (item) =>
                `- ${item.quantity}x ${item.name} (${formatCurrency(item.price * item.quantity)})`
        ),
        `Total: ${formatCurrency(subtotal)}`,
    ];
    if (subtotal >= FREE_SHIPPING_THRESHOLD) {
        lines.push("Benefício aplicado: Frete Grátis");
    }
    window.open(buildWhatsappUrl(lines.join("\n")), "_blank", "noopener,noreferrer");
}

function renderProducts(products) {
    const grid = document.getElementById("productsGrid");
    const emptyState = document.getElementById("productsEmptyState");
    const countLabel = document.getElementById("catalogResultCount");

    countLabel.textContent =
        products.length === 1
            ? "1 peça disponível"
            : `${products.length} peças disponíveis`;

    if (products.length === 0) {
        grid.innerHTML = "";
        emptyState.classList.remove("hidden");
        refreshIcons();
        return;
    }

    emptyState.classList.add("hidden");
    grid.innerHTML = products
        .map((product) => {
            const price = Number(product.price);
            const installments = product.installments_count || 3;
            const installmentValue = price / installments;
            const hasHover = Boolean(product.hover_image_url);
            const categoryLabel = CATEGORY_LABELS[product.category] || product.category;
            let stockBadge = "";
            if (product.stock_quantity === 1) {
                stockBadge = `<span class="absolute top-3 left-3 z-10 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#1C1917] text-[#FAF8F5] tracking-wide">Última peça</span>`;
            } else if (product.stock_quantity === 0) {
                stockBadge = `<span class="absolute top-3 left-3 z-10 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#78716C] text-white tracking-wide">Esgotado</span>`;
            }

            return `
                <article
                    data-product-slug="${escapeHtml(product.slug)}"
                    class="product-card ${hasHover ? "has-hover-image" : ""} group cursor-pointer flex flex-col"
                >
                    <div class="product-media-frame rounded-2xl border border-brand-subtle">
                        ${stockBadge}
                        <img
                            src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(product.image_url))}"
                            alt="${escapeHtml(product.name)}"
                            onerror="handleEditorialImageError(this, '${escapeHtml(product.category)}')"
                            class="product-img-primary"
                        >
                        ${
                            hasHover
                                ? `<img
                                    src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(product.hover_image_url))}"
                                    alt="${escapeHtml(product.name)}"
                                    onerror="handleEditorialImageError(this, '${escapeHtml(product.category)}')"
                                    class="product-img-hover"
                                >`
                                : ""
                        }
                        <div class="absolute inset-x-3 bottom-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <span class="block w-full text-center py-2.5 rounded-full bg-white/95 text-brand-ink text-xs font-medium tracking-wide shadow-md">
                                Ver detalhes da peça
                            </span>
                        </div>
                    </div>

                    <div class="pt-4 flex-1 flex flex-col">
                        <span class="text-[10px] uppercase tracking-[0.22em] text-brand-gold font-semibold">${escapeHtml(categoryLabel)}</span>
                        <h3 class="font-editorial text-2xl text-brand-ink mt-1 leading-snug group-hover:text-brand-gold transition-colors">
                            ${escapeHtml(product.name)}
                        </h3>
                        <p class="text-base font-semibold text-brand-ink mt-2">${formatCurrency(price)}</p>
                        <p class="text-xs text-[#78716C] mt-0.5">
                            ${installments}x de ${formatCurrency(installmentValue)} sem juros
                        </p>
                    </div>
                </article>
            `;
        })
        .join("");

    grid.querySelectorAll("[data-product-slug]").forEach((card) => {
        card.addEventListener("click", () => {
            openProductDetailModal(card.dataset.productSlug);
        });
    });
}

async function fetchCatalogProducts() {
    const grid = document.getElementById("productsGrid");
    const countLabel = document.getElementById("catalogResultCount");
    countLabel.textContent = "Atualizando vitrine...";
    try {
        const products = await BeGlowingAPI.getProducts({
            category: appState.selectedCategory || undefined,
            search: appState.searchQuery.trim() || undefined,
        });
        appState.products = products;
        renderProducts(products);
    } catch (error) {
        grid.innerHTML = "";
        countLabel.textContent = "Erro ao carregar catálogo";
        showToast(error.message, "error");
    }
}

async function openProductDetailModal(slug) {
    try {
        const product = await BeGlowingAPI.getProductBySlug(slug);
        appState.activeModalProduct = product;
        populateProductModal(product);
        document.getElementById("productModalBackdrop").classList.remove("hidden");
        refreshIcons();
    } catch (error) {
        showToast(error.message, "error");
    }
}

function populateProductModal(product) {
    const price = Number(product.price);
    const installments = product.installments_count || 3;
    const installmentValue = price / installments;

    const imageEl = document.getElementById("modalProductImage");
    delete imageEl.dataset.fallbackApplied;
    imageEl.onerror = () => window.handleEditorialImageError(imageEl, product.category);
    imageEl.src = BeGlowingAPI.resolveMediaUrl(product.image_url);
    imageEl.alt = product.name;

    document.getElementById("modalProductCategory").textContent =
        CATEGORY_LABELS[product.category] || product.category;
    document.getElementById("modalProductName").textContent = product.name;
    document.getElementById("modalProductPrice").textContent = formatCurrency(price);
    document.getElementById("modalProductInstallments").textContent =
        `ou em até ${installments}x de ${formatCurrency(installmentValue)} sem juros`;
    document.getElementById("modalProductMaterial").textContent = product.material_details;
    document.getElementById("modalProductWarranty").textContent = product.warranty_info;

    const badgeEl = document.getElementById("modalProductBadge");
    const stockEl = document.getElementById("modalProductStock");
    const addBtn = document.getElementById("modalAddToCartBtn");

    if (product.stock_quantity === 1) {
        badgeEl.textContent = "Última peça";
        badgeEl.classList.remove("hidden");
        stockEl.textContent = "Apenas 1 unidade disponível em estoque.";
        addBtn.disabled = false;
        addBtn.classList.remove("opacity-50", "cursor-not-allowed");
    } else if (product.stock_quantity === 0) {
        badgeEl.textContent = "Esgotado";
        badgeEl.classList.remove("hidden");
        stockEl.textContent = "Peça indisponível no momento.";
        addBtn.disabled = true;
        addBtn.classList.add("opacity-50", "cursor-not-allowed");
    } else {
        badgeEl.classList.add("hidden");
        stockEl.textContent = `${product.stock_quantity} unidades disponíveis para envio imediato.`;
        addBtn.disabled = false;
        addBtn.classList.remove("opacity-50", "cursor-not-allowed");
    }

    const relatedSection = document.getElementById("modalRelatedSection");
    const relatedGrid = document.getElementById("modalRelatedGrid");
    const related = Array.isArray(product.related_products) ? product.related_products : [];
    if (related.length === 0) {
        relatedSection.classList.add("hidden");
        relatedGrid.innerHTML = "";
        return;
    }

    relatedSection.classList.remove("hidden");
    relatedGrid.innerHTML = related
        .map(
            (item) => `
            <button
                type="button"
                data-related-slug="${escapeHtml(item.slug)}"
                class="text-left group"
            >
                <div class="product-media-frame rounded-xl border border-brand-subtle">
                    <img
                        src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(item.image_url))}"
                        alt="${escapeHtml(item.name)}"
                        onerror="handleEditorialImageError(this, '${escapeHtml(item.category)}')"
                        class="product-img-primary"
                    >
                </div>
                <p class="font-editorial text-lg text-brand-ink mt-2 leading-tight group-hover:text-brand-gold transition-colors">${escapeHtml(item.name)}</p>
                <p class="text-xs font-semibold text-[#57534E] mt-0.5">${formatCurrency(item.price)}</p>
            </button>
        `
        )
        .join("");

    relatedGrid.querySelectorAll("[data-related-slug]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openProductDetailModal(btn.dataset.relatedSlug);
        });
    });
}

function closeProductDetailModal() {
    document.getElementById("productModalBackdrop").classList.add("hidden");
    appState.activeModalProduct = null;
}

function renderMakeupServices(services) {
    const grid = document.getElementById("makeupServicesGrid");
    const select = document.getElementById("bookingServiceSelect");

    if (services.length === 0) {
        grid.innerHTML =
            '<p class="col-span-full text-sm text-[#57534E]">Nenhum serviço de maquiagem disponível no momento.</p>';
        select.innerHTML = '<option value="">Sem serviços ativos</option>';
        return;
    }

    grid.innerHTML = services
        .map((service) => {
            const occasion = OCCASION_LABELS[service.occasion_tag] || service.occasion_tag;
            return `
                <article class="service-card bg-white rounded-2xl border border-brand-subtle overflow-hidden flex flex-col shadow-xs">
                    <div class="service-media-frame">
                        <img
                            src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(service.image_url))}"
                            alt="${escapeHtml(service.name)}"
                            onerror="handleEditorialImageError(this, '${escapeHtml(service.occasion_tag)}')"
                        >
                        <span class="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/95 text-brand-ink text-[11px] font-semibold uppercase tracking-wider">
                            ${escapeHtml(occasion)}
                        </span>
                    </div>
                    <div class="p-5 flex-1 flex flex-col">
                        <div class="flex items-center justify-between gap-2 text-xs text-[#78716C]">
                            <span class="inline-flex items-center gap-1">
                                <i data-lucide="clock" class="w-3.5 h-3.5 text-brand-gold"></i>
                                ${service.duration_minutes} min
                            </span>
                            ${
                                service.includes_lashes
                                    ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-brand-subtle text-[#A6823E] font-medium">Cílios inclusos</span>'
                                    : ""
                            }
                        </div>
                        <h3 class="font-editorial text-3xl text-brand-ink mt-2.5">${escapeHtml(service.name)}</h3>
                        <p class="text-xs sm:text-sm text-[#57534E] mt-2.5 leading-relaxed flex-1 whitespace-pre-line">${escapeHtml(service.description)}</p>
                        <div class="mt-5 pt-4 border-t border-brand-subtle flex items-center justify-between gap-3">
                            <span class="font-editorial text-2xl font-semibold text-brand-ink">${formatCurrency(service.price)}</span>
                            <button
                                type="button"
                                data-select-service="${service.id}"
                                class="btn-primary px-4 py-2 rounded-full text-xs font-medium tracking-wide"
                            >
                                Selecionar para Agendar
                            </button>
                        </div>
                    </div>
                </article>
            `;
        })
        .join("");

    select.innerHTML = services
        .map(
            (service) =>
                `<option value="${service.id}">${escapeHtml(service.name)} — ${formatCurrency(service.price)} (${service.duration_minutes} min)</option>`
        )
        .join("");

    grid.querySelectorAll("[data-select-service]").forEach((btn) => {
        btn.addEventListener("click", () => {
            select.value = btn.dataset.selectService;
            loadAvailableSlots();
            document.getElementById("bookingSectionCard").scrollIntoView({
                behavior: "smooth",
                block: "start",
            });
        });
    });

    refreshIcons();
}

function renderCrossSellProducts(products) {
    const grid = document.getElementById("crossSellGrid");
    if (products.length === 0) {
        grid.innerHTML =
            '<p class="col-span-full text-xs text-[#78716C]">Nenhuma sugestão de joia cadastrada para o estúdio no momento.</p>';
        return;
    }

    grid.innerHTML = products
        .map((product) => {
            const isSelected = appState.selectedCrossSellIds.has(product.id);
            return `
                <button
                    type="button"
                    data-cross-sell-id="${product.id}"
                    class="cross-sell-card ${isSelected ? "selected" : ""} text-left rounded-2xl p-3 flex items-center gap-3.5"
                >
                    <img
                        src="${escapeHtml(BeGlowingAPI.resolveMediaUrl(product.image_url))}"
                        alt="${escapeHtml(product.name)}"
                        onerror="handleEditorialImageError(this, '${escapeHtml(product.category)}')"
                        class="w-16 h-20 rounded-xl object-cover bg-[#EFE9E3] shrink-0"
                    >
                    <div class="flex-1 min-w-0">
                        <p class="font-editorial text-lg text-brand-ink leading-tight truncate">${escapeHtml(product.name)}</p>
                        <p class="text-xs font-semibold text-brand-gold mt-1">${formatCurrency(product.price)}</p>
                        <span class="mt-2 inline-flex items-center gap-1 text-[11px] font-medium ${isSelected ? "text-brand-ink" : "text-[#78716C]"}">
                            <i data-lucide="${isSelected ? "check-circle-2" : "plus-circle"}" class="w-3.5 h-3.5 ${isSelected ? "text-brand-gold" : ""}"></i>
                            ${isSelected ? "Selecionada" : "Experimentar no dia"}
                        </span>
                    </div>
                </button>
            `;
        })
        .join("");

    grid.querySelectorAll("[data-cross-sell-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const productId = Number(btn.dataset.crossSellId);
            if (appState.selectedCrossSellIds.has(productId)) {
                appState.selectedCrossSellIds.delete(productId);
            } else {
                appState.selectedCrossSellIds.add(productId);
            }
            updateCrossSellSelectionBadge();
            renderCrossSellProducts(appState.crossSellProducts);
        });
    });

    updateCrossSellSelectionBadge();
    refreshIcons();
}

function updateCrossSellSelectionBadge() {
    const count = appState.selectedCrossSellIds.size;
    const badge = document.getElementById("crossSellSelectedCount");
    badge.textContent =
        count === 1 ? "1 peça selecionada" : `${count} peças selecionadas`;
}

async function loadAvailableSlots() {
    const serviceId = Number(document.getElementById("bookingServiceSelect").value);
    const targetDate = document.getElementById("bookingDateInput").value;
    const container = document.getElementById("bookingSlotsContainer");
    const hint = document.getElementById("bookingSlotsHint");

    appState.selectedSlot = "";

    if (!serviceId || !targetDate) {
        container.innerHTML = "";
        hint.textContent = "Selecione serviço e data";
        return;
    }

    hint.textContent = "Consultando agenda...";
    container.innerHTML =
        '<p class="col-span-full text-xs text-[#78716C] py-2">Buscando horários livres...</p>';

    try {
        const data = await BeGlowingAPI.getAvailableSlots(targetDate, serviceId);
        const slots = Array.isArray(data.available_slots) ? data.available_slots : [];
        if (slots.length === 0) {
            hint.textContent = "Agenda lotada nesta data";
            container.innerHTML =
                '<p class="col-span-full text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">Não há horários livres para esta data. Experimente outro dia.</p>';
            return;
        }

        hint.textContent = `${slots.length} horários livres (${data.duration_minutes} min)`;
        container.innerHTML = slots
            .map(
                (slot) => `
                <button
                    type="button"
                    data-slot-value="${escapeHtml(slot)}"
                    class="slot-button py-2.5 px-3 rounded-xl text-xs font-semibold tracking-wide"
                >
                    ${escapeHtml(slot)}
                </button>
            `
            )
            .join("");

        container.querySelectorAll("[data-slot-value]").forEach((btn) => {
            btn.addEventListener("click", () => {
                appState.selectedSlot = btn.dataset.slotValue;
                container.querySelectorAll(".slot-button").forEach((el) => {
                    el.classList.toggle("selected", el.dataset.slotValue === appState.selectedSlot);
                });
            });
        });
    } catch (error) {
        hint.textContent = "Erro ao consultar horários";
        container.innerHTML = `<p class="col-span-full text-xs text-red-700">${escapeHtml(error.message)}</p>`;
    }
}

function toggleAddressVisibility() {
    const domicilioRadio = document.getElementById("bookingLocationDomicilio");
    const wrapper = document.getElementById("bookingAddressWrapper");
    const studioAddressBox = document.getElementById("bookingStudioAddressBox");
    const addressInput = document.getElementById("bookingClientAddress");
    const isDomicilio = domicilioRadio.checked;
    wrapper.classList.toggle("hidden", !isDomicilio);
    studioAddressBox.classList.toggle("hidden", isDomicilio);
    addressInput.required = isDomicilio;
    if (!isDomicilio) {
        addressInput.value = "";
    }
}

async function handleBookingSubmit(event) {
    event.preventDefault();
    const errorBox = document.getElementById("bookingError");
    const submitBtn = document.getElementById("bookingSubmitBtn");
    errorBox.classList.add("hidden");

    const serviceId = Number(document.getElementById("bookingServiceSelect").value);
    const appointmentDate = document.getElementById("bookingDateInput").value;
    const locationType = document.getElementById("bookingLocationDomicilio").checked
        ? "domicilio"
        : "studio";
    const clientAddress = document.getElementById("bookingClientAddress").value.trim();
    const clientName = document.getElementById("bookingClientName").value.trim();
    const clientWhatsapp = document.getElementById("bookingClientWhatsapp").value.trim();
    const notes = document.getElementById("bookingNotes").value.trim();

    if (!appState.selectedSlot) {
        errorBox.textContent = "Por favor, selecione um dos horários disponíveis antes de confirmar.";
        errorBox.classList.remove("hidden");
        return;
    }

    if (locationType === "domicilio" && !clientAddress) {
        errorBox.textContent = "Informe o endereço completo para atendimento a domicílio.";
        errorBox.classList.remove("hidden");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.classList.add("opacity-70");

    try {
        const result = await BeGlowingAPI.createMakeupAppointment({
            service_id: serviceId,
            client_name: clientName,
            client_whatsapp: clientWhatsapp,
            appointment_date: appointmentDate,
            start_time: appState.selectedSlot,
            location_type: locationType,
            client_address: locationType === "domicilio" ? clientAddress : null,
            notes: notes || null,
            interested_product_ids: Array.from(appState.selectedCrossSellIds),
        });

        openBookingSuccessModal(result);
        document.getElementById("bookingForm").reset();
        document.getElementById("bookingServiceSelect").value = String(serviceId);
        document.getElementById("bookingDateInput").value = appointmentDate;
        document.getElementById("bookingLocationStudio").checked = true;
        toggleAddressVisibility();
        appState.selectedCrossSellIds.clear();
        renderCrossSellProducts(appState.crossSellProducts);
        loadAvailableSlots();
    } catch (error) {
        errorBox.textContent = error.message;
        errorBox.classList.remove("hidden");
    } finally {
        submitBtn.disabled = false;
        submitBtn.classList.remove("opacity-70");
    }
}

function openBookingSuccessModal(booking) {
    const summaryEl = document.getElementById("bookingModalSummary");
    const whatsappLink = document.getElementById("bookingModalWhatsappLink");
    const locationText =
        booking.location_type === "studio"
            ? "No Glam Beauty Studio"
            : `A Domicílio (${booking.client_address || ""})`;
    const jewelryList = Array.isArray(booking.interested_products)
        ? booking.interested_products
        : [];

    summaryEl.innerHTML = `
        <p><span class="font-semibold text-brand-ink">Cliente:</span> ${escapeHtml(booking.client_name)}</p>
        <p><span class="font-semibold text-brand-ink">Serviço:</span> ${escapeHtml(booking.service_name)}</p>
        <p><span class="font-semibold text-brand-ink">Data e Horário:</span> ${formatDateBR(booking.appointment_date)} · ${escapeHtml(booking.start_time)} às ${escapeHtml(booking.end_time)}</p>
        <p><span class="font-semibold text-brand-ink">Local:</span> ${escapeHtml(locationText)}</p>
        ${
            booking.location_type === "studio"
                ? `<p class="text-xs text-[#57534E]"><span class="font-semibold text-brand-ink">Endereço:</span> ${escapeHtml(STUDIO_ADDRESS)}</p>`
                : `<div class="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 leading-relaxed">
                    <strong>Lembrete — Taxa de Deslocamento:</strong> O valor de R$ 30,00 a R$ 50,00 (conforme o bairro, ou isenta acima de 4 pessoas no mesmo atendimento) será confirmado diretamente pelo WhatsApp.
                </div>`
        }
        ${
            jewelryList.length > 0
                ? `<div class="pt-2 border-t border-brand-subtle">
                    <p class="font-semibold text-brand-ink text-xs uppercase tracking-wider mb-1">Joias reservadas para experimentar</p>
                    <ul class="space-y-1 text-xs">
                        ${jewelryList.map((item) => `<li>• ${escapeHtml(item.name)} (${formatCurrency(item.price)})</li>`).join("")}
                    </ul>
                </div>`
                : ""
        }
    `;

    whatsappLink.href = buildWhatsappUrl(booking.whatsapp_message);
    document.getElementById("bookingModalBackdrop").classList.remove("hidden");
    refreshIcons();
}

function closeBookingSuccessModal() {
    document.getElementById("bookingModalBackdrop").classList.add("hidden");
}

async function handleCustomOrderSubmit(event) {
    event.preventDefault();
    const errorBox = document.getElementById("customOrderError");
    const submitBtn = document.getElementById("customOrderSubmitBtn");
    const successBox = document.getElementById("customOrderSuccessBox");
    const successSummary = document.getElementById("customOrderSuccessSummary");
    const whatsappLink = document.getElementById("customOrderWhatsappLink");

    errorBox.classList.add("hidden");
    submitBtn.disabled = true;
    submitBtn.classList.add("opacity-70");

    const desiredDateValue = document.getElementById("customDesiredDate").value;

    try {
        const result = await BeGlowingAPI.createCustomOrder({
            client_name: document.getElementById("customClientName").value.trim(),
            client_whatsapp: document.getElementById("customClientWhatsapp").value.trim(),
            jewelry_type: document.getElementById("customJewelryType").value.trim(),
            material: document.getElementById("customMaterial").value,
            engraving_or_details: document.getElementById("customEngravingDetails").value.trim(),
            desired_date: desiredDateValue || null,
        });

        successSummary.textContent = result.whatsapp_message;
        whatsappLink.href = buildWhatsappUrl(result.whatsapp_message);
        successBox.classList.remove("hidden");
        document.getElementById("customOrderForm").reset();
        showToast("Pedido sob encomenda registrado!", "success");
        refreshIcons();
    } catch (error) {
        errorBox.textContent = error.message;
        errorBox.classList.remove("hidden");
    } finally {
        submitBtn.disabled = false;
        submitBtn.classList.remove("opacity-70");
    }
}

function syncSearchInputs(value) {
    appState.searchQuery = value;
    const catalogInput = document.getElementById("catalogSearchInput");
    const headerInput = document.getElementById("headerSearchInput");
    const clearBtn = document.getElementById("catalogSearchClear");
    if (catalogInput.value !== value) {
        catalogInput.value = value;
    }
    if (headerInput.value !== value) {
        headerInput.value = value;
    }
    clearBtn.classList.toggle("hidden", !value.trim());
    clearTimeout(appState.searchDebounceTimer);
    appState.searchDebounceTimer = setTimeout(() => {
        fetchCatalogProducts();
    }, 260);
}

function bindEvents() {
    document.getElementById("headerSearchToggle").addEventListener("click", () => {
        const bar = document.getElementById("headerSearchBar");
        bar.classList.toggle("hidden");
        if (!bar.classList.contains("hidden")) {
            document.getElementById("headerSearchInput").focus();
        }
    });

    document.getElementById("headerSearchInput").addEventListener("input", (event) => {
        syncSearchInputs(event.target.value);
    });

    document.getElementById("headerSearchInput").addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            document.getElementById("joias").scrollIntoView({ behavior: "smooth" });
        }
    });

    document.getElementById("mobileMenuToggle").addEventListener("click", () => {
        document.getElementById("mobileMenuPanel").classList.toggle("hidden");
    });

    document.querySelectorAll("#mobileMenuPanel a").forEach((link) => {
        link.addEventListener("click", () => {
            document.getElementById("mobileMenuPanel").classList.add("hidden");
        });
    });

    document.getElementById("catalogSearchInput").addEventListener("input", (event) => {
        syncSearchInputs(event.target.value);
    });

    document.getElementById("catalogSearchClear").addEventListener("click", () => {
        syncSearchInputs("");
    });

    document.getElementById("categoryFilters").querySelectorAll("[data-category]").forEach((btn) => {
        btn.addEventListener("click", () => {
            appState.selectedCategory = btn.dataset.category || "";
            document.querySelectorAll("#categoryFilters .category-pill").forEach((pill) => {
                pill.classList.toggle("active", pill === btn);
            });
            fetchCatalogProducts();
        });
    });

    document.getElementById("resetFiltersBtn").addEventListener("click", () => {
        appState.selectedCategory = "";
        document.querySelectorAll("#categoryFilters .category-pill").forEach((pill) => {
            pill.classList.toggle("active", pill.dataset.category === "");
        });
        syncSearchInputs("");
    });

    document.getElementById("productModalClose").addEventListener("click", closeProductDetailModal);
    document.getElementById("productModalBackdrop").addEventListener("click", (event) => {
        if (event.target.id === "productModalBackdrop") {
            closeProductDetailModal();
        }
    });

    document.getElementById("modalAddToCartBtn").addEventListener("click", () => {
        if (appState.activeModalProduct) {
            addToCart(appState.activeModalProduct);
            closeProductDetailModal();
            openCartDrawer();
        }
    });

    document.getElementById("cartOpenBtn").addEventListener("click", openCartDrawer);
    document.getElementById("cartCloseBtn").addEventListener("click", closeCartDrawer);
    document.getElementById("cartDrawerBackdrop").addEventListener("click", (event) => {
        if (event.target.id === "cartDrawerBackdrop") {
            closeCartDrawer();
        }
    });
    document
        .getElementById("cartCheckoutWhatsappBtn")
        .addEventListener("click", checkoutCartViaWhatsapp);

    document.getElementById("customOrderForm").addEventListener("submit", handleCustomOrderSubmit);
    document.getElementById("customOrderResetBtn").addEventListener("click", () => {
        document.getElementById("customOrderSuccessBox").classList.add("hidden");
        document.getElementById("customClientName").focus();
    });

    document.getElementById("bookingServiceSelect").addEventListener("change", loadAvailableSlots);
    document.getElementById("bookingDateInput").addEventListener("change", loadAvailableSlots);
    document.getElementById("bookingLocationStudio").addEventListener("change", toggleAddressVisibility);
    document.getElementById("bookingLocationDomicilio").addEventListener("change", toggleAddressVisibility);
    document.getElementById("bookingForm").addEventListener("submit", handleBookingSubmit);

    document.getElementById("bookingModalClose").addEventListener("click", closeBookingSuccessModal);
    document.getElementById("bookingModalDoneBtn").addEventListener("click", closeBookingSuccessModal);
    document.getElementById("bookingModalBackdrop").addEventListener("click", (event) => {
        if (event.target.id === "bookingModalBackdrop") {
            closeBookingSuccessModal();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeProductDetailModal();
            closeBookingSuccessModal();
            closeCartDrawer();
        }
    });
}

function setStorefrontColdStartNotice(visible) {
    const noticeId = "storefrontColdStartNotice";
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

async function initializeStorefront() {
    BeGlowingAPI.setColdStartHandlers({
        onSlow: () => setStorefrontColdStartNotice(true),
        onReady: () => setStorefrontColdStartNotice(false),
    });
    bindEvents();
    renderCart();
    refreshIcons();

    const todayIso = getTodayIsoDate();
    const bookingDateInput = document.getElementById("bookingDateInput");
    const customDesiredDate = document.getElementById("customDesiredDate");
    bookingDateInput.min = todayIso;
    bookingDateInput.value = todayIso;
    customDesiredDate.min = todayIso;

    const [productsResult, servicesResult, crossSellResult, settingsResult] = await Promise.allSettled([
        BeGlowingAPI.getProducts(),
        BeGlowingAPI.getMakeupServices(),
        BeGlowingAPI.getProducts({ cross_sell_only: true }),
        BeGlowingAPI.getSiteSettings(),
    ]);

    if (settingsResult.status === "fulfilled" && settingsResult.value && settingsResult.value.hero_image_url) {
        const heroSection = document.getElementById("heroSection");
        if (heroSection) {
            const resolvedHero = BeGlowingAPI.resolveMediaUrl(settingsResult.value.hero_image_url);
            heroSection.style.backgroundImage = `url("${resolvedHero}")`;
        }
    }

    if (productsResult.status === "fulfilled") {
        appState.products = productsResult.value;
        renderProducts(productsResult.value);
    } else {
        document.getElementById("catalogResultCount").textContent = "Falha ao carregar catálogo";
        showToast(productsResult.reason.message, "error");
    }

    if (servicesResult.status === "fulfilled") {
        appState.makeupServices = servicesResult.value;
        renderMakeupServices(servicesResult.value);
        if (servicesResult.value.length > 0) {
            await loadAvailableSlots();
        }
    } else {
        showToast(servicesResult.reason.message, "error");
    }

    if (crossSellResult.status === "fulfilled") {
        appState.crossSellProducts = crossSellResult.value;
        renderCrossSellProducts(crossSellResult.value);
    } else {
        showToast(crossSellResult.reason.message, "error");
    }
}

document.addEventListener("DOMContentLoaded", initializeStorefront);
