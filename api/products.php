<?php
// Products CRUD.
// GET                      -> list all products (public)
// POST   (admin, JSON)     -> create
// PUT    ?id=N (admin)     -> update
// DELETE ?id=N (admin)     -> delete
require __DIR__ . '/../includes/db.php';

const LIGHTS = ['low', 'medium', 'bright', 'direct'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

function product_from_row($row) {
    $row['id'] = (int)$row['id'];
    $row['price'] = (float)$row['price'];
    $row['pet_safe'] = (bool)$row['pet_safe'];
    return $row;
}

// Validates the request body and returns clean values in column order.
function validated_product($data) {
    $name = trim((string)($data['name'] ?? ''));
    $english = trim((string)($data['english_name'] ?? ''));
    $description = trim((string)($data['description'] ?? ''));
    $price = filter_var($data['price'] ?? null, FILTER_VALIDATE_FLOAT);
    $light = (string)($data['light'] ?? '');
    $difficulty = (string)($data['difficulty'] ?? '');
    $category = trim((string)($data['category'] ?? ''));
    $petSafe = !empty($data['pet_safe']) ? 1 : 0;
    $icon = trim((string)($data['icon'] ?? '')) ?: '🪴';

    if ($name === '' || mb_strlen($name) > 120) fail('اسم النبتة مطلوب (حتى 120 حرف)');
    if (mb_strlen($english) > 120) fail('الاسم الإنجليزي طويل جدًا');
    if ($price === false || $price <= 0 || $price > 100000) fail('السعر لازم يكون رقم أكبر من صفر');
    if (!in_array($light, LIGHTS, true)) fail('مستوى الإضاءة غير صحيح');
    if (!in_array($difficulty, DIFFICULTIES, true)) fail('مستوى الصعوبة غير صحيح');
    if ($category === '' || mb_strlen($category) > 60) fail('التصنيف مطلوب (حتى 60 حرف)');
    if (mb_strlen($icon) > 8) fail('الأيقونة لازم تكون إيموجي واحد');

    return [$name, $english, $description, $price, $light, $difficulty, $category, $petSafe, $icon];
}

$conn = db();
$method = $_SERVER['REQUEST_METHOD'];
$id = (int)($_GET['id'] ?? 0);

if ($method === 'GET') {
    $rows = $conn->query('SELECT id, name, english_name, description, price, light, difficulty, category, pet_safe, icon FROM products ORDER BY id')->fetch_all(MYSQLI_ASSOC);
    json_out(['status' => 'success', 'products' => array_map('product_from_row', $rows)]);
}

require_admin();

if ($method === 'POST') {
    $p = validated_product(read_json());
    $stmt = $conn->prepare('INSERT INTO products (name, english_name, description, price, light, difficulty, category, pet_safe, icon) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $stmt->bind_param('sssdsssis', ...$p);
    if (!$stmt->execute()) fail('تعذر إضافة النبتة', 500);
    json_out(['status' => 'success', 'id' => $conn->insert_id], 201);
}

if ($method === 'PUT') {
    if ($id <= 0) fail('رقم النبتة مطلوب');
    $p = validated_product(read_json());
    $p[] = $id;
    $stmt = $conn->prepare('UPDATE products SET name = ?, english_name = ?, description = ?, price = ?, light = ?, difficulty = ?, category = ?, pet_safe = ?, icon = ? WHERE id = ?');
    $stmt->bind_param('sssdsssisi', ...$p);
    if (!$stmt->execute()) fail('تعذر تعديل النبتة', 500);
    json_out(['status' => 'success']);
}

if ($method === 'DELETE') {
    if ($id <= 0) fail('رقم النبتة مطلوب');
    read_json(); // enforces the JSON content type (CSRF guard)
    $stmt = $conn->prepare('DELETE FROM products WHERE id = ?');
    $stmt->bind_param('i', $id);
    if (!$stmt->execute()) fail('تعذر حذف النبتة', 500);
    if ($stmt->affected_rows === 0) fail('النبتة غير موجودة', 404);
    unset($_SESSION['cart'][$id]);
    json_out(['status' => 'success']);
}

fail('Method not allowed', 405);
