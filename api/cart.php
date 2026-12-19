<?php
// Session-based shopping cart. The cart lives in $_SESSION['cart'] as [product_id => quantity].
// GET                                         -> current cart with product details and total
// POST {action: add|set|remove|clear, product_id, quantity} -> change the cart, returns the new cart
require __DIR__ . '/../includes/db.php';

const MAX_QTY = 99;

function cart_summary() {
    $cart = $_SESSION['cart'] ?? [];
    $items = [];
    $total = 0;
    $count = 0;
    if ($cart) {
        $ids = array_map('intval', array_keys($cart));
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = db()->prepare("SELECT id, name, price, icon FROM products WHERE id IN ($placeholders)");
        $stmt->bind_param(str_repeat('i', count($ids)), ...$ids);
        $stmt->execute();
        foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
            $qty = (int)$cart[$row['id']];
            $price = (float)$row['price'];
            $items[] = ['id' => (int)$row['id'], 'name' => $row['name'], 'icon' => $row['icon'], 'price' => $price, 'quantity' => $qty, 'subtotal' => $price * $qty];
            $total += $price * $qty;
            $count += $qty;
        }
        // Forget products that were deleted by the admin
        $_SESSION['cart'] = array_intersect_key($cart, array_flip(array_column($items, 'id')));
    }
    return ['status' => 'success', 'items' => $items, 'total' => $total, 'count' => $count];
}

function product_exists($id) {
    $stmt = db()->prepare('SELECT 1 FROM products WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    return (bool)$stmt->get_result()->fetch_row();
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') json_out(cart_summary());
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);

$data = read_json();
$action = $data['action'] ?? '';
$id = (int)($data['product_id'] ?? 0);
$qty = (int)($data['quantity'] ?? 1);
$_SESSION['cart'] = $_SESSION['cart'] ?? [];

switch ($action) {
    case 'add':
        if (!product_exists($id)) fail('النبتة غير موجودة', 404);
        $_SESSION['cart'][$id] = min(MAX_QTY, ($_SESSION['cart'][$id] ?? 0) + max(1, $qty));
        break;
    case 'set':
        if ($qty <= 0) { unset($_SESSION['cart'][$id]); break; }
        if (!product_exists($id)) fail('النبتة غير موجودة', 404);
        $_SESSION['cart'][$id] = min(MAX_QTY, $qty);
        break;
    case 'remove':
        unset($_SESSION['cart'][$id]);
        break;
    case 'clear':
        $_SESSION['cart'] = [];
        break;
    default:
        fail('Unknown action');
}

json_out(cart_summary());
