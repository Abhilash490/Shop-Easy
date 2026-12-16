
// ======================================
// 1. API URLS AND GLOBAL VARIABLES
// ======================================

const API_URL = "https://shop-easybackend.onrender.com/api/products";
const ORDER_API_URL = "http://127.0.0.1:5000/api/orders";
const ORDER_API_URL = "https://shop-easybackend.onrender.com/api/orders";
const REGISTER_API_URL = "https://shop-easybackend.onrender.com/api/register";
const LOGIN_API_URL = "https://shop-easybackend.onrender.com/api/login";
const REVIEWS_API_URL = "http://127.0.0.1:5000/api/products";
const CUSTOMER_API_URL = "http://127.0.0.1:5000/api/customer";

let selectedReviewProductId = null;
let products = [];
let customerAddresses = [];
let editingAddressId = null;

let cart = JSON.parse(localStorage.getItem("cart") || "[]");
let selectedCategory = "All";
let searchText = "";
let wishlist = JSON.parse(localStorage.getItem("wishlist") || "[]");


// ======================================
// 2. COMMON HELPER FUNCTIONS
// ======================================

function getCustomer() {
    try {
        return JSON.parse(localStorage.getItem("customer") || "null");
    } catch (error) {
        console.error("Customer data error:", error);
        return null;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function normalizeStatus(status) {
    return String(status || "").trim().toLowerCase();
}

async function getResponseData(response) {
    const text = await response.text();

    if (!text) return {};

    try {
        return JSON.parse(text);
    } catch {
        return { error: text };
    }
}

function getCustomerApiUrl(customerId) {
    return `${CUSTOMER_API_URL}/${encodeURIComponent(customerId)}`;
}


// ======================================
// 3. LOAD PRODUCTS
// ======================================

async function loadProducts() {
    const container = document.getElementById("products");

    if (container) {
        container.innerHTML = "<p>Loading products...</p>";
    }

    try {
        const response = await fetch(API_URL, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Unable to fetch products");
        }

        const result = await response.json();

        if (Array.isArray(result)) {
            products = result;
        } else if (Array.isArray(result.products)) {
            products = result.products;
        } else if (Array.isArray(result.data)) {
            products = result.data;
        } else {
            throw new Error("Invalid products API response");
        }

        console.log("Products loaded:", products);

        displayFilteredProducts();

    } catch (error) {
        console.error("Product loading error:", error);

        if (container) {
            container.innerHTML =
                "<p>Unable to load products. Check Flask backend.</p>";
        }
    }
}


// ======================================
// 4. SIZE DROPDOWN HELPER
// ======================================

function createSizeDropdown(product) {
    const sizes = Array.isArray(product.sizes) ? product.sizes : [];

    if (sizes.length === 0) {
        return "";
    }

    return `
        <div class="product-size-selector">
            <label>Select Size:</label>

            <div class="size-options" id="size-options-${Number(product.id)}">
                ${sizes.map(item => `
                    <button
                        type="button"
                        class="size-option"
                        data-size="${escapeHTML(item.size)}"
                        ${Number(item.stock) <= 0 ? "disabled" : ""}
                        onclick="selectProductSize(${Number(product.id)}, '${escapeHTML(item.size)}', this)"
                    >
                        ${escapeHTML(item.size)}
                    </button>
                `).join("")}
            </div>

            <input
                type="hidden"
                id="size-select-${Number(product.id)}"
                value=""
            >

            <small class="size-message" id="size-message-${Number(product.id)}">
                Please select your size
            </small>
        </div>
    `;
}

function selectProductSize(productId, size, button) {
    const container = document.getElementById(`size-options-${productId}`);
    const hiddenInput = document.getElementById(`size-select-${productId}`);
    const message = document.getElementById(`size-message-${productId}`);

    if (!container || !hiddenInput) return;

    container.querySelectorAll(".size-option").forEach(btn => {
        btn.classList.remove("selected");
    });

    button.classList.add("selected");
    hiddenInput.value = size;

    if (message) {
        message.textContent = `Selected size: ${size}`;
        message.classList.add("size-selected");
    }
}


// ======================================
// 5. DISPLAY AND FILTER PRODUCTS
// ======================================

function displayFilteredProducts() {
    const container = document.getElementById("products");

    if (!container) return;

    const selected = String(selectedCategory).trim().toLowerCase();
    const search = String(searchText).trim().toLowerCase();

    const filteredProducts = products.filter(product => {
        const category = String(product.category || "").trim().toLowerCase();
        const name = String(product.name || "").trim().toLowerCase();
        const description = String(product.description || "").trim().toLowerCase();

        let matchesCategory = false;

        if (selected === "all") {
            matchesCategory = true;
        } else if (selected === "footwear-men") {
            matchesCategory = category === "footwear" && name.startsWith("men");
        } else if (selected === "footwear-women") {
            matchesCategory = category === "footwear" && name.startsWith("women");
        } else if (selected === "footwear-kids") {
            matchesCategory =
                category === "footwear" &&
                (
                    name.startsWith("kids") ||
                    name.startsWith("kid's") ||
                    name.startsWith("children")
                );
        } else {
            matchesCategory = category === selected;
        }

        const matchesSearch =
            !search ||
            name.includes(search) ||
            description.includes(search) ||
            category.includes(search);

        return matchesCategory && matchesSearch;
    });

    container.innerHTML = "";

    if (filteredProducts.length === 0) {
        container.innerHTML = "<p>No products found.</p>";
        return;
    }

    filteredProducts.forEach(product => {
        container.innerHTML += `
            <div class="product-card">
                <img
                    src="${escapeHTML(product.image || "")}"
                    alt="${escapeHTML(product.name || "Product")}"
                    onerror="this.onerror=null;this.src='https://placehold.co/300x200?text=No+Image';"
                >

                <h3>${escapeHTML(product.name)}</h3>

                <div class="product-rating" id="rating-${Number(product.id)}">
                    Loading ratings...
                </div>

                <p>${escapeHTML(product.description)}</p>
                <p>₹${Number(product.price || 0).toFixed(2)}</p>

                ${createSizeDropdown(product)}

                <button
                    type="button"
                    class="wishlist-btn"
                    onclick="toggleWishlist(${Number(product.id)})"
                >
                    ${wishlist.some(item =>
                        Number(item.id) === Number(product.id)
                    ) ? "❤️" : "♡"}
                </button>

                <button
                    type="button"
                    onclick="addToCart(${Number(product.id)})"
                >
                    Add to Cart
                </button>

                <button
                    type="button"
                    onclick="showProductReviews(${Number(product.id)})"
                >
                    ⭐ Reviews & Ratings
                </button>
            </div>
        `;
    });

    filteredProducts.forEach(product => {
        loadProductCardRating(product.id);
    });
}


// ======================================
// 6. LOAD RATINGS ON PRODUCT CARDS
// ======================================

async function loadProductCardRating(productId) {
    try {
        const response = await fetch(
            `${REVIEWS_API_URL}/${productId}/reviews`,
            { cache: "no-store" }
        );

        if (!response.ok) return;

        const result = await getResponseData(response);
        const ratingElement = document.getElementById(`rating-${productId}`);

        if (!ratingElement) return;

        const count = Number(result.review_count) || 0;
        const average = Number(result.average_rating) || 0;

        ratingElement.textContent = count === 0
            ? "No ratings yet"
            : `⭐ ${average.toFixed(1)} / 5 (${count} reviews)`;

    } catch (error) {
        console.error("Product rating error:", error);

        const ratingElement = document.getElementById(`rating-${productId}`);

        if (ratingElement) {
            ratingElement.textContent = "Ratings unavailable";
        }
    }
}


// ======================================
// 7. TOGGLE WISHLIST
// ======================================

function toggleWishlist(productId) {
    const product = products.find(
        p => Number(p.id) === Number(productId)
    );

    if (!product) return;

    const exists = wishlist.some(
        item => Number(item.id) === Number(productId)
    );

    if (exists) {
        wishlist = wishlist.filter(
            item => Number(item.id) !== Number(productId)
        );

        alert("Removed from Wishlist!");
    } else {
        wishlist.push(product);
        alert("Added to Wishlist!");
    }

    localStorage.setItem("wishlist", JSON.stringify(wishlist));

    displayFilteredProducts();

    const wishlistSection = document.getElementById("my-wishlist-section");

    if (wishlistSection && wishlistSection.style.display === "block") {
        displayWishlist();
    }
}


// ======================================
// 8. WISHLIST FUNCTIONS
// ======================================

function showWishlist() {
    hideAccountSections();

    const authSection = document.getElementById("auth-section");
    const wishlistSection = document.getElementById("my-wishlist-section");
    const cartPanel = document.getElementById("cart-panel");
    const checkoutPage = document.getElementById("checkout-page");

    if (authSection) authSection.style.display = "none";
    if (cartPanel) cartPanel.style.display = "none";
    if (checkoutPage) checkoutPage.style.display = "none";

    if (wishlistSection) {
        wishlistSection.style.display = "block";
    }

    displayWishlist();

    wishlistSection?.scrollIntoView({ behavior: "smooth" });
}

function displayWishlist() {
    const container = document.getElementById("wishlist-products");

    if (!container) return;

    container.innerHTML = "";

    if (wishlist.length === 0) {
        container.innerHTML = `
            <div class="empty-wishlist">
                <h3>Your Wishlist is Empty ❤️</h3>
                <p>Explore products and add your favourites!</p>
            </div>
        `;
        return;
    }

    wishlist.forEach(product => {
        container.innerHTML += `
            <div class="product-card">
                <img
                    src="${escapeHTML(product.image || "")}"
                    alt="${escapeHTML(product.name || "Product")}"
                    onerror="this.onerror=null;this.src='https://placehold.co/300x200?text=No+Image';"
                >

                <h3>${escapeHTML(product.name)}</h3>

                <div
                    class="product-rating"
                    id="wishlist-rating-${Number(product.id)}"
                >
                    Loading ratings...
                </div>

                <p>${escapeHTML(product.description)}</p>
                <p>₹${Number(product.price || 0).toFixed(2)}</p>

                ${createSizeDropdown(product)}

                <button
                    type="button"
                    onclick="addToCart(${Number(product.id)})"
                >
                    Add to Cart
                </button>

                <button
                    type="button"
                    class="remove-wishlist-btn"
                    onclick="removeFromWishlist(${Number(product.id)})"
                >
                    Remove ❤️
                </button>

                <button
                    type="button"
                    onclick="showProductReviews(${Number(product.id)})"
                >
                    ⭐ Reviews & Ratings
                </button>
            </div>
        `;
    });

    wishlist.forEach(product => {
        loadWishlistCardRating(product.id);
    });
}

async function loadWishlistCardRating(productId) {
    try {
        const response = await fetch(
            `${REVIEWS_API_URL}/${productId}/reviews`,
            { cache: "no-store" }
        );

        if (!response.ok) return;

        const result = await getResponseData(response);

        const ratingElement =
            document.getElementById(`wishlist-rating-${productId}`);

        if (!ratingElement) return;

        const count = Number(result.review_count) || 0;
        const average = Number(result.average_rating) || 0;

        ratingElement.textContent = count === 0
            ? "No ratings yet"
            : `⭐ ${average.toFixed(1)} / 5 (${count} reviews)`;

    } catch (error) {
        console.error("Wishlist rating error:", error);
    }
}

function removeFromWishlist(productId) {
    wishlist = wishlist.filter(
        item => Number(item.id) !== Number(productId)
    );

    localStorage.setItem("wishlist", JSON.stringify(wishlist));

    displayWishlist();
    displayFilteredProducts();
}

function hideWishlist() {
    const wishlistSection = document.getElementById("my-wishlist-section");

    if (wishlistSection) {
        wishlistSection.style.display = "none";
    }

    document.querySelector("main")?.scrollIntoView({
        behavior: "smooth"
    });
}


// ======================================
// 9. CATEGORY FILTER
// ======================================

function filterProducts(category) {
    selectedCategory = category;
    displayFilteredProducts();
}


// ======================================
// 10. SEARCH PRODUCTS
// ======================================

function initializeSearch() {
    const searchInput = document.getElementById("search");

    if (!searchInput) return;

    searchInput.addEventListener("input", function () {
        searchText = this.value.trim();
        displayFilteredProducts();
    });
}


// ======================================
// 11. ADD TO CART WITH SIZE
// ======================================

function addToCart(productId) {
    const product =
        products.find(p => Number(p.id) === Number(productId)) ||
        wishlist.find(p => Number(p.id) === Number(productId));

    if (!product) {
        alert("Product not found.");
        return;
    }

    const sizes = Array.isArray(product.sizes) ? product.sizes : [];
    let selectedSize = null;

    if (sizes.length > 0) {
        const sizeDropdown =
            document.getElementById(`size-select-${Number(productId)}`);

        if (!sizeDropdown || !sizeDropdown.value) {
            alert("Please select a size before adding this product to cart.");
            return;
        }

        selectedSize = sizeDropdown.value;

        const selectedSizeData = sizes.find(
            item => String(item.size) === String(selectedSize)
        );

        if (!selectedSizeData || Number(selectedSizeData.stock) <= 0) {
            alert("This size is currently out of stock.");
            return;
        }
    }

    const existingItem = cart.find(item =>
        Number(item.id) === Number(productId) &&
        String(item.selectedSize || "") === String(selectedSize || "")
    );

    if (existingItem) {
        const availableStock = sizes.length > 0
            ? Number(sizes.find(item =>
                String(item.size) === String(selectedSize)
            )?.stock || 0)
            : Number(product.stock || 0);

        if (existingItem.quantity >= availableStock) {
            alert("Sorry! Maximum available stock reached.");
            return;
        }

        existingItem.quantity = Number(existingItem.quantity || 0) + 1;
    } else {
        cart.push({
            ...product,
            selectedSize: selectedSize,
            quantity: 1
        });
    }

    updateCart();

    alert("Product added to cart!");
}


// ======================================
// 12. UPDATE CART
// ======================================

function updateCart() {
    localStorage.setItem("cart", JSON.stringify(cart));

    const cartItems = document.getElementById("cart-items");
    const cartCount = document.getElementById("cart-count");
    const totalElement = document.getElementById("total");

    let total = 0;
    let count = 0;

    if (cartItems) cartItems.innerHTML = "";

    cart.forEach(item => {
        const quantity = Number(item.quantity) || 1;
        const price = Number(item.price) || 0;
        const itemTotal = price * quantity;
        const selectedSize = item.selectedSize || "";

        total += itemTotal;
        count += quantity;

        if (cartItems) {
            cartItems.innerHTML += `
                <div class="cart-item">
                    <h4>${escapeHTML(item.name)}</h4>

                    ${selectedSize
                        ? `<p>Size: ${escapeHTML(selectedSize)}</p>`
                        : ""}

                    <p>₹${price.toFixed(2)}</p>

                    <button
                        type="button"
                        onclick="changeQuantity(${Number(item.id)}, '${escapeHTML(selectedSize)}', -1)"
                    >-</button>

                    <span>${quantity}</span>

                    <button
                        type="button"
                        onclick="changeQuantity(${Number(item.id)}, '${escapeHTML(selectedSize)}', 1)"
                    >+</button>

                    <button
                        type="button"
                        onclick="removeFromCart(${Number(item.id)}, '${escapeHTML(selectedSize)}')"
                    >Remove</button>
                </div>
            `;
        }
    });

    if (cartCount) cartCount.textContent = count;

    if (totalElement) {
        totalElement.textContent = "Total: ₹" + total.toFixed(2);
    }

    if (cartItems && cart.length === 0) {
        cartItems.innerHTML = "<p>Your cart is empty.</p>";
    }
}


// ======================================
// 13. CHANGE CART QUANTITY
// ======================================

function changeQuantity(productId, size, change) {
    const item = cart.find(p =>
        Number(p.id) === Number(productId) &&
        String(p.selectedSize || "") === String(size || "")
    );

    if (!item) return;

    const newQuantity = Number(item.quantity || 1) + change;

    if (newQuantity <= 0) {
        cart = cart.filter(p =>
            !(
                Number(p.id) === Number(productId) &&
                String(p.selectedSize || "") === String(size || "")
            )
        );
    } else {
        item.quantity = newQuantity;
    }

    updateCart();
}


// ======================================
// 14. REMOVE FROM CART
// ======================================

function removeFromCart(productId, size) {
    cart = cart.filter(item =>
        !(
            Number(item.id) === Number(productId) &&
            String(item.selectedSize || "") === String(size || "")
        )
    );

    updateCart();
}


// ======================================
// 15. SHOW / HIDE CART
// ======================================

function toggleCart() {
    const cartPanel = document.getElementById("cart-panel");

    if (!cartPanel) return;

    cartPanel.style.display =
        cartPanel.style.display === "block" ? "none" : "block";
}


// ======================================
// 16. OPEN CHECKOUT
// ======================================

async function openCheckout() {
    if (cart.length === 0) {
        alert("Your cart is empty.");
        return;
    }

    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login before checkout.");
        openAuth("login");
        return;
    }

    const checkoutPage = document.getElementById("checkout-page");
    const summary = document.getElementById("checkout-summary");
    const checkoutTotal = document.getElementById("checkout-total");

    let total = 0;

    if (summary) {
        summary.innerHTML = "";

        cart.forEach(item => {
            const itemTotal =
                Number(item.price) * Number(item.quantity);

            total += itemTotal;

            summary.innerHTML += `
                <p>
                    ${escapeHTML(item.name)}
                    ${item.selectedSize
                        ? ` - Size: ${escapeHTML(item.selectedSize)}`
                        : ""}
                    × ${Number(item.quantity)}
                    - ₹${itemTotal.toFixed(2)}
                </p>
            `;
        });
    }

    if (checkoutTotal) {
        checkoutTotal.textContent =
            "Total Amount: ₹" + total.toFixed(2);
    }

    if (checkoutPage) {
        checkoutPage.style.display = "block";
        checkoutPage.scrollIntoView({ behavior: "smooth" });
    }

    await loadCheckoutAddresses();
}


// ======================================
// 17. CLOSE CHECKOUT
// ======================================

function closeCheckout() {
    const checkoutPage = document.getElementById("checkout-page");

    if (checkoutPage) {
        checkoutPage.style.display = "none";
    }
}


// ======================================
// 18. PLACE ORDER
// ======================================

function initializeCheckout() {
    const checkoutForm = document.getElementById("checkout-form");

    if (!checkoutForm) return;

    checkoutForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (cart.length === 0) {
            alert("Your cart is empty.");
            return;
        }

        const customer = getCustomer();

        if (!customer || !customer.id) {
            alert("Please login before placing an order.");
            openAuth("login");
            return;
        }

        const customerName =
            document.getElementById("customer-name")?.value.trim() || "";

        const customerPhone =
            document.getElementById("customer-phone")?.value.trim() || "";

        const customerAddress =
            document.getElementById("customer-address")?.value.trim() || "";

        const paymentElement =
            document.querySelector('input[name="payment-method"]:checked');

        if (!customerName || !customerPhone || !customerAddress) {
            alert("Please enter your name, phone number and delivery address.");
            return;
        }

        if (!/^[0-9]{10}$/.test(customerPhone)) {
            alert("Please enter a valid 10-digit phone number.");
            return;
        }

        if (!paymentElement) {
            alert("Please select a payment method.");
            return;
        }

        const totalAmount = cart.reduce(
            (sum, item) =>
                sum + Number(item.price) * Number(item.quantity),
            0
        );

        const orderData = {
            customer_id: customer.id,
            customer_name: customerName,
            customer_phone: customerPhone,
            customer_address: customerAddress,
            payment_method: paymentElement.value,
            total_amount: totalAmount,

            items: cart.map(item => ({
                product_id: item.id,
                quantity: item.quantity,
                size: item.selectedSize || null
            }))
        };

        try {
            const response = await fetch(ORDER_API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(orderData)
            });

            const result = await getResponseData(response);

            if (!response.ok) {
                throw new Error(result.error || "Order placement failed");
            }

            alert("Order placed successfully!");

            cart = [];
            updateCart();

            checkoutForm.reset();
            closeCheckout();

            const cartPanel = document.getElementById("cart-panel");

            if (cartPanel) {
                cartPanel.style.display = "none";
            }

            if (
                document.getElementById("my-orders-section")?.style.display === "block"
            ) {
                loadMyOrders();
            }

        } catch (error) {
            console.error("Order error:", error);
            alert(error.message);
        }
    });
}


