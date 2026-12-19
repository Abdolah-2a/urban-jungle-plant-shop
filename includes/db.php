<?php
// Shared setup for every PHP endpoint: JSON output, session, .env config, MySQL connection, auth helpers.

header('Content-Type: application/json; charset=UTF-8');
ini_set('display_errors', '0');
mysqli_report(MYSQLI_REPORT_OFF);

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
session_start();

function json_out($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function fail($message, $code = 400) {
    json_out(['status' => 'error', 'message' => $message], $code);
}

// Reads the JSON request body. Requiring the JSON content type also blocks
// cross-site HTML form posts (a simple CSRF guard for this project).
function read_json() {
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) fail('Content-Type must be application/json', 415);
    $data = json_decode(file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

function load_env($file) {
    if (!is_file($file) || !is_readable($file)) return;
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) continue;
        [$name, $value] = explode('=', $line, 2);
        $name = trim($name);
        if (!preg_match('/^[A-Z_][A-Z0-9_]*$/i', $name) || getenv($name) !== false) continue;
        $value = trim($value);
        if (strlen($value) >= 2 && ($value[0] === '"' || $value[0] === "'") && substr($value, -1) === $value[0]) {
            $value = substr($value, 1, -1);
        }
        putenv($name . '=' . $value);
    }
}

load_env(dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env');

function db() {
    static $conn = null;
    if ($conn) return $conn;
    $host = getenv('MYSQL_HOST') ?: '127.0.0.1';
    $user = getenv('MYSQL_USER') ?: 'root';
    $pass = getenv('MYSQL_PASSWORD') ?: '';
    $name = getenv('MYSQL_DATABASE') ?: 'Wep_project';
    $ports = array_filter(array_map('intval', explode(',', getenv('MYSQL_PORTS') ?: '3306,3307')), function ($p) {
        return $p >= 1 && $p <= 65535;
    });
    foreach ($ports ?: [3306, 3307] as $port) {
        $try = @new mysqli($host, $user, $pass, $name, $port);
        if (!$try->connect_error) {
            $try->set_charset('utf8mb4');
            return $conn = $try;
        }
    }
    fail('فشل الاتصال بقاعدة البيانات', 503);
}

// Returns ['id', 'username', 'is_admin'] for the logged-in user, or null.
function current_user() {
    if (empty($_SESSION['user_id'])) return null;
    $stmt = db()->prepare('SELECT id, username, is_admin FROM clients WHERE id = ?');
    $stmt->bind_param('i', $_SESSION['user_id']);
    $stmt->execute();
    $user = $stmt->get_result()->fetch_assoc();
    if (!$user) unset($_SESSION['user_id']);
    return $user ?: null;
}

function require_login() {
    $user = current_user();
    if (!$user) fail('سجّل دخولك الأول', 401);
    return $user;
}

function require_admin() {
    $user = require_login();
    if (!$user['is_admin']) fail('الصفحة دي للأدمن بس', 403);
    return $user;
}
