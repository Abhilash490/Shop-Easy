from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from database import get_db_connection

app = Flask(__name__)
CORS(app)

ALLOWED_SIZES = {"S", "M", "L", "XL", "XXL"}


# ==========================================
# COMMON FUNCTIONS
# ==========================================

def validate_sizes(sizes):
    """Validate size-wise stock supplied by the admin."""
    if not isinstance(sizes, list) or not sizes:
        raise ValueError("Sizes must be a non-empty list")

    validated = []
    seen = set()

    for item in sizes:
        if not isinstance(item, dict):
            raise ValueError("Invalid size details")

        size = str(item.get("size", "")).strip().upper()
        stock = item.get("stock")

        if size not in ALLOWED_SIZES:
            raise ValueError(f"Invalid size: {size}")

        if size in seen:
            raise ValueError(f"Duplicate size: {size}")

        if isinstance(stock, bool):
            raise ValueError("Invalid size stock")

        try:
            stock = int(stock)
        except (ValueError, TypeError):
            raise ValueError("Size stock must be a whole number")

        if stock < 0:
            raise ValueError("Size stock cannot be negative")

        seen.add(size)
        validated.append({"size": size, "stock": stock})

    return validated


def attach_sizes(cursor, product):
    """Attach size and stock details to a product."""
    cursor.execute(
        """
        SELECT size, stock
        FROM product_sizes
        WHERE product_id = %s
        ORDER BY FIELD(size, 'S', 'M', 'L', 'XL', 'XXL')
        """,
        (product["id"],)
    )

    product["sizes"] = [
        {"size": row["size"], "stock": int(row["stock"])}
        for row in cursor.fetchall()
    ]

    product["price"] = float(product["price"] or 0)
    product["stock"] = int(product["stock"] or 0)

    return product


def format_product(product):
    product["price"] = float(product["price"] or 0)
    product["stock"] = int(product["stock"] or 0)
    return product


def save_product_sizes(cursor, product_id, sizes):
    """Replace all size records and update total product stock."""
    cursor.execute(
        "DELETE FROM product_sizes WHERE product_id = %s",
        (product_id,)
    )

    total_stock = 0

    for item in sizes:
        cursor.execute(
            """
            INSERT INTO product_sizes (product_id, size, stock)
            VALUES (%s, %s, %s)
            """,
            (product_id, item["size"], item["stock"])
        )
        total_stock += item["stock"]

    cursor.execute(
        "UPDATE products SET stock = %s WHERE id = %s",
        (total_stock, product_id)
    )


# ==========================================
# HOME API
# ==========================================

@app.route("/")
def home():
    return "Welcome to ShopEasy Backend!"


# ==========================================
# PRODUCT APIs
# ==========================================

# 1. GET ALL PRODUCTS
@app.route("/api/products", methods=["GET"])
def get_products():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute("SELECT * FROM products")
        products = cursor.fetchall()

        return jsonify([attach_sizes(cursor, p) for p in products])

    finally:
        cursor.close()
        conn.close()


# 2. GET PRODUCT BY ID
@app.route("/api/products/<int:product_id>", methods=["GET"])
def get_product(product_id):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT * FROM products WHERE id = %s",
            (product_id,)
        )
        product = cursor.fetchone()

        if not product:
            return jsonify({"error": "Product not found"}), 404

        return jsonify(attach_sizes(cursor, product))

    finally:
        cursor.close()
        conn.close()


# 3. GET PRODUCTS BY CATEGORY
@app.route("/api/products/category/<category>", methods=["GET"])
def get_by_category(category):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT * FROM products
            WHERE LOWER(category) = LOWER(%s)
            """,
            (category,)
        )

        products = cursor.fetchall()
        return jsonify([attach_sizes(cursor, p) for p in products])

    finally:
        cursor.close()
        conn.close()


# 4. SEARCH PRODUCTS
@app.route("/api/products/search", methods=["GET"])
def search_products():
    keyword = request.args.get("q", "").strip()

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT * FROM products
            WHERE name LIKE %s OR category LIKE %s
            """,
            (f"%{keyword}%", f"%{keyword}%")
        )

        products = cursor.fetchall()
        return jsonify([attach_sizes(cursor, p) for p in products])

    finally:
        cursor.close()
        conn.close()


