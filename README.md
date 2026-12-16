# 🛒 ShopEasy – E-Commerce Web Application

ShopEasy is a full-stack e-commerce web application developed to provide customers with a simple online shopping experience and administrators with an easy way to manage products, customers, and orders.

## 🚀 Project Overview

ShopEasy allows customers to browse products, search by category, add products to their cart and wishlist, place orders, and submit product reviews. It also provides an admin dashboard to manage the e-commerce platform.

## 🛠️ Technologies Used

**Frontend**
- HTML5
- CSS3
- JavaScript

**Backend**
- Python
- Flask
- Flask-CORS
- REST APIs

**Database**
- MySQL

**Development Tools**
- Visual Studio Code
- PyCharm
- MySQL Workbench
- Git and GitHub

## ✨ Key Features

### 👤 Customer Features
- Customer registration and login
- Browse and search products
- Product category filtering
- Shopping cart management
- Wishlist management
- Place and manage orders
- View order history
- Cancel pending orders
- Multiple payment options
- Product reviews and ratings
- Customer profile and address management

### 🔐 Admin Features
- Admin dashboard
- Add, update and delete products
- Manage product stock
- Manage customers
- View and manage orders
- Track sales information
- Product image management
- Product reviews and ratings management

## 📂 Project Structure

```text
Shop-Easy/
│
├── index.html
├── style.css
├── script.js
│
├── admin.html
├── admin.css
├── admin.js
│
├── app.py
├── database.py
├── requirements.txt
│
├── shopeasy-logo.png
└── README.md
```

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Abhilash490/Shop-Easy.git
```

### 2. Navigate to the Project Folder

```bash
cd Shop-Easy
```

### 3. Install Python Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure MySQL Database

- Install and open MySQL Workbench.
- Create a MySQL database named `shopeasy`.
- Import the project database SQL file if available.
- Configure the database connection details in a `.env` file.

Example `.env` configuration:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=shopeasy
```

### 5. Run the Backend

```bash
python app.py
```

The Flask backend will run locally at:

`http://127.0.0.1:5000`

### 6. Run the Frontend

Open `index.html` using the VS Code Live Server extension.

## 🔗 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/products` | Retrieve products |
| POST | `/api/register` | Register customer |
| POST | `/api/login` | Customer login |
| POST | `/api/orders` | Place an order |
| GET | `/api/my-orders/<customer_id>` | Retrieve customer orders |
| GET | `/api/admin/dashboard` | Admin dashboard information |

## 🎯 Project Objective

The main objective of ShopEasy is to develop a practical full-stack e-commerce application while gaining hands-on experience in frontend development, backend programming, REST API integration, database management, and CRUD operations.

## 👨‍💻 Developer

**Abhilash N.**

Electronics and Communication Engineering Graduate

**GitHub:** https://github.com/Abhilash490

**LinkedIn:** https://www.linkedin.com/in/abhilash-n-572522311/

---

⭐ If you find this project interesting, feel free to explore the repository!