// ======================================
// 19. OPEN LOGIN / REGISTER
// ======================================

function openAuth(type) {
    const authSection = document.getElementById("auth-section");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    if (type !== "login" && type !== "register") return;

    hideAccountSections();

    if (authSection) {
        authSection.style.display = "block";
        authSection.scrollIntoView({ behavior: "smooth" });
    }

    if (type === "login") {
        if (loginForm) loginForm.style.display = "block";
        if (registerForm) registerForm.style.display = "none";
    } else {
        if (loginForm) loginForm.style.display = "none";
        if (registerForm) registerForm.style.display = "block";
    }
}


// ======================================
// 20. CUSTOMER REGISTRATION
// ======================================

async function registerCustomer() {
    const name = document.getElementById("register-name").value.trim();
    const email = document.getElementById("register-email").value.trim();
    const password = document.getElementById("register-password").value;

    if (!name || !email || !password) {
        alert("Please fill all registration details.");
        return;
    }

    if (password.length < 8) {
        alert("Password must contain at least 8 characters.");
        return;
    }

    try {
        const response = await fetch(REGISTER_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: name,
                email: email,
                password: password
            })
        });

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Registration failed");
        }

        alert("Registration successful! Please login.");

        document.getElementById("register-name").value = "";
        document.getElementById("register-email").value = "";
        document.getElementById("register-password").value = "";

        openAuth("login");

    } catch (error) {
        console.error("Registration error:", error);
        alert(error.message);
    }
}


