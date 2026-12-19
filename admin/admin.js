// Admin page: product CRUD and order list. The PHP endpoints check is_admin themselves;
// hiding the panel here is only for the user interface.
document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const modal = bootstrap.Modal.getOrCreateInstance($('productModal'));
    const form = $('productForm');
    const FIELDS = ['name', 'english_name', 'description', 'price', 'category', 'icon', 'light', 'difficulty'];
    const LIGHT = { low: 'ضعيفة', medium: 'غير مباشرة', bright: 'ساطعة', direct: 'شمس مباشرة' };
    const DIFFICULTY = { easy: 'سهلة', medium: 'متوسطة', hard: 'صعبة' };
    let products = [];
    let editingId = null;

    const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const money = value => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(value) + ' ج.م';

    async function api(url, method = 'GET', body) {
        const options = { method, credentials: 'same-origin' };
        if (body !== undefined) {
            options.headers = { 'Content-Type': 'application/json' };
            options.body = JSON.stringify(body);
        }
        const response = await fetch(url, options);
        let data = {};
        try { data = await response.json(); } catch (_) {}
        if (!response.ok || data.status === 'error') throw new Error(data.message || 'حصلت مشكلة في الاتصال بالسيرفر.');
        return data;
    }

    function flash(text, type = 'success') {
        $('message').className = `alert alert-${type}`;
        $('message').textContent = text;
        setTimeout(() => $('message').classList.add('d-none'), 3000);
    }

    async function loadProducts() {
        products = (await api('../api/products.php')).products;
        $('categories').innerHTML = [...new Set(products.map(p => p.category))].map(c => `<option value="${esc(c)}">`).join('');
        $('productRows').innerHTML = products.map(p => `
            <tr>
                <td>${p.id}</td><td class="fs-4">${esc(p.icon)}</td>
                <td><strong>${esc(p.name)}</strong><div class="small text-secondary" dir="ltr" style="text-align:right">${esc(p.english_name)}</div></td>
                <td class="text-nowrap">${money(p.price)}</td><td>${LIGHT[p.light]}</td><td>${DIFFICULTY[p.difficulty]}</td>
                <td>${esc(p.category)}</td><td>${p.pet_safe ? '✓' : ''}</td>
                <td class="text-nowrap">
                    <button class="btn btn-sm btn-outline-info" data-edit="${p.id}" type="button">تعديل</button>
                    <button class="btn btn-sm btn-outline-danger" data-delete="${p.id}" type="button">حذف</button>
                </td>
            </tr>`).join('') || '<tr><td colspan="9" class="text-center text-secondary">مفيش منتجات.</td></tr>';
    }

    async function loadOrders() {
        const { orders } = await api('../api/orders.php');
        $('orderRows').innerHTML = orders.map(o => `
            <tr>
                <td>${o.id}</td><td>${esc(o.customer_name)}<div class="small text-secondary">${esc(o.email)}</div></td>
                <td dir="ltr">${esc(o.phone)}</td><td>${esc(o.address)}</td><td class="small">${esc(o.items)}</td>
                <td class="text-nowrap">${money(o.total)}</td><td class="small text-nowrap">${esc(o.created_at)}</td>
            </tr>`).join('') || '<tr><td colspan="7" class="text-center text-secondary">لسه مفيش طلبات.</td></tr>';
    }

    function openForm(product) {
        editingId = product ? product.id : null;
        $('productTitle').textContent = product ? `تعديل: ${product.name}` : 'نبتة جديدة';
        form.reset();
        form.classList.remove('was-validated');
        $('formError').classList.add('d-none');
        if (product) {
            FIELDS.forEach(f => { $(`f-${f}`).value = product[f] ?? ''; });
            $('f-pet_safe').checked = product.pet_safe;
        }
        modal.show();
    }

    $('addBtn').addEventListener('click', () => openForm(null));

    $('productRows').addEventListener('click', async event => {
        const edit = event.target.closest('[data-edit]');
        const del = event.target.closest('[data-delete]');
        if (edit) openForm(products.find(p => p.id === Number(edit.dataset.edit)));
        if (del) {
            const product = products.find(p => p.id === Number(del.dataset.delete));
            if (!confirm(`حذف "${product.name}"؟ الطلبات القديمة هتفضل محفوظة.`)) return;
            try {
                await api(`../api/products.php?id=${product.id}`, 'DELETE', {});
                flash('اتحذفت النبتة.');
                loadProducts();
            } catch (error) { flash(error.message, 'danger'); }
        }
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        form.classList.add('was-validated');
        if (!form.checkValidity()) return;
        const body = Object.fromEntries(FIELDS.map(f => [f, $(`f-${f}`).value.trim()]));
        body.price = Number(body.price);
        body.pet_safe = $('f-pet_safe').checked;
        try {
            if (editingId) await api(`../api/products.php?id=${editingId}`, 'PUT', body);
            else await api('../api/products.php', 'POST', body);
            modal.hide();
            flash(editingId ? 'اتعدلت النبتة.' : 'اتضافت النبتة.');
            loadProducts();
        } catch (error) {
            $('formError').textContent = error.message;
            $('formError').classList.remove('d-none');
        }
    });

    // Only show the panel to admins
    api('../login/log.php?action=session').then(session => {
        if (!session.user?.is_admin) { $('denied').classList.remove('d-none'); return; }
        $('panel').classList.remove('d-none');
        loadProducts().catch(error => flash(error.message, 'danger'));
        loadOrders().catch(error => flash(error.message, 'danger'));
    }).catch(() => $('denied').classList.remove('d-none'));
});
