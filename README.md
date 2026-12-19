# Urban Jungle Plant Shop (غُصن)

CET214 Web Programming project, Fall 2026/2027. An online plant shop in Arabic (right-to-left) with a PHP + MySQL backend.

**Team:** Omar Ahmed Zaki Mansour · Ahmed Mostafa Mohamed Ahmed · Amr Waleed Elsayed Tawfiq Ali · Abdallah Helmy Elsayed Awad Osman

## Features

| Requirement | Where |
|---|---|
| Product catalog | `shop/shop.html`, products loaded from MySQL through `api/products.php` |
| Filter by light level, difficulty, price | Filter panel on the shop page (`shop/shop.js` → `applyFilters`), plus search, pet-safe and sorting |
| Cart updated dynamically with JavaScript | Add / + / − / clear update the cart badge and panel without reloading |
| Session-based cart | `api/cart.php` stores the cart in `$_SESSION['cart']` |
| Working checkout | Bootstrap checkout form → `api/orders.php` saves `orders` + `order_items` in one transaction |
| Product CRUD | `admin/admin.html` (admins only): add, edit, delete products and see all orders |
| Users | Sign up / log in (`login/`), passwords hashed with `password_hash`, optional Google sign-in |
| Bootstrap | Layout grid, navbar, cart offcanvas, checkout modal and form, admin tables |
| Tailwind CSS | Product cards (prefixed `tw-`, reset disabled so it works next to Bootstrap) |
| Responsive | Bootstrap grid: 1 card per row on phones, 2 on tablets, 3 on desktop; collapsible navbar |
| Extra | Home page (`ser.html`): plant recommender that scores plants by temperature, humidity, light and the user's text |

## Project structure

```
index.php            redirects to ser.html (home)
ser.html, web_main.js, wep.css   home page + plant recommender
shop/                catalog, filters, cart, checkout
admin/               product CRUD + orders list
login/               login / signup page, log.php (auth API), pro.sql (database)
about/               team page
api/products.php     GET list (public) · POST / PUT / DELETE (admin)
api/cart.php         GET cart · POST add | set | remove | clear
api/orders.php       GET orders · POST checkout
includes/db.php      shared: .env config, MySQL connection, session, auth helpers
```

## Database (`login/pro.sql`)

- **clients**: id, username, email (unique), password (hash), is_admin, created_at
- **products**: id, name, english_name, description, price, light (`low/medium/bright/direct`), difficulty (`easy/medium/hard`), category, pet_safe, icon
- **orders**: id, user_id → clients, customer_name, phone, address, total, status, created_at
- **order_items**: id, order_id → orders, product_id → products (set to NULL if the product is deleted), product_name, unit_price, quantity

`order_items` copies the name and price at checkout, so old orders stay correct after a product is edited or deleted.

## How a purchase works

1. `shop.js` calls `GET api/products.php` and shows the cards. Filtering happens in the browser.
2. "Add to cart" sends `POST api/cart.php {action:"add", product_id}`. PHP adds it to `$_SESSION['cart']` and returns the whole cart (items, total, count), which the page redraws.
3. "Checkout" requires login. The form sends name, phone and address to `POST api/orders.php`.
4. PHP validates the input, reads prices **from the database** (never from the browser), inserts the order and its items inside a transaction, then empties the session cart.

## Security basics

Prepared statements for every query, hashed passwords, session ID regenerated on login, admin endpoints check `is_admin` on the server, all product text escaped before it is put into HTML, and state-changing requests must be JSON (blocks cross-site form posts).

## Running it (XAMPP on Windows)

1. Start **Apache** and **MySQL** in the XAMPP control panel.
2. Copy this folder to `C:\xampp\htdocs\plant-shop`.
3. Open `http://localhost/phpmyadmin/` → Import → `login/pro.sql`.
4. Copy `.env.example` to `.env` and set your MySQL password/port if they are not the defaults.
5. Open `http://localhost/plant-shop/`.

**Make an admin:** sign up on the site, then run in phpMyAdmin (with your email):

```sql
UPDATE clients SET is_admin = 1 WHERE email = 'you@example.com';
```

Log out and in again; an "لوحة الأدمن" link appears in the shop navbar.
