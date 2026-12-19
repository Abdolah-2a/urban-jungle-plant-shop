// Shop page: loads products from PHP, filters them in the browser, and keeps the cart in the PHP session.
document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const grid = $('plantsGrid');
    const filters = $('filters');
    const maxPrice = $('maxPrice');
    const cartPanel = bootstrap.Offcanvas.getOrCreateInstance($('cartPanel'));
    const checkoutModal = bootstrap.Modal.getOrCreateInstance($('checkoutModal'));
    const toast = bootstrap.Toast.getOrCreateInstance($('toast'), { delay: 2200 });

    const LIGHT = { low: 'إضاءة ضعيفة', medium: 'ضوء غير مباشر', bright: 'ساطع غير مباشر', direct: 'شمس مباشرة' };
    const DIFFICULTY = { easy: 'سهلة العناية', medium: 'عناية متوسطة', hard: 'عناية صعبة' };
    const DIFFICULTY_STYLE = {
        easy: 'tw-bg-emerald-400/15 tw-text-emerald-300',
        medium: 'tw-bg-amber-400/15 tw-text-amber-300',
        hard: 'tw-bg-rose-400/15 tw-text-rose-300'
    };

    let products = [];
    let cart = { items: [], total: 0, count: 0 };
    let currentUser = null;

    const money = value => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(value) + ' ج.م';
    // Product text is editable by the admin, so escape it before putting it in HTML
    const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const loginUrl = (next = location.href) => `../login/log.html?next=${encodeURIComponent(next)}`;

    function showToast(text) {
        $('toastBody').textContent = text;
        toast.show();
    }

    async function api(url, method = 'GET', body) {
        const options = { method, credentials: 'same-origin' };
        if (body !== undefined) {
            options.headers = { 'Content-Type': 'application/json' };
            options.body = JSON.stringify(body);
        }
        const response = await fetch(url, options);
        let data = {};
        try { data = await response.json(); } catch (_) { /* non-JSON error page */ }
        if (!response.ok || data.status === 'error') {
            const error = new Error(data.message || 'حصلت مشكلة في الاتصال بالسيرفر.');
            error.status = response.status;
            throw error;
        }
        return data;
    }

    // ---------- user ----------
    async function refreshUser() {
        try {
            const result = await api('../login/log.php?action=session');
            currentUser = result.authenticated ? result.user : null;
        } catch (_) { currentUser = null; }
        const link = document.querySelector('.login-link');
        link.textContent = currentUser ? `خروج (${currentUser.name})` : 'تسجيل الدخول';
        link.href = currentUser ? '#' : loginUrl();
        link.onclick = currentUser ? event => {
            event.preventDefault();
            api('../login/log.php?action=logout', 'POST', {}).finally(() => location.reload());
        } : null;
        $('adminItem').classList.toggle('d-none', !currentUser?.is_admin);
    }

    // ---------- catalog ----------
    function renderPlants(list) {
        $('resultCount').textContent = `${list.length} من ${products.length} نبتة`;
        if (!list.length) {
            grid.innerHTML = '<div class="col-12"><div class="tw-rounded-2xl tw-border tw-border-dashed tw-border-white/15 tw-p-10 tw-text-center tw-text-slate-400">ملقيناش نباتات مطابقة للفلاتر.</div></div>';
            return;
        }
        grid.innerHTML = list.map(p => `
            <div class="col-sm-6 col-xl-4">
                <article class="tw-group tw-flex tw-h-full tw-flex-col tw-overflow-hidden tw-rounded-2xl tw-border tw-border-white/10 tw-bg-gradient-to-b tw-from-[#172c20] tw-to-[#102017] tw-transition hover:-tw-translate-y-1 hover:tw-border-emerald-300/40 hover:tw-shadow-2xl">
                    <div class="tw-relative tw-grid tw-h-44 tw-place-items-center tw-bg-[#1a3326] tw-text-7xl">
                        <span class="tw-transition group-hover:tw-scale-110" aria-hidden="true">${esc(p.icon)}</span>
                        ${p.pet_safe ? '<span class="tw-absolute tw-top-3 tw-right-3 tw-rounded-full tw-bg-black/40 tw-px-3 tw-py-1 tw-text-xs tw-text-emerald-300">🐾 آمنة للحيوانات</span>' : ''}
                    </div>
                    <div class="tw-flex tw-flex-1 tw-flex-col tw-gap-2 tw-p-4">
                        <div class="tw-flex tw-items-start tw-justify-between tw-gap-2">
                            <h3 class="tw-m-0 tw-text-lg tw-font-bold">${esc(p.name)}</h3>
                            <span class="tw-whitespace-nowrap tw-font-extrabold tw-text-emerald-300">${money(p.price)}</span>
                        </div>
                        <p class="tw-m-0 tw-text-xs tw-text-slate-400" dir="ltr" style="text-align:right">${esc(p.english_name)}</p>
                        <p class="tw-m-0 tw-flex-1 tw-text-sm tw-leading-7 tw-text-slate-300">${esc(p.description)}</p>
                        <div class="tw-flex tw-flex-wrap tw-gap-2 tw-text-xs">
                            <span class="tw-rounded-full tw-bg-sky-400/15 tw-px-2 tw-py-1 tw-text-sky-300">☀ ${LIGHT[p.light] || ''}</span>
                            <span class="tw-rounded-full tw-px-2 tw-py-1 ${DIFFICULTY_STYLE[p.difficulty] || ''}">${DIFFICULTY[p.difficulty] || ''}</span>
                        </div>
                        <button type="button" class="add-btn tw-mt-2 tw-w-full tw-cursor-pointer tw-rounded-xl tw-border-0 tw-bg-emerald-300 tw-py-2 tw-font-bold tw-text-emerald-950 tw-transition hover:tw-bg-emerald-200 disabled:tw-opacity-60" data-id="${p.id}">أضف للسلّة</button>
                    </div>
                </article>
            </div>`).join('');
    }

    function applyFilters() {
        const query = $('search').value.trim().toLowerCase();
        const light = $('light').value;
        const difficulty = $('difficulty').value;
        const max = Number(maxPrice.value);
        const petSafe = $('petSafe').checked;
        $('maxPriceLabel').textContent = money(max);

        const result = products.filter(p =>
            (light === 'all' || p.light === light) &&
            (difficulty === 'all' || p.difficulty === difficulty) &&
            p.price <= max &&
            (!petSafe || p.pet_safe) &&
            (!query || `${p.name} ${p.english_name} ${p.category} ${p.description}`.toLowerCase().includes(query)));

        const sort = $('sort').value;
        if (sort === 'price-asc') result.sort((a, b) => a.price - b.price);
        if (sort === 'price-desc') result.sort((a, b) => b.price - a.price);
        if (sort === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        renderPlants(result);
    }

    async function loadProducts() {
        try {
            products = (await api('../api/products.php')).products;
            const top = Math.max(50, Math.ceil(Math.max(...products.map(p => p.price), 0) / 50) * 50);
            maxPrice.max = top;
            maxPrice.value = top;
            applyFilters();
        } catch (error) {
            grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">تعذر تحميل النباتات: ${esc(error.message)}</div></div>`;
        }
    }

    // ---------- cart (PHP session) ----------
    function renderCart() {
        $('cartCount').textContent = cart.count;
        $('cartTotal').textContent = money(cart.total);
        $('checkoutTotal').textContent = money(cart.total);
        if (!cart.items.length) {
            $('cartItems').innerHTML = '<p class="text-secondary text-center py-5">سلّتك لسه فاضية. اختار نبتتك المفضلة.</p>';
            return;
        }
        $('cartItems').innerHTML = cart.items.map(item => `
            <div class="d-flex align-items-center gap-3 py-3 border-bottom">
                <span class="cart-thumb" aria-hidden="true">${esc(item.icon)}</span>
                <div class="flex-grow-1">
                    <strong>${esc(item.name)}</strong>
                    <div class="small text-secondary">${money(item.price)} للنبتة</div>
                    <div class="d-flex align-items-center gap-2 mt-1">
                        <button type="button" class="btn btn-outline-success qty-btn" data-id="${item.id}" data-qty="${item.quantity - 1}" aria-label="تقليل الكمية">−</button>
                        <span>${item.quantity}</span>
                        <button type="button" class="btn btn-outline-success qty-btn" data-id="${item.id}" data-qty="${item.quantity + 1}" aria-label="زيادة الكمية">+</button>
                    </div>
                </div>
                <strong class="price text-nowrap">${money(item.subtotal)}</strong>
            </div>`).join('');
    }

    async function updateCart(body) {
        try {
            cart = await api('../api/cart.php', 'POST', body);
            renderCart();
            return true;
        } catch (error) {
            showToast(error.message);
            return false;
        }
    }

    grid.addEventListener('click', async event => {
        const button = event.target.closest('.add-btn');
        if (!button) return;
        button.disabled = true;
        if (await updateCart({ action: 'add', product_id: Number(button.dataset.id) })) {
            button.textContent = 'انضافت للسلّة ✓';
            setTimeout(() => { if (button.isConnected) button.textContent = 'أضف للسلّة'; }, 1200);
        }
        button.disabled = false;
    });

    $('cartItems').addEventListener('click', event => {
        const button = event.target.closest('.qty-btn');
        if (button) updateCart({ action: 'set', product_id: Number(button.dataset.id), quantity: Number(button.dataset.qty) });
    });

    $('clearCart').addEventListener('click', () => updateCart({ action: 'clear' }));

    // ---------- checkout ----------
    $('checkoutBtn').addEventListener('click', async () => {
        if (!cart.items.length) { showToast('سلّتك فارغة. أضف نبتة أولًا.'); return; }
        await refreshUser();
        if (!currentUser) { location.href = loginUrl(`${location.pathname}?checkout=1`); return; }
        if (!$('custName').value) $('custName').value = currentUser.name;
        $('checkoutError').classList.add('d-none');
        cartPanel.hide();
        checkoutModal.show();
    });

    $('checkoutForm').addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        form.classList.add('was-validated');
        if (!form.checkValidity()) return;
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            const result = await api('../api/orders.php', 'POST', {
                name: $('custName').value.trim(),
                phone: $('custPhone').value.trim(),
                address: $('custAddress').value.trim()
            });
            checkoutModal.hide();
            form.reset();
            form.classList.remove('was-validated');
            cart = { items: [], total: 0, count: 0 };
            renderCart();
            showToast(`تم تأكيد طلبك رقم #${result.order_id} بإجمالي ${money(result.total)}. شكرًا لاختيارك غُصن!`);
        } catch (error) {
            $('checkoutError').textContent = error.message;
            $('checkoutError').classList.remove('d-none');
        } finally {
            submit.disabled = false;
        }
    });

    // ---------- filters ----------
    filters.addEventListener('input', applyFilters);
    filters.addEventListener('submit', event => event.preventDefault());
    filters.addEventListener('reset', () => setTimeout(() => { maxPrice.value = maxPrice.max; applyFilters(); }));

    // ---------- start ----------
    document.querySelector('.login-link').href = loginUrl();
    Promise.all([refreshUser(), loadProducts(), api('../api/cart.php').then(data => { cart = data; renderCart(); }).catch(() => renderCart())])
        .then(() => {
            if (new URLSearchParams(location.search).get('checkout') === '1') {
                history.replaceState(null, '', location.pathname);
                if (currentUser && cart.items.length) cartPanel.show();
            }
        });
});
