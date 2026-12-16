
const API = "https://shop-easybackend.onrender.com/api/admin";
const PRODUCT_API = "https://shop-easybackend.onrender.com/api/products";

let allProducts = [];

// ======================================
// 1. DASHBOARD
// ======================================

async function loadDashboard() {
    try {
        const response = await fetch(`${API}/dashboard`);
        if (!response.ok) throw new Error("Dashboard API failed");

        const data = await response.json();

        document.getElementById("total-products").textContent = data.total_products;
        document.getElementById("total-customers").textContent = data.total_customers;
        document.getElementById("total-orders").textContent = data.total_orders;
        document.getElementById("total-sales").textContent =
            "₹" + Number(data.total_sales).toFixed(2);
    } catch (error) {
        console.error(error);
    }
}

// ======================================
// 2. CUSTOMERS
// ======================================

async function loadCustomers() {
    try {
        const response = await fetch(`${API}/customers`);
        if (!response.ok) throw new Error("Customers API failed");

        const customers = await response.json();
        const table = document.getElementById("customers-table");

        if (!table) return;

        table.innerHTML = customers.map(customer => `
            <tr>
                <td>${customer.id}</td>
                <td>${customer.name ?? ""}</td>
                <td>${customer.email ?? ""}</td>
                <td>${customer.phone ?? ""}</td>
            </tr>
        `).join("");
    } catch (error) {
        console.error(error);
    }
}

// ======================================
// 3. ORDERS
// ======================================

async function loadOrders() {
    try {
        const response = await fetch(`${API}/orders`);
        if (!response.ok) throw new Error("Orders API failed");

        const orders = await response.json();
        const table = document.getElementById("orders-table");

        if (!table) return;

        table.innerHTML = orders.map(order => `
            <tr>
                <td>${order.id}</td>
                <td>${order.customer_name ?? ""}</td>
                <td>${order.customer_phone ?? ""}</td>
                <td>${order.payment_method ?? ""}</td>
                <td>₹${Number(order.total_amount).toFixed(2)}</td>
                <td>
                    <select onchange="updateOrderStatus(${order.id}, this.value)">
                        <option value="Pending" ${order.order_status === "Pending" ? "selected" : ""}>Pending</option>
                        <option value="Shipped" ${order.order_status === "Shipped" ? "selected" : ""}>Shipped</option>
                        <option value="Delivered" ${order.order_status === "Delivered" ? "selected" : ""}>Delivered</option>
                        <option value="Cancelled" ${order.order_status === "Cancelled" ? "selected" : ""}>Cancelled</option>
                    </select>
                </td>
                <td>${order.order_date ?? ""}</td>
            </tr>
        `).join("");
    } catch (error) {
        console.error(error);
    }
}

// ======================================
// 4. UPDATE ORDER STATUS
// ======================================

