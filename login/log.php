<?php
// Authentication: signup, login, logout, current session, Google sign-in.
require __DIR__ . '/../includes/db.php';

$conn = db();
$action = $_GET['action'] ?? '';
$googleClientId = '806604541752-44gnt106dvk8936vcr4r32nlj3rcidf8.apps.googleusercontent.com';

// Read-only actions are GET; everything that changes state needs a JSON POST.
$data = in_array($action, ['session', 'google-csrf'], true) ? [] : read_json();

function verifyGoogleCredential($credential, $clientId) {
    if (!is_string($credential) || $credential === '' || !function_exists('curl_init')) return null;
    $curl = curl_init('https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($credential));
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($body === false || $status !== 200) return null;
    $claims = json_decode($body, true);
    if (!is_array($claims)
        || ($claims['aud'] ?? '') !== $clientId
        || !in_array(($claims['iss'] ?? ''), ['accounts.google.com', 'https://accounts.google.com'], true)
        || (int)($claims['exp'] ?? 0) <= time()
        || ($claims['email_verified'] ?? '') !== 'true'
        || empty($claims['email'])) return null;
    return $claims;
}

function start_user_session($id) {
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$id;
}

switch ($action) {
    case 'google-csrf':
        if (empty($_SESSION['google_csrf'])) $_SESSION['google_csrf'] = bin2hex(random_bytes(32));
        json_out(['csrf' => $_SESSION['google_csrf']]);

    case 'google':
        $csrf = (string)($data['csrf'] ?? '');
        if (empty($_SESSION['google_csrf']) || !hash_equals($_SESSION['google_csrf'], $csrf)) {
            fail('انتهت صلاحية الطلب. حدّث الصفحة وحاول تاني.', 403);
        }
        $claims = verifyGoogleCredential($data['credential'] ?? '', $googleClientId);
        if (!$claims) fail('تعذر التحقق من حساب Google.', 401);
        $email = strtolower($claims['email']);
        $stmt = $conn->prepare('SELECT id, username FROM clients WHERE email = ?');
        $stmt->bind_param('s', $email);
        $stmt->execute();
        $user = $stmt->get_result()->fetch_assoc();
        if (!$user) {
            $name = trim((string)($claims['name'] ?? '')) ?: (strstr($email, '@', true) ?: 'Google User');
            $password = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
            $insert = $conn->prepare('INSERT INTO clients (username, email, password) VALUES (?, ?, ?)');
            $insert->bind_param('sss', $name, $email, $password);
            if (!$insert->execute()) fail('تعذر إنشاء الحساب.', 500);
            $user = ['id' => $conn->insert_id, 'username' => $name];
        }
        start_user_session($user['id']);
        unset($_SESSION['google_csrf']);
        json_out(['status' => 'success', 'username' => $user['username']]);

    case 'session':
        $user = current_user();
        json_out($user
            ? ['authenticated' => true, 'user' => ['name' => $user['username'], 'is_admin' => (bool)$user['is_admin']]]
            : ['authenticated' => false]);

    case 'logout':
        unset($_SESSION['user_id']);
        session_regenerate_id(true);
        json_out(['status' => 'success']);

    case 'signup':
        $name = trim((string)($data['name'] ?? ''));
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $pass = (string)($data['pass'] ?? '');
        if ($name === '' || mb_strlen($name) > 100) fail('الاسم مطلوب');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254) fail('البريد الإلكتروني غير صحيح');
        if (strlen($pass) < 8) fail('كلمة المرور لازم تكون 8 أحرف على الأقل');

        $check = $conn->prepare('SELECT id FROM clients WHERE email = ?');
        $check->bind_param('s', $email);
        $check->execute();
        if ($check->get_result()->num_rows > 0) fail('الإيميل مسجل مسبقاً');

        $hash = password_hash($pass, PASSWORD_DEFAULT);
        $stmt = $conn->prepare('INSERT INTO clients (username, email, password) VALUES (?, ?, ?)');
        $stmt->bind_param('sss', $name, $email, $hash);
        if (!$stmt->execute()) fail('خطأ في التسجيل', 500);
        json_out(['status' => 'success', 'message' => 'تم إنشاء الحساب']);

    case 'login':
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $pass = (string)($data['pass'] ?? '');
        $stmt = $conn->prepare('SELECT id, username, password FROM clients WHERE email = ?');
        $stmt->bind_param('s', $email);
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        // Same message for unknown email and wrong password, so emails can't be probed
        if (!$row || !password_verify($pass, $row['password'])) fail('الإيميل أو كلمة المرور غير صحيحة', 401);
        start_user_session($row['id']);
        json_out(['status' => 'success', 'username' => $row['username']]);
}

fail('Unknown action');