# 5. ADD PRODUCT
@app.route("/api/products", methods=["POST"])
def add_product():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON data required"}), 400

    name = str(data.get("name", "")).strip()
    category = str(data.get("category", "")).strip().title()
    image = str(data.get("image", "")).strip()
    description = str(data.get("description", "")).strip()

    try:
        price = float(data.get("price"))

        if price < 0:
            raise ValueError

        if "sizes" in data:
            sizes = validate_sizes(data["sizes"])
            stock = sum(item["stock"] for item in sizes)
        else:
            sizes = None
            stock = int(data.get("stock", 0))

        if not name or not category or stock < 0:
            raise ValueError

    except (ValueError, TypeError) as error:
        return jsonify({"error": str(error) or "Invalid product details"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            INSERT INTO products
            (name, category, price, image, description, stock)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (name, category, price, image, description, stock)
        )

        product_id = cursor.lastrowid

        if sizes is not None:
            for item in sizes:
                cursor.execute(
                    """
                    INSERT INTO product_sizes (product_id, size, stock)
                    VALUES (%s, %s, %s)
                    """,
                    (product_id, item["size"], item["stock"])
                )

        conn.commit()

        return jsonify({
            "message": "Product added successfully",
            "product_id": product_id,
            "stock": stock,
            "sizes": sizes or []
        }), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Product creation failed")
        return jsonify({"error": "Unable to add product"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# BULK ADD PRODUCTS
# ==========================================

@app.route("/api/products/bulk", methods=["POST"])
def add_bulk_products():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    category = str(data.get("category", "")).strip().title()
    products = data.get("products")

    if not category:
        return jsonify({"error": "Select a category"}), 400

    if not isinstance(products, list) or not products:
        return jsonify({"error": "Add at least one product"}), 400

    if len(products) > 100:
        return jsonify({"error": "Maximum 100 products per batch"}), 400

    validated_products = []

    for index, product in enumerate(products):
        if not isinstance(product, dict):
            return jsonify({
                "error": f"Invalid product at row {index + 1}"
            }), 400

        name = str(product.get("name", "")).strip()
        image = str(product.get("image", "")).strip()
        description = str(product.get("description", "")).strip()

        try:
            price = float(product.get("price"))
            stock = int(product.get("stock", 0))

            if not name or price < 0 or stock < 0 or not image:
                raise ValueError

        except (ValueError, TypeError):
            return jsonify({
                "error": f"Invalid details for product row {index + 1}"
            }), 400

        validated_products.append((
            name, category, price, image, description, stock
        ))

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.executemany(
            """
            INSERT INTO products
            (name, category, price, image, description, stock)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            validated_products
        )

        conn.commit()

        return jsonify({
            "message": "All products added successfully",
            "added_count": len(validated_products)
        }), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Bulk product creation failed")
        return jsonify({"error": "Unable to add bulk products"}), 500

    finally:
        cursor.close()
        conn.close()


# 6. UPDATE PRODUCT
@app.route("/api/products/<int:product_id>", methods=["PUT"])
def update_product(product_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return jsonify({"error": "Product details required"}), 400

    allowed_fields = [
        "name", "category", "price", "image", "description", "stock"
    ]

    fields = [field for field in allowed_fields if field in data]

    try:
        if "price" in data:
            data["price"] = float(data["price"])
            if data["price"] < 0:
                raise ValueError

        if "stock" in data:
            if isinstance(data["stock"], bool):
                raise ValueError
            data["stock"] = int(data["stock"])
            if data["stock"] < 0:
                raise ValueError

        sizes = validate_sizes(data["sizes"]) if "sizes" in data else None

    except (ValueError, TypeError) as error:
        return jsonify({"error": str(error) or "Invalid product details"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT id FROM products WHERE id = %s FOR UPDATE",
            (product_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Product not found"}), 404

        cursor.execute(
            "SELECT COUNT(*) AS size_count FROM product_sizes WHERE product_id = %s",
            (product_id,)
        )
        has_sizes = cursor.fetchone()["size_count"] > 0

        if sizes is not None:
            save_product_sizes(cursor, product_id, sizes)
            fields = [field for field in fields if field != "stock"]

        elif "stock" in data and has_sizes:
            return jsonify({
                "error": "This product uses sizes. Update stock separately for each size by sending a sizes array."
            }), 400

        if fields:
            assignments = ", ".join(f"{field} = %s" for field in fields)
            values = [data[field] for field in fields]
            values.append(product_id)

            cursor.execute(
                f"UPDATE products SET {assignments} WHERE id = %s",
                values
            )

        conn.commit()

        return jsonify({
            "message": "Product updated successfully"
        })

    except Exception:
        conn.rollback()
        app.logger.exception("Product update failed")
        return jsonify({"error": "Unable to update product"}), 500

    finally:
        cursor.close()
        conn.close()


# 7. DELETE PRODUCT
@app.route("/api/products/<int:product_id>", methods=["DELETE"])
def delete_product(product_id):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            "DELETE FROM products WHERE id = %s",
            (product_id,)
        )

        if cursor.rowcount == 0:
            return jsonify({"error": "Product not found"}), 404

        conn.commit()
        return jsonify({"message": "Product deleted successfully"})

    except Exception:
        conn.rollback()
        app.logger.exception("Product deletion failed")
        return jsonify({"error": "Unable to delete product"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# CUSTOMER APIs
# ==========================================

# 8. CUSTOMER REGISTRATION
@app.route("/api/register", methods=["POST"])
def register_customer():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not name or not email or not isinstance(password, str) or not password:
        return jsonify({"error": "All fields are required"}), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            "SELECT id FROM customers WHERE email = %s",
            (email,)
        )

        if cursor.fetchone():
            return jsonify({"error": "Email already registered"}), 409

        hashed_password = generate_password_hash(password)

        cursor.execute(
            """
            INSERT INTO customers (name, email, password)
            VALUES (%s, %s, %s)
            """,
            (name, email, hashed_password)
        )

        customer_id = cursor.lastrowid
        conn.commit()

        return jsonify({
            "message": "Registration successful",
            "customer_id": customer_id
        }), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Registration failed")
        return jsonify({"error": "Unable to register customer"}), 500

    finally:
        cursor.close()
        conn.close()


# 9. CUSTOMER LOGIN
@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not email or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT id, name, email, password
            FROM customers
            WHERE email = %s
            """,
            (email,)
        )

        customer = cursor.fetchone()

        if customer and check_password_hash(customer["password"], password):
            return jsonify({
                "message": "Login successful!",
                "customer": {
                    "id": customer["id"],
                    "name": customer["name"],
                    "email": customer["email"]
                }
            }), 200

        return jsonify({"error": "Invalid email or password"}), 401

    finally:
        cursor.close()
        conn.close()


# ==========================================
# CUSTOMER PROFILE & SAVED ADDRESS APIs
# ==========================================

# 1. GET CUSTOMER PROFILE
@app.route("/api/customer/<int:customer_id>/profile", methods=["GET"])
def get_customer_profile(customer_id):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT id, name, email, mobile_number
            FROM customers
            WHERE id = %s
            """,
            (customer_id,)
        )

        customer = cursor.fetchone()

        if not customer:
            return jsonify({"error": "Customer not found"}), 404

        return jsonify(customer)

    except Exception:
        app.logger.exception("Unable to load customer profile")
        return jsonify({"error": "Unable to load profile"}), 500

    finally:
        cursor.close()
        conn.close()


# 2. UPDATE CUSTOMER PROFILE
@app.route("/api/customer/<int:customer_id>/profile", methods=["PUT"])
def update_customer_profile(customer_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    name = str(data.get("name", "")).strip()
    mobile = str(data.get("mobile_number", "")).strip()

    if not name:
        return jsonify({"error": "Name is required"}), 400

    if not mobile.isdigit() or len(mobile) != 10:
        return jsonify({"error": "Enter a valid 10-digit mobile number"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            UPDATE customers
            SET name = %s, mobile_number = %s
            WHERE id = %s
            """,
            (name, mobile, customer_id)
        )

        if cursor.rowcount == 0:
            cursor.execute(
                "SELECT id FROM customers WHERE id = %s",
                (customer_id,)
            )

            if not cursor.fetchone():
                return jsonify({"error": "Customer not found"}), 404

        conn.commit()

        return jsonify({
            "message": "Profile updated successfully"
        })

    except Exception:
        conn.rollback()
        app.logger.exception("Profile update failed")
        return jsonify({"error": "Unable to update profile"}), 500

    finally:
        cursor.close()
        conn.close()


# 3. GET ALL SAVED ADDRESSES
@app.route("/api/customer/<int:customer_id>/addresses", methods=["GET"])
def get_customer_addresses(customer_id):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT id FROM customers WHERE id = %s",
            (customer_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Customer not found"}), 404

        cursor.execute(
            """
            SELECT *
            FROM customer_addresses
            WHERE customer_id = %s
            ORDER BY id DESC
            """,
            (customer_id,)
        )

        return jsonify(cursor.fetchall())

    except Exception:
        app.logger.exception("Unable to load saved addresses")
        return jsonify({"error": "Unable to load addresses"}), 500

    finally:
        cursor.close()
        conn.close()


# 4. ADD NEW ADDRESS
@app.route("/api/customer/<int:customer_id>/addresses", methods=["POST"])
def add_customer_address(customer_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    full_name = str(data.get("full_name", "")).strip()
    mobile = str(data.get("mobile_number", "")).strip()
    address = str(data.get("address", "")).strip()
    city = str(data.get("city", "")).strip()
    state = str(data.get("state", "")).strip()
    pincode = str(data.get("pincode", "")).strip()
    address_type = str(data.get("address_type", "Home")).strip()

    if not all([full_name, mobile, address, city, state, pincode]):
        return jsonify({"error": "All address fields are required"}), 400

    if not mobile.isdigit() or len(mobile) != 10:
        return jsonify({"error": "Enter a valid 10-digit mobile number"}), 400

    if not pincode.isdigit() or len(pincode) != 6:
        return jsonify({"error": "Enter a valid 6-digit PIN code"}), 400

    if address_type not in ["Home", "Work", "Other"]:
        return jsonify({"error": "Invalid address type"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            "SELECT id FROM customers WHERE id = %s",
            (customer_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Customer not found"}), 404

        cursor.execute(
            """
            INSERT INTO customer_addresses
            (
                customer_id, full_name, mobile_number,
                address, city, state, pincode, address_type
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                customer_id, full_name, mobile,
                address, city, state, pincode, address_type
            )
        )

        address_id = cursor.lastrowid
        conn.commit()

        return jsonify({
            "message": "Address added successfully",
            "address_id": address_id
        }), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Address creation failed")
        return jsonify({"error": "Unable to save address"}), 500

    finally:
        cursor.close()
        conn.close()


# 5. EDIT SAVED ADDRESS
@app.route(
    "/api/customer/<int:customer_id>/addresses/<int:address_id>",
    methods=["PUT"]
)
def update_customer_address(customer_id, address_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    full_name = str(data.get("full_name", "")).strip()
    mobile = str(data.get("mobile_number", "")).strip()
    address = str(data.get("address", "")).strip()
    city = str(data.get("city", "")).strip()
    state = str(data.get("state", "")).strip()
    pincode = str(data.get("pincode", "")).strip()
    address_type = str(data.get("address_type", "Home")).strip()

    if not all([full_name, mobile, address, city, state, pincode]):
        return jsonify({"error": "All address fields are required"}), 400

    if not mobile.isdigit() or len(mobile) != 10:
        return jsonify({"error": "Enter a valid 10-digit mobile number"}), 400

    if not pincode.isdigit() or len(pincode) != 6:
        return jsonify({"error": "Enter a valid 6-digit PIN code"}), 400

    if address_type not in ["Home", "Work", "Other"]:
        return jsonify({"error": "Invalid address type"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            UPDATE customer_addresses
            SET full_name = %s,
                mobile_number = %s,
                address = %s,
                city = %s,
                state = %s,
                pincode = %s,
                address_type = %s
            WHERE id = %s AND customer_id = %s
            """,
            (
                full_name, mobile, address, city,
                state, pincode, address_type,
                address_id, customer_id
            )
        )

        if cursor.rowcount == 0:
            cursor.execute(
                """
                SELECT id FROM customer_addresses
                WHERE id = %s AND customer_id = %s
                """,
                (address_id, customer_id)
            )

            if not cursor.fetchone():
                return jsonify({"error": "Address not found"}), 404

        conn.commit()

        return jsonify({"message": "Address updated successfully"})

    except Exception:
        conn.rollback()
        app.logger.exception("Address update failed")
        return jsonify({"error": "Unable to update address"}), 500

    finally:
        cursor.close()
        conn.close()


# 6. DELETE SAVED ADDRESS
@app.route(
    "/api/customer/<int:customer_id>/addresses/<int:address_id>",
    methods=["DELETE"]
)
def delete_customer_address(customer_id, address_id):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            DELETE FROM customer_addresses
            WHERE id = %s AND customer_id = %s
            """,
            (address_id, customer_id)
        )

        if cursor.rowcount == 0:
            return jsonify({"error": "Address not found"}), 404

        conn.commit()

        return jsonify({"message": "Address deleted successfully"})

    except Exception:
        conn.rollback()
        app.logger.exception("Address deletion failed")
        return jsonify({"error": "Unable to delete address"}), 500

    finally:
        cursor.close()
        conn.close()

# ==========================================
# CUSTOMER ORDER APIs
# ==========================================

# 10. PLACE CUSTOMER ORDER
@app.route("/api/orders", methods=["POST"])
def place_order():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    customer_id = data.get("customer_id")
    customer_name = str(data.get("customer_name", "")).strip()
    customer_phone = str(data.get("customer_phone", "")).strip()
    customer_address = str(data.get("customer_address", "")).strip()
    payment_method = data.get("payment_method")
    items = data.get("items")

    allowed_payments = [
        "UPI", "Card", "Net Banking", "Cash on Delivery"
    ]

    if not customer_name or not customer_phone or not customer_address:
        return jsonify({"error": "All delivery details are required"}), 400

    if not customer_phone.isdigit() or len(customer_phone) != 10:
        return jsonify({"error": "Enter a valid 10-digit mobile number"}), 400

    if payment_method not in allowed_payments:
        return jsonify({"error": "Invalid payment method"}), 400

    if not isinstance(items, list) or not items:
        return jsonify({"error": "Your cart is empty"}), 400

    try:
        customer_id = int(customer_id)
        if customer_id <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "Please log in before placing an order"}), 401

    # Combine duplicates by product AND size.
    requested = {}

    for item in items:
        if not isinstance(item, dict):
            return jsonify({"error": "Invalid cart item"}), 400

        try:
            product_id = int(item.get("product_id"))
            quantity = int(item.get("quantity"))
        except (ValueError, TypeError):
            return jsonify({"error": "Invalid product or quantity"}), 400

        if product_id <= 0 or quantity <= 0:
            return jsonify({"error": "Invalid product or quantity"}), 400

        size = item.get("size")
        if size is not None:
            size = str(size).strip().upper()
            if size not in ALLOWED_SIZES:
                return jsonify({"error": "Invalid clothing size"}), 400

        key = (product_id, size)
        requested[key] = requested.get(key, 0) + quantity

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT id FROM customers WHERE id = %s",
            (customer_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Customer not found"}), 404

        total_amount = 0
        order_products = []

        for (product_id, size), quantity in requested.items():
            cursor.execute(
                """
                SELECT id, name, price, stock
                FROM products
                WHERE id = %s
                FOR UPDATE
                """,
                (product_id,)
            )

            product = cursor.fetchone()

            if not product:
                conn.rollback()
                return jsonify({
                    "error": f"Product ID {product_id} not found"
                }), 404

            cursor.execute(
                """
                SELECT COUNT(*) AS size_count
                FROM product_sizes
                WHERE product_id = %s
                """,
                (product_id,)
            )
            has_sizes = cursor.fetchone()["size_count"] > 0

            if has_sizes:
                if not size:
                    conn.rollback()
                    return jsonify({
                        "error": f"Please select a size for {product['name']}"
                    }), 400

                cursor.execute(
                    """
                    SELECT stock
                    FROM product_sizes
                    WHERE product_id = %s AND size = %s
                    FOR UPDATE
                    """,
                    (product_id, size)
                )

                size_record = cursor.fetchone()

                if not size_record:
                    conn.rollback()
                    return jsonify({
                        "error": f"Size {size} is not available for {product['name']}"
                    }), 400

                available_stock = int(size_record["stock"])

                if available_stock < quantity:
                    conn.rollback()
                    return jsonify({
                        "error": f"Only {available_stock} units of size {size} available for {product['name']}"
                    }), 400

            else:
                if size:
                    conn.rollback()
                    return jsonify({
                        "error": f"{product['name']} does not have clothing sizes"
                    }), 400

                available_stock = int(product["stock"] or 0)

                if available_stock < quantity:
                    conn.rollback()
                    return jsonify({
                        "error": f"Only {available_stock} units available for {product['name']}"
                    }), 400

            price = float(product["price"])
            total_amount += price * quantity

            order_products.append({
                "product_id": product_id,
                "product_name": product["name"],
                "quantity": quantity,
                "price": price,
                "size": size,
                "has_sizes": has_sizes
            })

        cursor.execute(
            """
            INSERT INTO orders
            (
                customer_id, customer_name, customer_phone,
                customer_address, payment_method, total_amount,
                stock_deducted
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                customer_id, customer_name, customer_phone,
                customer_address, payment_method, total_amount, 1
            )
        )

        order_id = cursor.lastrowid

        for product in order_products:
            cursor.execute(
                """
                INSERT INTO order_items
                (order_id, product_id, product_name, quantity, price, size)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    order_id,
                    product["product_id"],
                    product["product_name"],
                    product["quantity"],
                    product["price"],
                    product["size"]
                )
            )

            if product["has_sizes"]:
                cursor.execute(
                    """
                    UPDATE product_sizes
                    SET stock = stock - %s
                    WHERE product_id = %s
                      AND size = %s
                      AND stock >= %s
                    """,
                    (
                        product["quantity"],
                        product["product_id"],
                        product["size"],
                        product["quantity"]
                    )
                )

                if cursor.rowcount != 1:
                    raise Exception("Size stock update failed")

            cursor.execute(
                """
                UPDATE products
                SET stock = stock - %s
                WHERE id = %s AND stock >= %s
                """,
                (
                    product["quantity"],
                    product["product_id"],
                    product["quantity"]
                )
            )

            if cursor.rowcount != 1:
                raise Exception("Product stock update failed")

        conn.commit()

        return jsonify({
            "message": "Order placed successfully!",
            "order_id": order_id,
            "customer_id": customer_id,
            "total_amount": round(total_amount, 2),
            "payment_method": payment_method
        }), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Order placement failed")
        return jsonify({"error": "Unable to place order"}), 500

    finally:
        cursor.close()
        conn.close()


# 11. GET ORDERS FOR ONE CUSTOMER
@app.route("/api/my-orders/<int:customer_id>", methods=["GET"])
def get_my_orders(customer_id):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                id, customer_id, customer_name, customer_phone,
                customer_address, payment_method, total_amount,
                order_status, order_date
            FROM orders
            WHERE customer_id = %s
            ORDER BY id DESC
            """,
            (customer_id,)
        )

        orders = cursor.fetchall()

        for order in orders:
            order["total_amount"] = float(order["total_amount"] or 0)
            order["order_date"] = str(order["order_date"])

            cursor.execute(
                """
                SELECT
                    oi.product_id,
                    oi.product_name,
                    oi.quantity,
                    oi.price,
                    oi.size,
                    p.image
                FROM order_items oi
                LEFT JOIN products p ON oi.product_id = p.id
                WHERE oi.order_id = %s
                """,
                (order["id"],)
            )

            items = cursor.fetchall()

            for item in items:
                item["price"] = float(item["price"] or 0)
                item["quantity"] = int(item["quantity"] or 0)

            order["items"] = items

        return jsonify(orders)

    except Exception:
        app.logger.exception("Unable to fetch customer orders")
        return jsonify({"error": "Unable to load customer orders"}), 500

    finally:
        cursor.close()
        conn.close()


# 12. CUSTOMER CANCEL ORDER AND RESTORE STOCK
@app.route("/api/orders/<int:order_id>", methods=["DELETE"])
def delete_customer_order(order_id):
    data = request.get_json(silent=True) or {}
    customer_id = data.get("customer_id")

    try:
        customer_id = int(customer_id)
        if customer_id <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "Valid customer ID required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT id, order_status, stock_deducted
            FROM orders
            WHERE id = %s AND customer_id = %s
            FOR UPDATE
            """,
            (order_id, customer_id)
        )

        order = cursor.fetchone()

        if not order:
            return jsonify({"error": "Order not found"}), 404

        if order["order_status"] != "Pending":
            return jsonify({
                "error": "Only pending orders can be cancelled"
            }), 400

        if order["stock_deducted"] == 1:
            cursor.execute(
                """
                SELECT product_id, quantity, size
                FROM order_items
                WHERE order_id = %s
                """,
                (order_id,)
            )

            items = cursor.fetchall()

            for item in items:
                if item["product_id"] is None:
                    continue

                if item["size"]:
                    cursor.execute(
                        """
                        UPDATE product_sizes
                        SET stock = stock + %s
                        WHERE product_id = %s AND size = %s
                        """,
                        (
                            item["quantity"],
                            item["product_id"],
                            item["size"]
                        )
                    )

                    if cursor.rowcount != 1:
                        raise Exception("Could not restore size stock")

                cursor.execute(
                    """
                    UPDATE products
                    SET stock = COALESCE(stock, 0) + %s
                    WHERE id = %s
                    """,
                    (item["quantity"], item["product_id"])
                )

        cursor.execute(
            "DELETE FROM order_items WHERE order_id = %s",
            (order_id,)
        )

        cursor.execute(
            "DELETE FROM orders WHERE id = %s AND customer_id = %s",
            (order_id, customer_id)
        )

        conn.commit()

        return jsonify({
            "message": "Order cancelled and stock restored successfully",
            "order_id": order_id
        }), 200

    except Exception:
        conn.rollback()
        app.logger.exception("Order cancellation failed")
        return jsonify({"error": "Unable to cancel order"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# PRODUCT REVIEWS & RATINGS APIs
# ==========================================

# 13. ADD OR UPDATE PRODUCT REVIEW
@app.route("/api/products/<int:product_id>/reviews", methods=["POST"])
def add_product_review(product_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    customer_id = data.get("customer_id")
    rating = data.get("rating")
    review = str(data.get("review", "")).strip()

    try:
        customer_id = int(customer_id)
        if customer_id <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "Valid customer ID required"}), 400

    if isinstance(rating, bool) or not isinstance(rating, int):
        return jsonify({"error": "Rating must be an integer"}), 400

    if rating < 1 or rating > 5:
        return jsonify({"error": "Rating must be between 1 and 5"}), 400

    if len(review) > 2000:
        return jsonify({"error": "Review must be under 2000 characters"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT id FROM products WHERE id = %s",
            (product_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Product not found"}), 404

        cursor.execute(
            "SELECT id FROM customers WHERE id = %s",
            (customer_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Customer not found"}), 404

        cursor.execute(
            """
            INSERT INTO product_reviews
            (product_id, customer_id, rating, review)
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                rating = VALUES(rating),
                review = VALUES(review),
                created_at = CURRENT_TIMESTAMP
            """,
            (product_id, customer_id, rating, review)
        )

        conn.commit()
        return jsonify({"message": "Review submitted successfully!"}), 201

    except Exception:
        conn.rollback()
        app.logger.exception("Review submission failed")
        return jsonify({"error": "Unable to submit review"}), 500

    finally:
        cursor.close()
        conn.close()


# 14. GET PRODUCT REVIEWS AND AVERAGE RATING
@app.route("/api/products/<int:product_id>/reviews", methods=["GET"])
def get_product_reviews(product_id):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT id FROM products WHERE id = %s",
            (product_id,)
        )

        if not cursor.fetchone():
            return jsonify({"error": "Product not found"}), 404

        cursor.execute(
            """
            SELECT
                COUNT(*) AS review_count,
                COALESCE(AVG(rating), 0) AS average_rating
            FROM product_reviews
            WHERE product_id = %s
            """,
            (product_id,)
        )

        summary = cursor.fetchone()

        cursor.execute(
            """
            SELECT
                pr.id,
                pr.product_id,
                pr.customer_id,
                c.name AS customer_name,
                pr.rating,
                pr.review,
                pr.created_at
            FROM product_reviews pr
            JOIN customers c ON pr.customer_id = c.id
            WHERE pr.product_id = %s
            ORDER BY pr.created_at DESC
            """,
            (product_id,)
        )

        reviews = cursor.fetchall()

        for item in reviews:
            item["created_at"] = str(item["created_at"])

        return jsonify({
            "product_id": product_id,
            "average_rating": round(float(summary["average_rating"]), 1),
            "review_count": summary["review_count"],
            "reviews": reviews
        })

    except Exception:
        app.logger.exception("Unable to fetch product reviews")
        return jsonify({"error": "Unable to load product reviews"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# ADMIN APIs
# ==========================================

# 15. ADMIN DASHBOARD
@app.route("/api/admin/dashboard", methods=["GET"])
def admin_dashboard():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute("SELECT COUNT(*) AS total_products FROM products")
        products = cursor.fetchone()

        cursor.execute("SELECT COUNT(*) AS total_customers FROM customers")
        customers = cursor.fetchone()

        cursor.execute("SELECT COUNT(*) AS total_orders FROM orders")
        orders = cursor.fetchone()

        cursor.execute(
            """
            SELECT COALESCE(SUM(total_amount), 0) AS total_sales
            FROM orders
            """
        )
        sales = cursor.fetchone()

        return jsonify({
            "total_products": products["total_products"],
            "total_customers": customers["total_customers"],
            "total_orders": orders["total_orders"],
            "total_sales": float(sales["total_sales"])
        })

    finally:
        cursor.close()
        conn.close()


# 16. ADMIN VIEW CUSTOMERS
@app.route("/api/admin/customers", methods=["GET"])
def admin_customers():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT id, name, email
            FROM customers
            ORDER BY id DESC
            """
        )
        return jsonify(cursor.fetchall())

    finally:
        cursor.close()
        conn.close()


# 17. ADMIN VIEW ALL ORDERS
@app.route("/api/admin/orders", methods=["GET"])
def admin_orders():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                id, customer_id, customer_name, customer_phone,
                customer_address, payment_method, total_amount,
                order_status, order_date
            FROM orders
            ORDER BY id DESC
            """
        )

        orders = cursor.fetchall()

        for order in orders:
            order["total_amount"] = float(order["total_amount"] or 0)
            order["order_date"] = str(order["order_date"])

        return jsonify(orders)

    finally:
        cursor.close()
        conn.close()


# 18. ADMIN UPDATE ORDER STATUS
@app.route("/api/admin/orders/<int:order_id>/status", methods=["PUT"])
def update_order_status(order_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON required"}), 400

    status = data.get("status")
    allowed_statuses = ["Pending", "Shipped", "Delivered", "Cancelled"]

    if status not in allowed_statuses:
        return jsonify({"error": "Invalid order status"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            UPDATE orders
            SET order_status = %s
            WHERE id = %s
            """,
            (status, order_id)
        )

        if cursor.rowcount == 0:
            cursor.execute(
                "SELECT id FROM orders WHERE id = %s",
                (order_id,)
            )

            if not cursor.fetchone():
                return jsonify({"error": "Order not found"}), 404

        conn.commit()

        return jsonify({
            "message": "Order status updated successfully",
            "order_id": order_id,
            "status": status
        })

    except Exception:
        conn.rollback()
        app.logger.exception("Order status update failed")
        return jsonify({"error": "Unable to update order status"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# ADMIN SALES ANALYTICS
# ==========================================

@app.route("/api/admin/analytics", methods=["GET"])
def admin_analytics():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            """
            SELECT
                COALESCE(SUM(
                    CASE WHEN order_status != 'Cancelled'
                    THEN total_amount ELSE 0 END
                ), 0) AS total_revenue,

                COUNT(
                    CASE WHEN order_status = 'Delivered' THEN 1 END
                ) AS completed_orders,

                COUNT(
                    CASE WHEN order_status != 'Cancelled' THEN 1 END
                ) AS valid_orders
            FROM orders
            """
        )

        summary = cursor.fetchone()

        cursor.execute(
            """
            SELECT
                DATE_FORMAT(order_date, '%Y-%m') AS month,
                DATE_FORMAT(order_date, '%b %Y') AS month_name,
                COALESCE(SUM(total_amount), 0) AS revenue,
                COUNT(*) AS total_orders
            FROM orders
            WHERE order_status != 'Cancelled'
              AND order_date >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
            GROUP BY
                DATE_FORMAT(order_date, '%Y-%m'),
                DATE_FORMAT(order_date, '%b %Y')
            ORDER BY month ASC
            """
        )

        monthly_sales = cursor.fetchall()

        cursor.execute(
            """
            SELECT
                oi.product_id,
                oi.product_name,
                SUM(oi.quantity) AS total_sold,
                SUM(oi.quantity * oi.price) AS total_revenue
            FROM order_items oi
            INNER JOIN orders o ON oi.order_id = o.id
            WHERE o.order_status != 'Cancelled'
            GROUP BY oi.product_id, oi.product_name
            ORDER BY total_sold DESC
            LIMIT 5
            """
        )

        best_selling = cursor.fetchall()

        for item in monthly_sales:
            item["revenue"] = float(item["revenue"] or 0)
            item["total_orders"] = int(item["total_orders"] or 0)

        for item in best_selling:
            item["total_sold"] = int(item["total_sold"] or 0)
            item["total_revenue"] = float(item["total_revenue"] or 0)

        return jsonify({
            "summary": {
                "total_revenue": float(summary["total_revenue"] or 0),
                "completed_orders": int(summary["completed_orders"] or 0),
                "valid_orders": int(summary["valid_orders"] or 0)
            },
            "monthly_sales": monthly_sales,
            "best_selling_products": best_selling
        })

    except Exception:
        app.logger.exception("Sales analytics failed")
        return jsonify({"error": "Unable to load sales analytics"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# ADMIN CUSTOMER ANALYTICS
# ==========================================

@app.route("/api/admin/customer-analytics", methods=["GET"])
def admin_customer_analytics():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute("SELECT COUNT(*) AS total_customers FROM customers")
        total_customers = cursor.fetchone()["total_customers"]

        cursor.execute(
            """
            SELECT
                DATE_FORMAT(created_at, '%Y-%m') AS month,
                DATE_FORMAT(created_at, '%b %Y') AS month_name,
                COUNT(*) AS new_customers
            FROM customers
            WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
            GROUP BY
                DATE_FORMAT(created_at, '%Y-%m'),
                DATE_FORMAT(created_at, '%b %Y')
            ORDER BY month ASC
            """
        )

        monthly_customers = cursor.fetchall()

        cursor.execute(
            """
            SELECT
                c.id AS customer_id,
                c.name AS customer_name,
                c.email,
                COUNT(o.id) AS total_orders,
                COALESCE(SUM(o.total_amount), 0) AS total_spending
            FROM customers c
            INNER JOIN orders o ON c.id = o.customer_id
            WHERE o.order_status != 'Cancelled'
            GROUP BY c.id, c.name, c.email
            ORDER BY total_spending DESC
            LIMIT 5
            """
        )

        top_customers = cursor.fetchall()

        for item in monthly_customers:
            item["new_customers"] = int(item["new_customers"] or 0)

        for item in top_customers:
            item["total_orders"] = int(item["total_orders"] or 0)
            item["total_spending"] = float(item["total_spending"] or 0)

        return jsonify({
            "total_customers": int(total_customers or 0),
            "monthly_customers": monthly_customers,
            "top_customers": top_customers
        })

    except Exception:
        app.logger.exception("Customer analytics failed")
        return jsonify({"error": "Unable to load customer analytics"}), 500

    finally:
        cursor.close()
        conn.close()


# ==========================================
# RUN APPLICATION
# ==========================================

if __name__ == "__main__":
    app.run(debug=True, port=5000)