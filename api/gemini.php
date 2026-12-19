<?php
// Plant picker: asks Google Gemini to recommend plants from our own catalog for the customer.
// The API key stays on the server (.env -> GEMINI_API_KEY); the browser never sees it.
// POST {message: "..."} -> {status: "success", reply: "..."}
require __DIR__ . '/../includes/db.php';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MAX_MESSAGE = 1000;   // characters
const COOLDOWN = 3;         // seconds between questions per visitor, protects the API quota

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);

$message = trim((string)(read_json()['message'] ?? ''));
if ($message === '') fail('اكتب سؤالك الأول');
if (mb_strlen($message) > MAX_MESSAGE) fail('السؤال طويل أوي');

if (time() - ($_SESSION['gemini_last'] ?? 0) < COOLDOWN) fail('استنى ثواني وجرب تاني', 429);
$_SESSION['gemini_last'] = time();

$key = getenv('GEMINI_API_KEY');
if (!$key) fail('المساعد مش متاح دلوقتي', 503);

// Give Gemini the shop's real catalog so it only recommends plants we sell.
$catalog = '';
foreach (db()->query('SELECT name, english_name, price, light, difficulty, pet_safe FROM products')->fetch_all(MYSQLI_ASSOC) as $p) {
    $catalog .= "- {$p['name']} ({$p['english_name']}): {$p['price']} EGP, light {$p['light']}, care {$p['difficulty']}, "
        . ($p['pet_safe'] ? 'pet safe' : 'not pet safe') . "\n";
}

$prompt = "You help customers of Urban Jungle, an online plant shop, choose a plant to buy. "
    . "Recommend 1 to 3 plants ONLY from the list below, each with a one-line reason based on the customer's needs "
    . "(light, experience, pets, budget). If the question is not about choosing a plant, politely say you can only help pick a plant. "
    . "Reply briefly in the language of the customer's message, even if the plant list is in another language. Use plain text only, no Markdown (no ** or #).\n\nPlants:\n" . $catalog
    . "\nCustomer: " . $message;

$response = @file_get_contents('https://generativelanguage.googleapis.com/v1beta/interactions', false, stream_context_create([
    'http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\nx-goog-api-key: $key\r\nApi-Revision: 2026-05-20\r\n",
        'content' => json_encode(['model' => GEMINI_MODEL, 'input' => $prompt]),
        'timeout' => 30,
        'ignore_errors' => true,
    ],
]));

$data = json_decode((string)$response, true);
$reply = '';
foreach ($data['steps'] ?? [] as $step) {
    if (($step['type'] ?? '') !== 'model_output') continue;
    foreach ($step['content'] ?? [] as $part) $reply .= $part['text'] ?? '';
}

if ($reply === '') {
    error_log('Gemini error: ' . substr((string)$response, 0, 500));
    fail('المساعد مش متاح دلوقتي', 502);
}

json_out(['status' => 'success', 'reply' => $reply]);