// ======================================
// 21. CUSTOMER LOGIN
// ======================================

async function loginCustomer() {
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    if (!email || !password) {
        alert("Please enter email and password.");
        return;
    }

    try {
        const response = await fetch(LOGIN_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Login failed");
        }

        if (!result.customer || !result.customer.id) {
            console.error("Unexpected login response:", result);
            throw new Error("Customer details were not returned correctly.");
        }

        localStorage.setItem("customer", JSON.stringify(result.customer));

        alert("Login successful!");

        document.getElementById("login-email").value = "";
        document.getElementById("login-password").value = "";

        updateLoginUI();

        const authSection = document.getElementById("auth-section");

        if (authSection) {
            authSection.style.display = "none";
        }

    } catch (error) {
        console.error("Login error:", error);
        alert(error.message);
    }
}


// ======================================
// 22. UPDATE LOGIN UI
// ======================================

function updateLoginUI() {
    const customer = getCustomer();

    const loginButton = document.getElementById("login-btn");
    const logoutButton = document.getElementById("logout-btn");
    const userName = document.getElementById("user-name");

    if (customer && customer.id) {
        if (loginButton) loginButton.style.display = "none";
        if (logoutButton) logoutButton.style.display = "inline-block";

        if (userName) {
            userName.textContent = "Welcome, " + (customer.name || "Customer");
        }
    } else {
        if (loginButton) loginButton.style.display = "inline-block";
        if (logoutButton) logoutButton.style.display = "none";
        if (userName) userName.textContent = "";
    }
}


