# Urban Jungle Plant Shop (غُصن)

An online plant shop built for **CET214 Web Programming** (Fall 2026/2027). The interface is in Arabic (right-to-left); the backend is PHP with a MySQL database.

![Shop page](docs/screenshots/shop.png)

**Team:** Omar Ahmed Zaki Mansour · Ahmed Mostafa Mohamed Ahmed · Amr Waleed Elsayed Tawfiq Ali · Abdallah Helmy Elsayed Awad Osman

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Database](#database)
- [How a purchase works](#how-a-purchase-works)
- [API reference](#api-reference)
- [Security](#security)
- [Screenshots](#screenshots)
- [Running locally](#running-locally)

## Features

| Requirement | How it is met |
|---|---|
| Product catalog | `shop.html` loads every product from MySQL through `api/products.php` |
| Filter by light level, difficulty, price | Filter panel: light, care difficulty and a maximum-price slider, plus search, pet-safe and sorting |
| Cart updated dynamically with JavaScript | Add / + / − / clear update the cart badge, items and total without reloading the page |
| Session-based cart | `api/cart.php` keeps the cart in `$_SESSION['cart']` on the server |
| Working checkout | Bootstrap form (name, phone, address) → `api/orders.php` saves the order in one transaction |
| Product CRUD | `admin.html` (admins only): add, edit and delete products, and view all orders |
| Users | Sign up and log in, passwords hashed with `password_hash`, optional Google sign-in |
| Responsive design | 3 product columns on desktop, 2 on tablet, 1 on phone; collapsible navbar and filters |
| Bootstrap | Grid, navbar, cart offcanvas, checkout modal and form, admin tables and form |
| Tailwind CSS | Product cards and their badges |
| Extra | Home page plant recommender: Google Gemini picks plants from the shop's own catalog based on the customer's text, temperature, humidity, light and pets. If Gemini is unavailable, an offline scorer in the browser answers instead |

## Tech stack

| Layer | Technology |
|---|---|
| Structure | HTML5 |
| Styling | CSS3, Bootstrap 5.3 (RTL build), Tailwind CSS 3 (Play CDN) |
| Interactivity | Vanilla JavaScript (`fetch`, DOM) |
| Backend | PHP 8 with `mysqli` prepared statements |
| Database | MySQL / MariaDB (XAMPP) |
| AI | Google Gemini API (`gemini-3.5-flash-lite`), called from PHP only |

Bootstrap and Tailwind are loaded together. Tailwind is configured with the `tw-` prefix and its CSS reset (preflight) disabled, so the two never override each other.

## Project structure

```
urban-jungle-plant-shop/
├── index.html            Home page + plant recommender
├── shop.html             Catalog, filters, cart and checkout
├── login.html            Log in / sign up
├── admin.html            Product management + orders (admins only)
├── about.html            Team page
│
├── api/                  JSON endpoints called by the pages
│   ├── auth.php          signup, login, logout, session, Google sign-in
│   ├── products.php      product CRUD
│   ├── cart.php          session cart
│   ├── orders.php        checkout + order list
│   └── gemini.php        AI plant recommender (Gemini)
├── includes/
│   └── db.php            shared: .env config, MySQL connection, session, auth helpers
├── database/
│   └── schema.sql        tables + starter products
│
├── assets/
│   ├── css/              main.css (shop, admin) · home.css · auth.css · about.css
│   ├── js/               shop.js · admin.js · auth.js · home.js
│   └── img/team/         team photos
├── docs/screenshots/     images used in this README
│
├── .env.example          database + Gemini key settings template
└── README.md
```

## Database

```mermaid
erDiagram
    clients ||--o{ orders : places
    orders ||--|{ order_items : contains
    products |o--o{ order_items : "appears in"

    clients {
        int id PK
        varchar username
        varchar email UK
        varchar password "bcrypt hash"
        tinyint is_admin
        timestamp created_at
    }
    products {
        int id PK
        varchar name
        varchar english_name
        text description
        decimal price
        enum light "low, medium, bright, direct"
        enum difficulty "easy, medium, hard"
        varchar category
        tinyint pet_safe
        varchar icon
    }
    orders {
        int id PK
        int user_id FK
        varchar customer_name
        varchar phone
        varchar address
        decimal total
        varchar status
        timestamp created_at
    }
    order_items {
        int id PK
        int order_id FK
        int product_id FK "NULL if product deleted"
        varchar product_name
        decimal unit_price
        int quantity
    }
```

- Deleting a user deletes their orders; deleting an order deletes its items (`ON DELETE CASCADE`).
- Deleting a product sets `order_items.product_id` to `NULL`. Each item keeps its own `product_name` and `unit_price`, so past orders stay correct after a product is edited or deleted.

## How a purchase works

```mermaid
sequenceDiagram
    participant B as Browser (shop.js)
    participant P as PHP (api/)
    participant D as MySQL
    B->>P: GET products.php
    P->>D: SELECT * FROM products
    P-->>B: products (filtered in the browser)
    B->>P: POST cart.php {action: "add", product_id}
    P->>P: $_SESSION['cart'][id]++
    P-->>B: cart items, total, count
    B->>P: POST orders.php {name, phone, address}
    P->>D: read prices, INSERT orders + order_items (transaction)
    P->>P: empty $_SESSION['cart']
    P-->>B: order_id, total
```

1. The shop page asks `api/products.php` for all products and draws the cards. Filtering and sorting happen instantly in the browser.
2. "Add to cart" sends the product ID to `api/cart.php`. PHP stores `product_id → quantity` in the session and returns the full cart, which the page redraws.
3. Checkout requires a logged-in user. If the visitor is not logged in, they are sent to `login.html` and brought back to the open cart afterwards.
4. `api/orders.php` validates the form, reads prices **from the database** (never from the browser), inserts the order and its items in one transaction, then empties the session cart.

## API reference

All endpoints return JSON. Requests that change data must send `Content-Type: application/json`. Errors look like `{"status": "error", "message": "..."}` with a matching HTTP status code.

### Products: `api/products.php`

| Method | Who | Description |
|---|---|---|
| `GET` | anyone | List all products |
| `POST` | admin | Create a product |
| `PUT ?id=N` | admin | Update product N |
| `DELETE ?id=N` | admin | Delete product N |

```http
POST /api/products.php
Content-Type: application/json

{ "name": "كالاثيا", "english_name": "Calathea", "description": "...", "price": 700,
  "light": "low", "difficulty": "hard", "category": "آمنة للحيوانات", "pet_safe": true, "icon": "🍀" }
```
```json
{ "status": "success", "id": 11 }
```

### Cart: `api/cart.php`

| Request | Effect |
|---|---|
| `GET` | Current cart |
| `POST {"action": "add", "product_id": 3}` | Add one (or `quantity`) |
| `POST {"action": "set", "product_id": 3, "quantity": 2}` | Set quantity (0 removes) |
| `POST {"action": "remove", "product_id": 3}` | Remove the product |
| `POST {"action": "clear"}` | Empty the cart |

Every cart request returns the whole cart:

```json
{
  "status": "success",
  "items": [
    { "id": 1, "name": "مونستيرا دليسيوسا", "icon": "🌿", "price": 900, "quantity": 2, "subtotal": 1800 },
    { "id": 3, "name": "نبات العنكبوت", "icon": "🌱", "price": 250, "quantity": 1, "subtotal": 250 }
  ],
  "total": 2050,
  "count": 3
}
```

### Orders: `api/orders.php` (login required)

```http
POST /api/orders.php
Content-Type: application/json

{ "name": "Omar Ahmed", "phone": "01012345678", "address": "12 شارع النيل، القاهرة" }
```
```json
{ "status": "success", "order_id": 7, "total": 2050 }
```

`GET` returns the logged-in user's orders, or every order for an admin.

### Plant recommender: `api/gemini.php`

```http
POST /api/gemini.php
Content-Type: application/json

{ "message": "عايز نبات سهل للصالة وعندي قطة" }
```
```json
{ "status": "success", "reply": "- نبات العنكبوت (Spider Plant): سهل العناية ويتحمل الإضاءة الضعيفة، وآمن للقطط." }
```

PHP reads every product from the database, adds the list to the prompt, and asks Gemini to recommend 1 to 3 plants **only from that list**. Questions that are not about choosing a plant are politely declined. Messages are limited to 1000 characters, and each visitor must wait 3 seconds between questions. If the key is missing or Gemini fails, the endpoint returns an error and `home.js` falls back to the offline scorer.

### Auth: `api/auth.php?action=...`

| Action | Method | Body |
|---|---|---|
| `signup` | POST | `{"name", "email", "pass"}` (password ≥ 8 characters) |
| `login` | POST | `{"email", "pass"}` |
| `logout` | POST | `{}` |
| `session` | GET | returns `{"authenticated": true, "user": {"name", "is_admin"}}` |
| `google` | POST | `{"credential", "csrf"}` from Google Sign-In |

## Security

- Every SQL query uses prepared statements (no SQL injection).
- Passwords are stored as bcrypt hashes (`password_hash` / `password_verify`).
- The session ID is regenerated on login; the session cookie is `HttpOnly` and `SameSite=Lax`.
- Admin endpoints check `is_admin` on the server; hiding the admin link is only cosmetic.
- Order totals are calculated on the server from database prices.
- Product text is escaped before it is inserted into the page (no stored XSS from the admin form).
- Requests that change data must be JSON, which blocks cross-site form submissions.
- Login shows the same message for an unknown email and a wrong password.
- The Gemini API key lives only in `.env` on the server (ignored by git). The browser calls `api/gemini.php`, never Google directly, so the key is never sent to visitors.

## Screenshots

| Home: plant recommender | Catalog with filters (easy care, ≤ 300 EGP) |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Filters](docs/screenshots/shop-filters.png) |

| Session cart | Checkout form |
|---|---|
| ![Cart](docs/screenshots/cart.png) | ![Checkout](docs/screenshots/checkout.png) |

| Admin: products and orders | Admin: edit product |
|---|---|
| ![Admin](docs/screenshots/admin.png) | ![Edit product](docs/screenshots/admin-edit.png) |

| Mobile: catalog | Mobile: cart | Team page |
|---|---|---|
| <img src="docs/screenshots/mobile-shop.png" width="230"> | <img src="docs/screenshots/mobile-cart.png" width="230"> | <img src="docs/screenshots/about.png" width="360"> |

## Running locally

Requirements: [XAMPP](https://www.apachefriends.org/) (Apache + PHP 8 + MariaDB).

1. Start **Apache** and **MySQL** from the XAMPP control panel.
2. Copy this folder to `C:\xampp\htdocs\urban-jungle-plant-shop`.
3. Open `http://localhost/phpmyadmin/`, choose **Import**, and import `database/schema.sql`.
4. Copy `.env.example` to `.env` and change the MySQL password or port if yours are not the XAMPP defaults.
5. For the AI recommender, create a key in [Google AI Studio](https://aistudio.google.com/), apply **Restrict to Gemini API only** to it, and set `GEMINI_API_KEY=your-key` in `.env`. Without a key, the home page still works using the offline scorer.
6. Open `http://localhost/urban-jungle-plant-shop/`.

### Creating an admin

Sign up on the site, then run this in phpMyAdmin with your email:

```sql
UPDATE clients SET is_admin = 1 WHERE email = 'you@example.com';
```

Log out and back in. An **لوحة الأدمن** (Admin panel) link appears in the shop navbar.