async function updateOrderStatus(orderId, newStatus) {
    try {
        const response = await fetch(`${API}/orders/${orderId}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: newStatus })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Update failed");

        alert("Order status updated!");
        await loadOrders();
    } catch (error) {
        alert(error.message);
        await loadOrders();
    }
}

// ======================================
// 5. CLOTHING SIZE CHECKBOX
// ======================================

const hasSizesCheckbox = document.getElementById("has-sizes");
const sizeStockSection = document.getElementById("size-stock-section");
const normalStockSection = document.getElementById("normal-stock-section");
const normalStockInput = document.getElementById("product-stock");

if (hasSizesCheckbox) {
    hasSizesCheckbox.addEventListener("change", function () {
        const enabled = this.checked;

        sizeStockSection.style.display = enabled ? "block" : "none";
        normalStockSection.style.display = enabled ? "none" : "block";

        normalStockInput.required = !enabled;
    });
}

// ======================================
// 6. ADD PRODUCT
// ======================================

const addProductForm = document.getElementById("add-product-form");

if (addProductForm) {
    addProductForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const hasSizes = document.getElementById("has-sizes").checked;

        const product = {
            name: document.getElementById("product-name").value.trim(),
            category: document.getElementById("product-category").value.trim(),
            price: Number(document.getElementById("product-price").value),
            image: document.getElementById("product-image").value.trim(),
            description: document.getElementById("product-description").value.trim()
        };

        if (hasSizes) {
            const sizes = ["S", "M", "L", "XL", "XXL"];

            product.sizes = sizes.map(size => ({
                size: size,
                stock: Number(document.getElementById(`stock-${size}`).value)
            }));

            const invalidSize = product.sizes.some(item =>
                !Number.isInteger(item.stock) || item.stock < 0
            );

            if (invalidSize) {
                alert("Please enter valid stock quantities for all sizes.");
                return;
            }

            if (!product.sizes.some(item => item.stock > 0)) {
                alert("Enter stock for at least one size.");
                return;
            }
        } else {
            product.stock = Number(normalStockInput.value);

            if (!Number.isInteger(product.stock) || product.stock < 0) {
                alert("Please enter a valid stock quantity.");
                return;
            }
        }

        try {
            const response = await fetch(PRODUCT_API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(product)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to add product");
            }

            alert("Product added successfully!");

            addProductForm.reset();

            if (sizeStockSection) sizeStockSection.style.display = "none";
            if (normalStockSection) normalStockSection.style.display = "block";
            if (normalStockInput) normalStockInput.required = true;

            await loadProducts();
            await loadDashboard();

        } catch (error) {
            alert(error.message);
        }
    });
}

// ======================================
// 7. STOCK STATUS
// ======================================

function getStockStatus(stock) {
    const quantity = Number(stock) || 0;

    if (quantity <= 0) {
        return `<span class="stock-status out-of-stock">Out of Stock (${quantity})</span>`;
    }

    if (quantity <= 5) {
        return `<span class="stock-status low-stock">Low Stock (${quantity})</span>`;
    }

    return `<span class="stock-status in-stock">In Stock (${quantity})</span>`;
}

// ======================================
// 8. DISPLAY PRODUCTS
// ======================================

function displayProducts(products) {
    const table = document.getElementById("products-table");
    if (!table) return;

    if (products.length === 0) {
        table.innerHTML = `<tr><td colspan="7">No products found</td></tr>`;
        return;
    }

    table.innerHTML = products.map(product => {
        const sizes = product.sizes || [];

        const sizeText = sizes.length
            ? `<br><small>Sizes: ${sizes.map(s => `${s.size} (${s.stock})`).join(", ")}</small>`
            : "";

        return `
            <tr>
                <td>${product.id}</td>
                <td>
                    ${
                        product.image
                        ? `<img src="${product.image}" alt="${product.name}"
                               class="admin-product-image"
                               onerror="this.style.display='none'">`
                        : "No image"
                    }
                </td>
                <td>${product.name}</td>
                <td>${product.category}</td>
                <td>₹${Number(product.price).toFixed(2)}</td>
                <td>${getStockStatus(product.stock)}${sizeText}</td>
                <td>
                    <button onclick="editProduct(${product.id})">Edit</button>
                    <button onclick="deleteProduct(${product.id})">Delete</button>
                </td>
            </tr>
        `;
    }).join("");
}

// ======================================
// 9. LOAD PRODUCTS
// ======================================

async function loadProducts() {
    try {
        const response = await fetch(PRODUCT_API);
        if (!response.ok) throw new Error("Unable to load products");

        allProducts = await response.json();

        filterAdminProducts();
        loadStockAlerts();
    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

// ======================================
// 10. STOCK ALERTS
// ======================================

function loadStockAlerts() {
    const lowStockCount = allProducts.filter(product => {
        const stock = Number(product.stock) || 0;
        return stock >= 1 && stock <= 5;
    }).length;

    const outOfStockCount = allProducts.filter(product => {
        const stock = Number(product.stock) || 0;
        return stock <= 0;
    }).length;

    const lowElement = document.getElementById("low-stock-count");
    const outElement = document.getElementById("out-of-stock-count");

    if (lowElement) lowElement.textContent = lowStockCount;
    if (outElement) outElement.textContent = outOfStockCount;
}

// ======================================
// 11. SALES ANALYTICS
// ======================================

let monthlySalesChart = null;

async function loadSalesAnalytics() {
    try {
        const response = await fetch(`${API}/analytics`);
        if (!response.ok) throw new Error("Unable to load sales analytics");

        const data = await response.json();

        document.getElementById("analytics-revenue").textContent =
            "₹" + Number(data.summary.total_revenue).toFixed(2);

        document.getElementById("analytics-completed-orders").textContent =
            data.summary.completed_orders;

        document.getElementById("analytics-valid-orders").textContent =
            data.summary.valid_orders;

        const months = data.monthly_sales.map(item => item.month_name);
        const revenues = data.monthly_sales.map(item => item.revenue);

        const chartCanvas = document.getElementById("monthlySalesChart");

        if (chartCanvas && typeof Chart !== "undefined") {
            if (monthlySalesChart) monthlySalesChart.destroy();

            monthlySalesChart = new Chart(chartCanvas, {
                type: "bar",
                data: {
                    labels: months,
                    datasets: [{
                        label: "Monthly Revenue (₹)",
                        data: revenues,
                        backgroundColor: "#3498db",
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    plugins: { legend: { display: true } },
                    scales: { y: { beginAtZero: true } }
                }
            });
        }

        const table = document.getElementById("best-selling-table");

        if (table) {
            if (data.best_selling_products.length === 0) {
                table.innerHTML = `<tr><td colspan="3">No sales available yet</td></tr>`;
            } else {
                table.innerHTML = data.best_selling_products.map(product => `
                    <tr>
                        <td>${product.product_name}</td>
                        <td>${product.total_sold}</td>
                        <td>₹${Number(product.total_revenue).toFixed(2)}</td>
                    </tr>
                `).join("");
            }
        }
    } catch (error) {
        console.error("Sales Analytics Error:", error);
    }
}

// ======================================
// 12. CUSTOMER ANALYTICS
// ======================================

let monthlyCustomersChart = null;

async function loadCustomerAnalytics() {
    try {
        const response = await fetch(`${API}/customer-analytics`);
        if (!response.ok) throw new Error("Unable to load customer analytics");

        const data = await response.json();

        document.getElementById("customer-analytics-total").textContent =
            data.total_customers;

        const canvas = document.getElementById("monthlyCustomersChart");

        if (canvas && typeof Chart !== "undefined") {
            if (monthlyCustomersChart) monthlyCustomersChart.destroy();

            monthlyCustomersChart = new Chart(canvas, {
                type: "bar",
                data: {
                    labels: data.monthly_customers.map(item => item.month_name),
                    datasets: [{
                        label: "New Customers",
                        data: data.monthly_customers.map(item => item.new_customers),
                        backgroundColor: "#8e44ad",
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    plugins: { legend: { display: true } },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: { precision: 0 }
                        }
                    }
                }
            });
        }

        const table = document.getElementById("top-customers-table");

        if (table) {
            if (!data.top_customers.length) {
                table.innerHTML = `<tr><td colspan="4">No customer purchases yet</td></tr>`;
            } else {
                table.innerHTML = data.top_customers.map(customer => `
                    <tr>
                        <td>${customer.customer_name}</td>
                        <td>${customer.email}</td>
                        <td>${customer.total_orders}</td>
                        <td>₹${Number(customer.total_spending).toFixed(2)}</td>
                    </tr>
                `).join("");
            }
        }
    } catch (error) {
        console.error("Customer Analytics Error:", error);
    }
}

// ======================================
// 13. SEARCH AND CATEGORY FILTER
// ======================================

function filterAdminProducts() {
    const searchInput = document.getElementById("search-product");
    const categoryInput = document.getElementById("filter-category");

    const search = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const category = categoryInput ? categoryInput.value : "All";

    const filteredProducts = allProducts.filter(product => {
        const matchesName = (product.name || "").toLowerCase().includes(search);

        const matchesCategory =
            category === "All" ||
            (product.category || "").toLowerCase() === category.toLowerCase();

        return matchesName && matchesCategory;
    });

    displayProducts(filteredProducts);
}

const searchProduct = document.getElementById("search-product");
const filterCategory = document.getElementById("filter-category");

if (searchProduct) {
    searchProduct.addEventListener("input", filterAdminProducts);
}

if (filterCategory) {
    filterCategory.addEventListener("change", filterAdminProducts);
}

// ======================================
// 14. DELETE PRODUCT
// ======================================

async function deleteProduct(productId) {
    if (!confirm("Are you sure you want to delete this product?")) return;

    try {
        const response = await fetch(`${PRODUCT_API}/${productId}`, {
            method: "DELETE"
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Delete failed");

        alert("Product deleted successfully!");

        await loadProducts();
        await loadDashboard();
    } catch (error) {
        alert(error.message);
    }
}


// ======================================
// 15. EDIT PRODUCT WITH CLOTHING SIZES
// ======================================

let currentlyEditingProduct = null;

function updateEditSizeVisibility() {
    const checkbox = document.getElementById("edit-has-sizes");
    const sizeSection = document.getElementById("edit-size-stock-section");
    const normalSection = document.getElementById("edit-normal-stock-section");

    if (!checkbox || !sizeSection || !normalSection) return;

    sizeSection.style.display = checkbox.checked ? "block" : "none";
    normalSection.style.display = checkbox.checked ? "none" : "block";
}

// Show and hide size fields
document.getElementById("edit-has-sizes")?.addEventListener("change", function () {

    // Do not accidentally remove sizes from an existing sized product
    if (
        currentlyEditingProduct &&
        currentlyEditingProduct.sizes &&
        currentlyEditingProduct.sizes.length > 0 &&
        !this.checked
    ) {
        this.checked = true;
        alert("This product already has sizes. Keep the size option enabled.");
    }

    updateEditSizeVisibility();
});


async function editProduct(productId) {

    try {
        const product = allProducts.find(p => p.id == productId);

        if (!product) {
            alert("Product not found. Reload products and try again.");
            return;
        }

        currentlyEditingProduct = product;

        document.getElementById("edit-product-id").value = product.id;
        document.getElementById("edit-product-name").value = product.name;
        document.getElementById("edit-product-category").value = product.category;
        document.getElementById("edit-product-price").value = product.price;
        document.getElementById("edit-product-stock").value = product.stock ?? 0;
        document.getElementById("edit-product-image").value = product.image ?? "";
        document.getElementById("edit-product-description").value =
            product.description ?? "";

        // Check whether this product already has sizes
        const sizes = product.sizes || [];

        document.getElementById("edit-has-sizes").checked = sizes.length > 0;

        // Load existing size stock
        ["S", "M", "L", "XL", "XXL"].forEach(size => {

            const existingSize = sizes.find(item => item.size === size);

            document.getElementById(`edit-stock-${size}`).value =
                existingSize ? existingSize.stock : 0;

        });

        updateEditSizeVisibility();

        document.getElementById("edit-product-section").style.display = "block";

        document.getElementById("edit-product-section").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {
        alert(error.message);
    }
}


// ======================================
// 16. CANCEL EDIT
// ======================================

function cancelEdit() {

    document.getElementById("edit-product-form").reset();

    currentlyEditingProduct = null;

    updateEditSizeVisibility();

    document.getElementById("edit-product-section").style.display = "none";
}


// ======================================
// 17. UPDATE PRODUCT WITH SIZES
// ======================================

const editProductForm = document.getElementById("edit-product-form");

if (editProductForm) {

    editProductForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const productId = document.getElementById("edit-product-id").value;

        const hasSizes = document.getElementById("edit-has-sizes").checked;

        const updatedProduct = {

            name: document.getElementById("edit-product-name").value.trim(),

            category: document.getElementById("edit-product-category").value.trim(),

            price: Number(document.getElementById("edit-product-price").value),

            image: document.getElementById("edit-product-image").value.trim(),

            description: document.getElementById("edit-product-description").value.trim()

        };


        // If clothing sizes are enabled
        if (hasSizes) {

            updatedProduct.sizes = ["S", "M", "L", "XL", "XXL"].map(size => ({

                size: size,

                stock: Number(document.getElementById(`edit-stock-${size}`).value)

            }));

            const invalidStock = updatedProduct.sizes.some(item =>
                !Number.isInteger(item.stock) || item.stock < 0
            );

            if (invalidStock) {
                alert("Enter valid stock quantities for all sizes.");
                return;
            }

            if (!updatedProduct.sizes.some(item => item.stock > 0)) {
                alert("Enter stock for at least one size.");
                return;
            }

        } else {

            updatedProduct.stock = Number(
                document.getElementById("edit-product-stock").value
            );

            if (
                !Number.isInteger(updatedProduct.stock) ||
                updatedProduct.stock < 0
            ) {
                alert("Enter a valid stock quantity.");
                return;
            }

        }


        try {

            const response = await fetch(`${PRODUCT_API}/${productId}`, {

                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(updatedProduct)

            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Update failed");
            }

            alert("Product updated successfully!");

            editProductForm.reset();

            currentlyEditingProduct = null;

            updateEditSizeVisibility();

            document.getElementById("edit-product-section").style.display = "none";

            await loadProducts();

            await loadDashboard();

        } catch (error) {

            alert(error.message);

        }

    });

}

// ======================================
// 18. START ADMIN PANEL
// ======================================

loadDashboard();
loadCustomers();
loadOrders();
loadProducts();
loadSalesAnalytics();
loadCustomerAnalytics();

// ======================================
// 19. BULK ADD PRODUCTS
// ======================================

function createBulkProductRow() {
    const row = document.createElement("div");
    row.className = "bulk-product-row";

    row.innerHTML = `
        <hr>
        <h3>Product</h3>

        <p>Product Name</p>
        <input type="text" class="bulk-name"
               placeholder="Enter product name" required>

        <p>Price (₹)</p>
        <input type="number" class="bulk-price"
               placeholder="Enter price" min="0.01" step="0.01" required>

        <p>Stock Quantity</p>
        <input type="number" class="bulk-stock"
               placeholder="Enter stock" min="0" value="0" required>

        <p>Product Image URL</p>
        <input type="url" class="bulk-image"
               placeholder="Paste image URL" required>

        <p>Description</p>
        <textarea class="bulk-description"
                  placeholder="Enter product description"></textarea>

        <button type="button" class="remove-bulk-row">Remove Product</button>
    `;

    return row;
}

function setupBulkProducts() {
    const list = document.getElementById("bulk-product-list");
    if (!list) return;

    const firstRow = list.querySelector(".bulk-product-row");

    if (firstRow && !firstRow.querySelector(".remove-bulk-row")) {
        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-bulk-row";
        removeButton.textContent = "Remove Product";
        firstRow.appendChild(removeButton);
    }
}

document.getElementById("add-bulk-row")?.addEventListener("click", function() {
    const list = document.getElementById("bulk-product-list");

    if (list.children.length >= 100) {
        alert("Maximum 100 products can be added at once.");
        return;
    }

    list.appendChild(createBulkProductRow());
    updateBulkProductNumbers();
});

document.getElementById("bulk-product-list")?.addEventListener("click", function(event) {
    if (event.target.classList.contains("remove-bulk-row")) {
        const list = document.getElementById("bulk-product-list");

        if (list.children.length <= 1) {
            alert("At least one product row is required.");
            return;
        }

        event.target.closest(".bulk-product-row").remove();
        updateBulkProductNumbers();
    }
});

function updateBulkProductNumbers() {
    document.querySelectorAll(".bulk-product-row").forEach((row, index) => {
        const heading = row.querySelector("h3");
        if (heading) heading.textContent = `Product ${index + 1}`;
    });
}

// ======================================
// 20. SAVE BULK PRODUCTS
// ======================================

document.getElementById("save-bulk-products")?.addEventListener("click", async function() {
    const category = document.getElementById("bulk-category").value;
    const message = document.getElementById("bulk-message");
    const rows = document.querySelectorAll(".bulk-product-row");

    if (!category) {
        message.textContent = "Please select a category.";
        message.style.color = "red";
        return;
    }

    const products = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];

        const name = row.querySelector(".bulk-name").value.trim();
        const priceValue = row.querySelector(".bulk-price").value;
        const stockValue = row.querySelector(".bulk-stock").value;
        const image = row.querySelector(".bulk-image").value.trim();
        const description = row.querySelector(".bulk-description").value.trim();

        const price = Number(priceValue);
        const stock = Number(stockValue);

        if (
            !name ||
            priceValue === "" ||
            stockValue === "" ||
            !Number.isFinite(price) ||
            !Number.isInteger(stock) ||
            price <= 0 ||
            stock < 0 ||
            !image
        ) {
            message.textContent = `Please enter valid details for Product ${i + 1}.`;
            message.style.color = "red";
            return;
        }

        try {
            const parsedImageUrl = new URL(image);

            if (!["http:", "https:"].includes(parsedImageUrl.protocol)) {
                throw new Error("Invalid image URL");
            }
        } catch {
            message.textContent = `Enter a valid image URL for Product ${i + 1}.`;
            message.style.color = "red";
            return;
        }

        products.push({
            name,
            price,
            stock,
            image,
            description
        });
    }

    const saveButton = document.getElementById("save-bulk-products");
    saveButton.disabled = true;
    saveButton.textContent = "Saving Products...";

    message.textContent = "Please wait...";
    message.style.color = "blue";

    try {
        const response = await fetch(`${PRODUCT_API}/bulk`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                category,
                products
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to add products.");
        }

        message.textContent = `${result.added_count} products added successfully!`;
        message.style.color = "green";

        document.getElementById("bulk-product-list").innerHTML = `
            <div class="bulk-product-row">
                <h3>Product 1</h3>

                <p>Product Name</p>
                <input type="text" class="bulk-name"
                       placeholder="Enter product name" required>

                <p>Price (₹)</p>
                <input type="number" class="bulk-price"
                       placeholder="Enter price" min="0.01" step="0.01" required>

                <p>Stock Quantity</p>
                <input type="number" class="bulk-stock"
                       placeholder="Enter stock" min="0" value="0" required>

                <p>Product Image URL</p>
                <input type="url" class="bulk-image"
                       placeholder="Paste image URL" required>

                <p>Description</p>
                <textarea class="bulk-description"
                          placeholder="Enter product description"></textarea>
            </div>
        `;

        setupBulkProducts();

        await loadProducts();
        await loadDashboard();
    } catch (error) {
        console.error("Bulk Product Error:", error);
        message.textContent = error.message;
        message.style.color = "red";
    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save All Products";
    }
});

// Initialize bulk product section
setupBulkProducts();
