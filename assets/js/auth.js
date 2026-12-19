const loginBox = document.getElementById('loginBox');
const signupBox = document.getElementById('signupBox');
const message = document.getElementById('authMessage');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');

function returnUrl() {
    const requested = new URLSearchParams(location.search).get('next');
    if (!requested) return new URL('index.html', location.href).href;
    try {
        const target = new URL(requested, location.href);
        const loginPath = new URL('login.html', location.href).pathname;
        if (target.origin === location.origin && target.pathname !== loginPath && !target.pathname.endsWith('/login.html')) return target.href;
    } catch (_) {}
    return new URL('index.html', location.href).href;
}

function setView(view) {
    loginBox.classList.toggle('hidden', view !== 'login');
    signupBox.classList.toggle('hidden', view !== 'signup');
    document.getElementById('googleSignIn').classList.toggle('hidden', view !== 'login');
    message.hidden = true;
}

function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle('error', isError);
    message.hidden = false;
}

async function sendAuth(action, payload) {
    const options = {credentials: 'same-origin'};
    if (payload) {
        options.method = 'POST';
        options.headers = {'Content-Type':'application/json'};
        options.body = JSON.stringify(payload);
    }
    const response = await fetch(`api/auth.php?action=${action}`, options);
    const result = await response.json();
    const successful = action === 'session' ? response.ok : result.status === 'success';
    if (!response.ok || !successful) throw new Error(result.message || 'حصلت مشكلة، حاول مرة تانية.');
    return result;
}

let googleCsrf = '';
async function googleCredential(response) {
    try {
        showMessage('جارٍ التحقق من حساب Google…');
        await sendAuth('google', {credential: response.credential, csrf: googleCsrf});
        window.location.replace(returnUrl());
    } catch (error) { showMessage(error.message, true); }
}

window.googleCredential = googleCredential;
fetch('api/auth.php?action=google-csrf', {credentials:'same-origin'}).then(response => response.json()).then(data => {
    googleCsrf = data.csrf || '';
    const clientId = document.querySelector('meta[name="google-client-id"]').content;
    if (googleCsrf && window.google?.accounts?.id) {
        window.google.accounts.id.initialize({client_id:clientId, callback:googleCredential});
        window.google.accounts.id.renderButton(document.getElementById('googleButton'), {
            type:'standard', theme:'outline', size:'large', shape:'rectangular', text:'signin_with', locale:'en', width:300
        });
    }
}).catch(() => {});

document.querySelectorAll('[data-show]').forEach(button => button.addEventListener('click', () => setView(button.dataset.show)));
document.getElementById('backLink').href = returnUrl();

loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        await sendAuth('login', {
            email: document.getElementById('loginEmail').value.trim(),
            pass: document.getElementById('loginPass').value
        });
        window.location.replace(returnUrl());
    } catch (error) {
        showMessage(error.message, true);
    } finally { button.disabled = false; }
});

signupForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = signupForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        await sendAuth('signup', {
            name: document.getElementById('regName').value.trim(),
            email: document.getElementById('regEmail').value.trim(),
            pass: document.getElementById('regPass').value
        });
        signupForm.reset();
        setView('login');
        showMessage('اتعمل حسابك بنجاح. سجّل دخولك عشان تكمل.');
    } catch (error) {
        showMessage(error.message, true);
    } finally { button.disabled = false; }
});

sendAuth('session').then(data => {
    if (data.authenticated) window.location.replace(returnUrl());
}).catch(() => {});
