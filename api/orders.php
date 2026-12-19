<?php
// Orders and checkout.
// GET            -> admin: all orders; customer: own orders
// POST (JSON)    -> checkout: turns the session cart into an order {name, phone, address}
require __DIR__ . '/../includes/db.php';

$user = require_login();
$conn = db();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $sql = 'SELECT o.id, o.customer_name, o.phone, o.address, o.total, o.status, o.created_at, c.email,
                   GROUP_CONCAT(CONCAT(i.product_name, \' × \', i.quantity) SEPARATOR \'، \') AS items
            FROM orders o
            JOIN clients c ON c.id = o.user_id
            LEFT JOIN order_items i ON i.order_id = o.id';
    if ($user['is_admin']) {
        $stmt = $conn->prepare("$sql GROUP BY o.id ORDER BY o.id DESC");
    } else {
        $stmt = $conn->prepare("$sql WHERE o.user_id = ? GROUP BY o.id ORDER BY o.id DESC");
        $stmt->bind_param('i', $user['id']);
    }
    $stmt->execute();
    json_out(['status' => 'success', 'orders' => $stmt->get_result()->fetch_all(MYSQLI_ASSOC)]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);

$data = read_json();
$name = trim((string)($data['name'] ?? ''));
$phone = trim((string)($data['phone'] ?? ''));
$address = trim((string)($data['address'] ?? ''));

if ($name === '' || mb_strlen($name) > 100) fail('الاسم مطلوب');
if (!preg_match('/^\+?[0-9]{8,15}$/', $phone)) fail('رقم الموبايل غير صحيح');
if (mb_strlen($address) < 5 || mb_strlen($address) > 255) fail('العنوان مطلوب (5 أحرف على الأقل)');

$cart = $_SESSION['cart'] ?? [];
if (!$cart) fail('السلّة فاضية');

// Prices always come from the database, never from the browser.
$ids = array_map('intval', array_keys($cart));
$placeholders = implode(',', array_fill(0, count($ids), '?'));
$stmt = $conn->prepare("SELECT id, name, price FROM products WHERE id IN ($placeholders)");
$stmt->bind_param(str_repeat('i', count($ids)), ...$ids);
$stmt->execute();
$products = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
if (!$products) fail('المنتجات في السلّة لم تعد متاحة');

$total = 0;
foreach ($products as $p) $total += (float)$p['price'] * (int)$cart[$p['id']];

$conn->begin_transaction();
$order = $conn->prepare('INSERT INTO orders (user_id, customer_name, phone, address, total) VALUES (?, ?, ?, ?, ?)');
$order->bind_param('isssd', $user['id'], $name, $phone, $address, $total);
$ok = $order->execute();
$orderId = $conn->insert_id;

$item = $conn->prepare('INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)');
foreach ($products as $p) {
    if (!$ok) break;
    $pid = (int)$p['id'];
    $price = (float)$p['price'];
    $qty = (int)$cart[$pid];
    $item->bind_param('iisdi', $orderId, $pid, $p['name'], $price, $qty);
    $ok = $item->execute();
}

if (!$ok) {
    $conn->rollback();
    fail('تعذر حفظ الطلب، حاول تاني', 500);
}
$conn->commit();
$_SESSION['cart'] = [];
json_out(['status' => 'success', 'order_id' => $orderId, 'total' => $total], 201);