// ======================================
// 23. HIDE ACCOUNT SECTIONS
// ======================================

function hideAccountSections() {
    const sections = [
        "my-orders-section",
        "my-profile-section",
        "my-addresses-section",
        "my-wishlist-section",
        "product-reviews-section"
    ];

    sections.forEach(id => {
        const section = document.getElementById(id);

        if (section) {
            section.style.display = "none";
        }
    });
}


// ======================================
// 24. CUSTOMER LOGOUT
// ======================================

function logout() {
    const confirmLogout = confirm("Are you sure you want to logout?");

    if (!confirmLogout) return;

    localStorage.removeItem("customer");

    customerAddresses = [];
    editingAddressId = null;

    hideAccountSections();

    const authSection = document.getElementById("auth-section");

    if (authSection) {
        authSection.style.display = "none";
    }

    updateLoginUI();

    alert("Logged out successfully.");
}


// ======================================
// 25. DELETE / CANCEL CUSTOMER ORDER
// ======================================

async function deleteOrder(orderId) {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login first.");
        openAuth("login");
        return;
    }

    const confirmed = confirm("Are you sure you want to cancel this order?");

    if (!confirmed) return;

    try {
        const response = await fetch(`${ORDER_API_URL}/${orderId}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                customer_id: customer.id
            })
        });

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to cancel order");
        }

        alert("Order cancelled successfully!");

        await loadMyOrders();

    } catch (error) {
        console.error("Delete order error:", error);
        alert(error.message);
    }
}


// ======================================
// 26. LOAD CUSTOMER ORDERS
// ======================================

async function loadMyOrders() {
    const customer = getCustomer();
    const ordersContainer = document.getElementById("my-orders");

    if (!ordersContainer) {
        console.error("HTML element #my-orders not found.");
        return;
    }

    if (!customer || !customer.id) {
        ordersContainer.innerHTML =
            "<p>Please login to view your orders.</p>";
        return;
    }

    ordersContainer.innerHTML = "<p>Loading your orders...</p>";

    try {
        const response = await fetch(
            `${MY_ORDERS_API_URL}/${encodeURIComponent(customer.id)}`,
            { cache: "no-store" }
        );

        const orders = await getResponseData(response);

        if (!response.ok) {
            throw new Error(orders.error || "Unable to load orders");
        }

        if (!Array.isArray(orders)) {
            throw new Error("Invalid orders API response. Expected an array.");
        }

        if (orders.length === 0) {
            ordersContainer.innerHTML = `
                <div class="empty-orders">
                    <h3>No orders found</h3>
                    <p>You haven't placed any orders yet.</p>
                </div>
            `;
            return;
        }

        ordersContainer.innerHTML = "";

        orders.forEach(order => {
            const status = String(
                order.order_status || order.status || "Pending"
            ).trim();

            const normalizedStatus = normalizeStatus(status);
            const statusClass = normalizedStatus.replace(/\s+/g, "-");
            const canCancel = normalizedStatus === "pending";

            const parsedDate = order.order_date
                ? new Date(order.order_date)
                : null;

            const orderDate = parsedDate && !isNaN(parsedDate.getTime())
                ? parsedDate.toLocaleString("en-IN")
                : escapeHTML(order.order_date || "Date unavailable");

            let itemsHTML = "";

            if (Array.isArray(order.items)) {
                order.items.forEach(item => {
                    const price = Number(item.price) || 0;
                    const quantity = Number(item.quantity) || 0;
                    const itemTotal = price * quantity;

                    const imageHTML = item.image
                        ? `
                            <img
                                src="${escapeHTML(item.image)}"
                                alt="${escapeHTML(item.product_name)}"
                                class="ordered-product-image"
                                onerror="this.style.display='none'"
                            >
                        `
                        : `<div class="ordered-product-placeholder">No Image</div>`;

                    itemsHTML += `
                        <div class="ordered-product">
                            ${imageHTML}

                            <div class="ordered-product-info">
                                <h4>${escapeHTML(item.product_name)}</h4>

                                ${item.size
                                    ? `<p>Size: ${escapeHTML(item.size)}</p>`
                                    : ""}

                                <p>Quantity: ${quantity}</p>
                                <p>Price: ₹${price.toFixed(2)}</p>
                            </div>

                            <div class="ordered-product-total">
                                ₹${itemTotal.toFixed(2)}
                            </div>
                        </div>
                    `;
                });
            }

            const orderHTML = `
                <div class="order-card">
                    <div class="order-card-header">
                        <div>
                            <h3>Order #${escapeHTML(order.id)}</h3>
                            <p>Placed on: ${orderDate}</p>
                        </div>

                        <span class="order-status ${escapeHTML(statusClass)}">
                            ${escapeHTML(status)}
                        </span>
                    </div>

                    <div class="order-products">
                        ${itemsHTML || "<p>No product details available.</p>"}
                    </div>

                    <div class="order-card-footer">
                        <div class="order-payment">
                            <p>
                                <strong>Payment Method:</strong>
                                ${escapeHTML(order.payment_method || "Not available")}
                            </p>
                        </div>

                        <div class="order-total">
                            <span>Total Amount</span>
                            <strong>
                                ₹${(Number(order.total_amount) || 0).toFixed(2)}
                            </strong>
                        </div>
                    </div>

                    ${canCancel ? `
                        <div class="order-actions">
                            <button
                                type="button"
                                class="cancel-order-btn"
                                onclick="deleteOrder(${Number(order.id)})"
                            >
                                Cancel Order
                            </button>
                        </div>
                    ` : ""}
                </div>
            `;

            ordersContainer.insertAdjacentHTML("beforeend", orderHTML);
        });

    } catch (error) {
        console.error("My Orders error:", error);

        ordersContainer.innerHTML = `
            <p class="order-error">
                Unable to load orders: ${escapeHTML(error.message)}
            </p>
        `;
    }
}


// ======================================
// 27. SHOW MY ORDERS
// ======================================

function showMyOrders() {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login to view your orders.");
        openAuth("login");
        return;
    }

    const section = document.getElementById("my-orders-section");

    hideAccountSections();

    const authSection = document.getElementById("auth-section");

    if (authSection) authSection.style.display = "none";

    if (section) {
        section.style.display = "block";

        loadMyOrders();

        section.scrollIntoView({ behavior: "smooth" });
    }
}


// ======================================
// 28. CUSTOMER PROFILE
// ======================================

async function showMyProfile() {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login to view your profile.");
        openAuth("login");
        return;
    }

    hideAccountSections();

    const authSection = document.getElementById("auth-section");
    const profileSection = document.getElementById("my-profile-section");
    const profileDetails = document.getElementById("profile-details");

    if (authSection) authSection.style.display = "none";

    if (!profileSection || !profileDetails) {
        console.error("Profile HTML elements are missing.");
        return;
    }

    profileSection.style.display = "block";
    profileDetails.innerHTML = "<p>Loading your profile...</p>";

    profileSection.scrollIntoView({ behavior: "smooth" });

    await loadCustomerProfile();
}

async function loadCustomerProfile() {
    const customer = getCustomer();

    if (!customer || !customer.id) return;

    const profileDetails = document.getElementById("profile-details");

    if (!profileDetails) return;

    try {
        const response = await fetch(
            `${getCustomerApiUrl(customer.id)}/profile`,
            { cache: "no-store" }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to load profile");
        }

        const profile = result.customer || result;

        const updatedCustomer = {
            ...customer,
            ...profile
        };

        localStorage.setItem(
            "customer",
            JSON.stringify(updatedCustomer)
        );

        updateLoginUI();

        renderCustomerProfile(updatedCustomer);

    } catch (error) {
        console.error("Profile loading error:", error);

        profileDetails.innerHTML = `
            <p>Unable to load profile: ${escapeHTML(error.message)}</p>

            <button type="button" onclick="loadCustomerProfile()">
                Try Again
            </button>
        `;
    }
}

function renderCustomerProfile(customer) {
    const profileDetails = document.getElementById("profile-details");

    if (!profileDetails) return;

    profileDetails.innerHTML = `
        <div class="order-card">
            <h3>Customer Details</h3>

            <p>
                <strong>Customer ID:</strong>
                ${escapeHTML(customer.id)}
            </p>

            <form id="profile-update-form">

                <label for="profile-name">Full Name</label>

                <input
                    type="text"
                    id="profile-name"
                    value="${escapeHTML(customer.name || "")}"
                    required
                >

                <label for="profile-email">Email</label>

                <input
                    type="email"
                    id="profile-email"
                    value="${escapeHTML(customer.email || "")}"
                    disabled
                >

                <label for="profile-mobile">Mobile Number</label>

                <input
                    type="tel"
                    id="profile-mobile"
                    value="${escapeHTML(customer.mobile_number || "")}"
                    maxlength="10"
                    pattern="[0-9]{10}"
                    placeholder="Enter 10-digit mobile number"
                    required
                >

                <button type="submit">Update Profile</button>

            </form>

            <p id="profile-message"></p>

            <button
                type="button"
                onclick="openAddresses()"
            >
                Manage Saved Addresses
            </button>
        </div>
    `;

    document.getElementById("profile-update-form")
        ?.addEventListener("submit", updateCustomerProfile);
}


// ======================================
// 29. UPDATE CUSTOMER PROFILE
// ======================================

async function updateCustomerProfile(event) {
    event.preventDefault();

    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login first.");
        return;
    }

    const name = document.getElementById("profile-name").value.trim();
    const mobile = document.getElementById("profile-mobile").value.trim();

    const message = document.getElementById("profile-message");

    if (!name || !/^[0-9]{10}$/.test(mobile)) {
        alert("Enter a valid name and 10-digit mobile number.");
        return;
    }

    try {
        const response = await fetch(
            `${getCustomerApiUrl(customer.id)}/profile`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: name,
                    mobile_number: mobile
                })
            }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Profile update failed");
        }

        const updatedCustomer = {
            ...customer,
            ...(result.customer || result),
            name: name,
            mobile_number: mobile
        };

        localStorage.setItem(
            "customer",
            JSON.stringify(updatedCustomer)
        );

        updateLoginUI();

        if (message) {
            message.textContent = "Profile updated successfully!";
            message.style.color = "green";
        }

        alert("Profile updated successfully!");

    } catch (error) {
        console.error("Profile update error:", error);

        if (message) {
            message.textContent = error.message;
            message.style.color = "red";
        } else {
            alert(error.message);
        }
    }
}


// ======================================
// 30. HOME - CUSTOMER ADDRESSES
// ======================================

async function openAddresses() {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login to view your addresses.");
        openAuth("login");
        return;
    }

    hideAccountSections();

    const authSection = document.getElementById("auth-section");
    const addressSection = document.getElementById("my-addresses-section");

    if (authSection) {
        authSection.style.display = "none";
    }

    if (!addressSection) {
        console.error("Address section not found in HTML.");
        return;
    }

    addressSection.style.display = "block";

    addressSection.scrollIntoView({
        behavior: "smooth"
    });

    await loadCustomerAddresses();

    // Get the latest customer details from localStorage.
    const latestCustomer = getCustomer() || customer;

    const details = document.getElementById("address-customer-details");

    if (details) {
        details.innerHTML = `
            <h3>${escapeHTML(latestCustomer.name || "Customer")}</h3>
            <p>${escapeHTML(latestCustomer.email || "")}</p>
            <p>
                Mobile:
                ${escapeHTML(latestCustomer.mobile_number || "Not added")}
            </p>
        `;
    }

    refreshAddressList();
}


// ======================================
// 31. SHOW ADDRESS FORM
// ======================================

function showAddressForm() {
    const container = document.getElementById("address-form-container");
    const form = document.getElementById("address-form");

    if (!container || !form) {
        console.error("Address form container or form not found.");
        return;
    }

    // Clear the form only when opening a new address form.
    resetAddressForm();

    container.style.display = "block";

    container.scrollIntoView({
        behavior: "smooth"
    });
}


// ======================================
// 32. CLOSE ADDRESS FORM
// ======================================

function closeAddressForm() {
    const container = document.getElementById("address-form-container");

    if (container) {
        container.style.display = "none";
    }

    resetAddressForm();
}


// ======================================
// 33. LOAD CUSTOMER ADDRESSES
// ======================================

async function loadCustomerAddresses() {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        customerAddresses = [];
        return;
    }

    try {
        const response = await fetch(
            `${getCustomerApiUrl(customer.id)}/addresses`,
            { cache: "no-store" }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to load addresses");
        }

        if (Array.isArray(result)) {
            customerAddresses = result;
        } else if (Array.isArray(result.addresses)) {
            customerAddresses = result.addresses;
        } else {
            customerAddresses = [];
        }

    } catch (error) {
        console.error("Address loading error:", error);
        customerAddresses = [];

        const container = document.getElementById("saved-addresses");

        if (container) {
            container.innerHTML =
                `<p>Unable to load addresses: ${escapeHTML(error.message)}</p>`;
        }
    }
}


// ======================================
// 34. DISPLAY SAVED ADDRESSES
// ======================================

function renderAddressListHTML() {
    if (!customerAddresses.length) {
        return `
            <p>No saved addresses found.</p>
            <p>Add your first delivery address below.</p>
        `;
    }

    return customerAddresses.map(address => `
        <div class="saved-address-card">

            <h4>${escapeHTML(address.address_type || "Home")} Address</h4>

            <p>
                <strong>${escapeHTML(address.full_name)}</strong>
            </p>

            <p>Mobile: ${escapeHTML(address.mobile_number)}</p>

            <p>${escapeHTML(address.address)}</p>

            <p>
                ${escapeHTML(address.city)},
                ${escapeHTML(address.state)} -
                ${escapeHTML(address.pincode)}
            </p>

            <button
                type="button"
                onclick="editCustomerAddress(${Number(address.id)})"
            >
                Edit
            </button>

            <button
                type="button"
                onclick="deleteCustomerAddress(${Number(address.id)})"
            >
                Delete
            </button>

        </div>
    `).join("");
}


// ======================================
// 35. REFRESH ADDRESS LIST
// ======================================

function refreshAddressList() {
    const addressesHTML = renderAddressListHTML();

    const addressesContainer = document.getElementById("saved-addresses");
    const profileAddressContainer =
        document.getElementById("saved-addresses-list");

    if (addressesContainer) {
        addressesContainer.innerHTML = addressesHTML;
    }

    if (profileAddressContainer) {
        profileAddressContainer.innerHTML = addressesHTML;
    }
}


// ======================================
// 36. ADD OR UPDATE CUSTOMER ADDRESS
// ======================================

async function saveCustomerAddress(event) {
    event.preventDefault();

    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login first.");
        return;
    }

    // Read the hidden address ID from HTML.
    // If it contains an ID, this is an edit operation.
    const hiddenId = document.getElementById("address-id")?.value || "";

    const isEditing = hiddenId !== "";

    editingAddressId = isEditing ? Number(hiddenId) : null;

    const addressData = {
        full_name: document.getElementById("address-name").value.trim(),
        mobile_number: document.getElementById("address-phone").value.trim(),
        address: document.getElementById("address-full").value.trim(),
        city: document.getElementById("address-city").value.trim(),
        state: document.getElementById("address-state").value.trim(),
        pincode: document.getElementById("address-pincode").value.trim(),
        address_type: document.getElementById("address-label").value
    };

    if (!/^[0-9]{10}$/.test(addressData.mobile_number)) {
        alert("Enter a valid 10-digit mobile number.");
        return;
    }

    if (!/^[0-9]{6}$/.test(addressData.pincode)) {
        alert("Enter a valid 6-digit PIN code.");
        return;
    }

    if (
        !addressData.full_name ||
        !addressData.address ||
        !addressData.city ||
        !addressData.state
    ) {
        alert("Please fill all address details.");
        return;
    }

    const url = isEditing
        ? `${getCustomerApiUrl(customer.id)}/addresses/${editingAddressId}`
        : `${getCustomerApiUrl(customer.id)}/addresses`;

    try {
        const response = await fetch(url, {
            method: isEditing ? "PUT" : "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(addressData)
        });

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to save address");
        }

        alert(
            isEditing
                ? "Address updated successfully!"
                : "Address added successfully!"
        );

        editingAddressId = null;

        await loadCustomerAddresses();

        refreshAddressList();

        // Close and clear the address form.
        closeAddressForm();

        // Refresh saved addresses in checkout.
        await loadCheckoutAddresses();

    } catch (error) {
        console.error("Save address error:", error);

        const message = document.getElementById("address-message");

        if (message) {
            message.textContent = error.message;
            message.style.color = "red";
        } else {
            alert(error.message);
        }
    }
}


// ======================================
// 37. EDIT CUSTOMER ADDRESS
// ======================================

function editCustomerAddress(addressId) {
    const address = customerAddresses.find(
        item => Number(item.id) === Number(addressId)
    );

    if (!address) {
        alert("Address not found.");
        return;
    }

    const container = document.getElementById("address-form-container");
    const form = document.getElementById("address-form");

    if (!container || !form) {
        alert("Address form not found in HTML.");
        return;
    }

    // Store the address ID in the hidden HTML input.
    document.getElementById("address-id").value = address.id;

    // Fill the form with the selected address.
    document.getElementById("address-name").value =
        address.full_name || "";

    document.getElementById("address-phone").value =
        address.mobile_number || "";

    document.getElementById("address-full").value =
        address.address || "";

    document.getElementById("address-city").value =
        address.city || "";

    document.getElementById("address-state").value =
        address.state || "";

    document.getElementById("address-pincode").value =
        address.pincode || "";

    document.getElementById("address-label").value =
        address.address_type || "Home";

    editingAddressId = Number(address.id);

    // Update form heading and button.
    const heading = document.getElementById("address-form-title");

    const submitButton = document.querySelector(
        '#address-form button[type="submit"]'
    );

    if (heading) {
        heading.textContent = "Edit Address";
    }

    if (submitButton) {
        submitButton.textContent = "Update Address";
    }

    // Show the form container.
    container.style.display = "block";

    container.scrollIntoView({
        behavior: "smooth"
    });
}


// ======================================
// 38. CANCEL ADDRESS EDIT
// ======================================

function cancelAddressEdit() {
    closeAddressForm();
}


// ======================================
// 39. RESET ADDRESS FORM
// ======================================

function resetAddressForm() {
    const form = document.getElementById("address-form");

    if (form) {
        form.reset();
    }

    const hiddenId = document.getElementById("address-id");
    const heading = document.getElementById("address-form-title");

    const submitButton = document.querySelector(
        '#address-form button[type="submit"]'
    );

    const message = document.getElementById("address-message");

    if (hiddenId) {
        hiddenId.value = "";
    }

    if (heading) {
        heading.textContent = "Add New Address";
    }

    if (submitButton) {
        submitButton.textContent = "Save Address";
    }

    if (message) {
        message.textContent = "";
    }

    editingAddressId = null;
}


// ======================================
// 40. DELETE CUSTOMER ADDRESS
// ======================================

async function deleteCustomerAddress(addressId) {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login first.");
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to delete this address?"
    );

    if (!confirmed) return;

    try {
        const response = await fetch(
            `${getCustomerApiUrl(customer.id)}/addresses/${addressId}`,
            {
                method: "DELETE"
            }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to delete address");
        }

        alert("Address deleted successfully!");

        await loadCustomerAddresses();

        refreshAddressList();

        await loadCheckoutAddresses();

    } catch (error) {
        console.error("Delete address error:", error);
        alert(error.message);
    }
}


// ======================================
// 41. CHECKOUT SAVED ADDRESS SELECTOR
// ======================================

async function loadCheckoutAddresses() {
    const customer = getCustomer();

    if (!customer || !customer.id) return;

    await loadCustomerAddresses();

    const checkoutForm = document.getElementById("checkout-form");

    if (!checkoutForm) return;

    let selector = document.getElementById("saved-address-select");

    if (!selector) {
        selector = document.createElement("select");
        selector.id = "saved-address-select";

        const label = document.createElement("label");
        label.htmlFor = "saved-address-select";
        label.textContent = "Choose a Saved Delivery Address";

        const addressInput = document.getElementById("customer-address");

        if (addressInput && addressInput.parentNode) {
            addressInput.parentNode.insertBefore(label, addressInput);
            addressInput.parentNode.insertBefore(selector, addressInput);
        } else {
            checkoutForm.prepend(label, selector);
        }

        selector.addEventListener("change", selectCheckoutAddress);
    }

    selector.innerHTML = `
        <option value="">
            Enter a new address or select a saved address
        </option>

        ${customerAddresses.map(address => `
            <option value="${Number(address.id)}">
                ${escapeHTML(address.address_type || "Address")} -
                ${escapeHTML(address.city)} -
                ${escapeHTML(address.pincode)}
            </option>
        `).join("")}
    `;

    const nameInput = document.getElementById("customer-name");
    const phoneInput = document.getElementById("customer-phone");

    if (nameInput && !nameInput.value) {
        nameInput.value = customer.name || "";
    }

    if (phoneInput && !phoneInput.value) {
        phoneInput.value = customer.mobile_number || "";
    }
}


// ======================================
// 42. FILL CHECKOUT FROM SELECTED ADDRESS
// ======================================

function selectCheckoutAddress() {
    const selector = document.getElementById("saved-address-select");

    if (!selector || !selector.value) return;

    const address = customerAddresses.find(
        item => Number(item.id) === Number(selector.value)
    );

    if (!address) return;

    const nameInput = document.getElementById("customer-name");
    const phoneInput = document.getElementById("customer-phone");
    const addressInput = document.getElementById("customer-address");

    if (nameInput) {
        nameInput.value = address.full_name || "";
    }

    if (phoneInput) {
        phoneInput.value = address.mobile_number || "";
    }

    if (addressInput) {
        addressInput.value =
            `${address.address}, ${address.city}, ${address.state} - ${address.pincode}`;
    }
}


// ======================================
// 43. HIDE MY ORDERS
// ======================================

function hideMyOrders() {
    const section = document.getElementById("my-orders-section");

    if (section) {
        section.style.display = "none";
    }
}


// ======================================
// 44. PRODUCT REVIEWS & RATINGS
// ======================================

async function showProductReviews(productId) {
    const customer = getCustomer();

    selectedReviewProductId = Number(productId);

    const product =
        products.find(p => Number(p.id) === selectedReviewProductId) ||
        wishlist.find(p => Number(p.id) === selectedReviewProductId);

    if (!product) {
        alert("Product not found.");
        return;
    }

    const reviewsSection =
        document.getElementById("product-reviews-section");

    const productName =
        document.getElementById("review-product-name");

    const reviewMessage =
        document.getElementById("review-message");

    const reviewText =
        document.getElementById("review-text");

    const reviewRating =
        document.getElementById("review-rating");

    if (!reviewsSection) return;

    hideAccountSections();

    const authSection = document.getElementById("auth-section");
    const cartPanel = document.getElementById("cart-panel");
    const checkoutPage = document.getElementById("checkout-page");

    if (authSection) authSection.style.display = "none";
    if (cartPanel) cartPanel.style.display = "none";
    if (checkoutPage) checkoutPage.style.display = "none";

    if (productName) {
        productName.textContent = product.name + " - Reviews";
    }

    if (reviewMessage) reviewMessage.textContent = "";
    if (reviewText) reviewText.value = "";
    if (reviewRating) reviewRating.value = "5";

    reviewsSection.style.display = "block";

    reviewsSection.scrollIntoView({ behavior: "smooth" });

    if (!customer || !customer.id) {
        if (reviewMessage) {
            reviewMessage.textContent = "Please login to submit a review.";
        }
    }

    await loadProductReviews(selectedReviewProductId);
}


// LOAD PRODUCT REVIEWS

async function loadProductReviews(productId) {
    const reviewsList = document.getElementById("reviews-list");
    const averageRating = document.getElementById("average-rating");
    const reviewCount = document.getElementById("review-count");

    if (!reviewsList) return;

    reviewsList.innerHTML = "<p>Loading reviews...</p>";

    try {
        const response = await fetch(
            `${REVIEWS_API_URL}/${productId}/reviews`,
            { cache: "no-store" }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Unable to load reviews");
        }

        if (averageRating) {
            averageRating.textContent =
                Number(result.average_rating).toFixed(1) + " ★";
        }

        if (reviewCount) {
            reviewCount.textContent = `${result.review_count} Reviews`;
        }

        reviewsList.innerHTML = "";

        if (!Array.isArray(result.reviews) || result.reviews.length === 0) {
            reviewsList.innerHTML =
                "<p>No reviews yet. Be the first to review this product!</p>";
            return;
        }

        result.reviews.forEach(item => {
            const rating = Math.max(
                0,
                Math.min(5, Number(item.rating) || 0)
            );

            const stars = "★".repeat(rating) + "☆".repeat(5 - rating);

            const date = item.created_at
                ? new Date(item.created_at).toLocaleDateString("en-IN")
                : "Date unavailable";

            reviewsList.insertAdjacentHTML(
                "beforeend",
                `
                <div class="review-card">
                    <h4>${escapeHTML(item.customer_name)}</h4>

                    <div class="review-stars">${stars}</div>

                    <p>${escapeHTML(item.review || "No written comment.")}</p>

                    <p class="review-date">${escapeHTML(date)}</p>
                </div>
                `
            );
        });

    } catch (error) {
        console.error("Review loading error:", error);

        reviewsList.innerHTML =
            `<p>Unable to load reviews: ${escapeHTML(error.message)}</p>`;
    }
}


// SUBMIT PRODUCT REVIEW

async function submitProductReview() {
    const customer = getCustomer();

    if (!customer || !customer.id) {
        alert("Please login before submitting a review.");
        openAuth("login");
        return;
    }

    if (!selectedReviewProductId) {
        alert("Please select a product first.");
        return;
    }

    const rating = Number(
        document.getElementById("review-rating").value
    );

    const review = document.getElementById("review-text").value.trim();

    const message = document.getElementById("review-message");

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        alert("Please select a valid rating.");
        return;
    }

    if (review.length > 2000) {
        alert("Review must be under 2000 characters.");
        return;
    }

    try {
        const response = await fetch(
            `${REVIEWS_API_URL}/${selectedReviewProductId}/reviews`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    customer_id: customer.id,
                    rating: rating,
                    review: review
                })
            }
        );

        const result = await getResponseData(response);

        if (!response.ok) {
            throw new Error(result.error || "Review submission failed");
        }

        if (message) {
            message.textContent = "Review submitted successfully!";
            message.style.color = "green";
        }

        document.getElementById("review-text").value = "";

        await loadProductReviews(selectedReviewProductId);

        loadProductCardRating(selectedReviewProductId);
        loadWishlistCardRating(selectedReviewProductId);

    } catch (error) {
        console.error("Review submission error:", error);

        if (message) {
            message.textContent = error.message;
            message.style.color = "red";
        }
    }
}


// CLOSE PRODUCT REVIEWS

function closeProductReviews() {
    const section = document.getElementById("product-reviews-section");

    if (section) {
        section.style.display = "none";
    }

    selectedReviewProductId = null;

    document.querySelector("main")?.scrollIntoView({
        behavior: "smooth"
    });
}


// ======================================
// 45. INITIALIZE WEBSITE
// ======================================

document.addEventListener("DOMContentLoaded", function () {
    console.log("ShopEasy initialized");

    updateLoginUI();

    loadProducts();

    updateCart();

    initializeSearch();

    initializeCheckout();

    // Connect the address form to the save function.
    const addressForm = document.getElementById("address-form");

    if (addressForm) {
        addressForm.addEventListener("submit", saveCustomerAddress);
    }
});
