import { showLoadingDialog, hideLoadingDialog, updateLoadingMessage } from './loading-dialog.js';
import { database, ref, set, get, push, onValue, update, remove } from './firebase-config.js';

// ------------------- إصلاح userId (إزالة النقاط والأحرف غير المسموحة) -------------------
function getValidUserId() {
    let userId = localStorage.getItem('userId');
    if (!userId) {
        userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 12);
    }
    // إزالة أي أحرف غير مسموحة في Firebase paths (. # $ [ ])
    userId = userId.replace(/[.#$\[\]]/g, '_');
    localStorage.setItem('userId', userId);
    return userId;
}

const currentUserId = getValidUserId();

// ------------------- بيانات المنيو -------------------
let menuItems = [];

async function loadMenu() {
    try {
        const snapshot = await get(ref(database, 'menu'));
        if (snapshot.exists()) {
            menuItems = snapshot.val();
        } else {
            // البيانات الافتراضية
            menuItems = [
                { id: 1, name: "ستيك فريتس", price: 29.99, category: "main", image: "🥩", discount: null },
                { id: 2, name: "دجاج ألفريدو", price: 18.50, category: "main", image: "🍝", discount: "10%" },
                { id: 3, name: "شوربة الفطر", price: 12.99, category: "appetizer", image: "🍄", discount: null },
                { id: 4, name: "تشيز كيك نيويورك", price: 8.50, category: "dessert", image: "🍰", discount: "5%" },
                { id: 5, name: "عصير مانجو", price: 5.99, category: "drink", image: "🥭", discount: null },
                { id: 6, name: "بيتزا مارجريتا", price: 15.99, category: "main", image: "🍕", discount: null },
                { id: 7, name: "سيزر سلطة", price: 9.99, category: "appetizer", image: "🥗", discount: "15%" },
                { id: 8, name: "مكرونة بولونيز", price: 17.50, category: "main", image: "🍝", discount: null },
                { id: 9, name: "كريب نوتيلا", price: 11.99, category: "dessert", image: "🥞", discount: null },
                { id: 10, name: "كوكاكولا", price: 3.50, category: "drink", image: "🥤", discount: null },
                { id: 11, name: "برجر لحم", price: 14.99, category: "main", image: "🍔", discount: "5%" },
                { id: 12, name: "بطاطس مقلية", price: 6.99, category: "appetizer", image: "🍟", discount: null },
                { id: 13, name: "آيس كريم فانيليا", price: 4.99, category: "dessert", image: "🍦", discount: null },
                { id: 14, name: "عصير برتقال", price: 4.50, category: "drink", image: "🍊", discount: null },
                { id: 15, name: "سمك مشوي", price: 22.99, category: "main", image: "🐟", discount: "10%" }
            ];
            await set(ref(database, 'menu'), menuItems);
        }
    } catch (error) {
        console.error("فشل تحميل المنيو:", error);
        showToast("حدث خطأ في تحميل قائمة الطعام", "error");
        // استخدام البيانات الافتراضية كنسخة احتياطية
        menuItems = defaultMenu;
    }
}

// ------------------- بيانات المستخدم (سلة - مفضلات) -------------------
let cart = [];
let favorites = [];

async function loadUserData() {
    try {
        const cartSnap = await get(ref(database, `users/${currentUserId}/cart`));
        cart = cartSnap.exists() ? cartSnap.val() : [];
        const favSnap = await get(ref(database, `users/${currentUserId}/favorites`));
        favorites = favSnap.exists() ? favSnap.val() : [];
        updateBadges();
    } catch (error) {
        console.error("فشل تحميل بيانات المستخدم:", error);
        cart = [];
        favorites = [];
    }
}

async function saveCart() {
    try {
        await set(ref(database, `users/${currentUserId}/cart`), cart);
        updateBadges();
    } catch (error) {
        showToast("فشل حفظ السلة", "error");
    }
}
async function saveFavorites() {
    try {
        await set(ref(database, `users/${currentUserId}/favorites`), favorites);
        updateBadges();
    } catch (error) {
        showToast("فشل حفظ المفضلة", "error");
    }
}

function updateBadges() {
    const cartSpan = document.getElementById('cartCountBadge');
    const favSpan = document.getElementById('favCountBadge');
    if (cartSpan) cartSpan.textContent = cart.reduce((s, i) => s + (i.qty || 1), 0);
    if (favSpan) favSpan.textContent = favorites.length;
    if (cartSpan) { cartSpan.style.animation = 'none'; cartSpan.offsetHeight; cartSpan.style.animation = 'badgePop 0.3s ease'; }
    if (favSpan) { favSpan.style.animation = 'none'; favSpan.offsetHeight; favSpan.style.animation = 'badgePop 0.3s ease'; }
}

function showToast(msg, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'info-circle'}"></i> ${msg}`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ------------------- دوال التفاعل العامة -------------------
window.changeQty = function(id, delta) {
    const span = document.getElementById(`qty-${id}`);
    if (!span) return;
    let val = Math.max(1, Math.min(20, parseInt(span.textContent) + delta));
    span.textContent = val;
    span.style.transform = 'scale(1.3)';
    setTimeout(() => span.style.transform = '', 200);
};

window.addToCart = async function(id, btn) {
    const qty = parseInt(document.getElementById(`qty-${id}`)?.textContent || 1);
    const item = menuItems.find(i => i.id === id);
    const existing = cart.find(i => i.id === id);
    if (existing) existing.qty += qty;
    else cart.push({ ...item, qty });
    await saveCart();
    showToast(`✅ ${item.name} (${qty})`, 'success');
    if (document.getElementById(`qty-${id}`)) document.getElementById(`qty-${id}`).textContent = '1';
    // تأثير تطيير
    if (btn) {
        const imgSpan = btn.closest('.food-card')?.querySelector('.card-img span');
        if (imgSpan) {
            const clone = imgSpan.cloneNode(true);
            const rect = imgSpan.getBoundingClientRect();
            const cartIcon = document.querySelector('.cart-icon');
            if (cartIcon) {
                const cartRect = cartIcon.getBoundingClientRect();
                clone.style.cssText = `position:fixed; left:${rect.left}px; top:${rect.top}px; font-size:2.5rem; z-index:9999; transition:all 0.8s; pointer-events:none;`;
                document.body.appendChild(clone);
                requestAnimationFrame(() => {
                    clone.style.left = (cartRect.left + cartRect.width/2 - 20) + 'px';
                    clone.style.top = (cartRect.top + cartRect.height/2 - 20) + 'px';
                    clone.style.opacity = '0';
                    clone.style.transform = 'scale(0.2)';
                });
                setTimeout(() => clone.remove(), 800);
            }
        }
    }
};

window.toggleFavorite = async function(id, btn) {
    if (favorites.includes(id)) {
        favorites = favorites.filter(f => f !== id);
        if (btn) btn.classList.remove('liked');
        showToast('💔 تمت الإزالة', 'info');
    } else {
        favorites.push(id);
        if (btn) btn.classList.add('liked');
        showToast('❤️ أضيف للمفضلة', 'success');
    }
    await saveFavorites();
};

window.removeFavorite = async function(id) {
    favorites = favorites.filter(f => f !== id);
    await saveFavorites();
    if (window.location.pathname.includes('favorites.html')) renderFavoritesPage();
    showToast('تم الحذف من المفضلة', 'info');
};

window.removeFromCart = async function(id) {
    cart = cart.filter(i => i.id !== id);
    await saveCart();
    if (window.location.pathname.includes('cart.html')) renderCartPage();
    showToast('تم الحذف من السلة', 'info');
};

window.checkout = async function() {
    if (cart.length === 0) return;
    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const orderRef = push(ref(database, 'orders'));
    await set(orderRef, {
        id: orderRef.key,
        userId: currentUserId,
        date: new Date().toISOString(),
        items: cart.map(i => ({ id: i.id, name: i.name, qty: i.qty, price: i.price, image: i.image })),
        total: total,
        status: 'pending'
    });
    showToast(`🎉 تم الطلب بنجاح! $${total.toFixed(2)}`, 'success');
    cart = [];
    await saveCart();
    if (window.location.pathname.includes('cart.html')) renderCartPage();
    if (window.location.pathname.includes('orders.html')) renderOrdersPage();
};

// ------------------- دوال عرض الصفحات -------------------
function renderHomeSpecials() {
    const container = document.getElementById('homeSpecials');
    if (!container) return;
    container.innerHTML = '';
    const shuffled = [...menuItems].sort(() => 0.5 - Math.random()).slice(0, 6);
    shuffled.forEach(item => {
        const card = document.createElement('div');
        card.className = 'food-card';
        card.innerHTML = `
            ${item.discount ? `<span class="discount-badge">🔥 خصم ${item.discount}</span>` : ''}
            <div class="card-img"><span style="font-size:3.2rem;">${item.image}</span></div>
            <div class="card-info">
                <div class="food-name">${item.name}</div>
                <div class="food-price">💎 $${item.price.toFixed(2)}</div>
                <div class="quantity-selector">
                    <button class="qty-btn" onclick="changeQty(${item.id}, -1)">−</button>
                    <span class="qty-display" id="qty-${item.id}">1</span>
                    <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
                </div>
                <div class="card-actions">
                    <button class="add-to-cart-btn" onclick="addToCart(${item.id}, this)"><i class="fas fa-cart-plus"></i> أضف</button>
                    <button class="fav-btn ${favorites.includes(item.id) ? 'liked' : ''}" onclick="toggleFavorite(${item.id}, this)"><i class="fas fa-heart"></i></button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

window.renderMenuPage = function(view = 'grid') {
    const container = document.getElementById('menuContainer');
    if (!container) return;
    container.className = view === 'grid' ? 'menu-grid' : 'menu-list';
    container.innerHTML = '';
    menuItems.forEach(item => {
        const card = document.createElement('div');
        card.className = 'food-card';
        card.innerHTML = `
            ${item.discount ? `<span class="discount-badge">🔥 خصم ${item.discount}</span>` : ''}
            <div class="card-img"><span style="font-size:3.2rem;">${item.image}</span></div>
            <div class="card-info">
                <div class="food-name">${item.name}</div>
                <div class="food-price">💎 $${item.price.toFixed(2)}</div>
                <div class="quantity-selector">
                    <button class="qty-btn" onclick="changeQty(${item.id}, -1)">−</button>
                    <span class="qty-display" id="qty-${item.id}">1</span>
                    <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
                </div>
                <div class="card-actions">
                    <button class="add-to-cart-btn" onclick="addToCart(${item.id}, this)"><i class="fas fa-cart-plus"></i> أضف</button>
                    <button class="fav-btn ${favorites.includes(item.id) ? 'liked' : ''}" onclick="toggleFavorite(${item.id}, this)"><i class="fas fa-heart"></i></button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
};

function renderCartPage() {
    const container = document.getElementById('cartList');
    const summary = document.getElementById('cartSummary');
    if (!container) return;
    if (cart.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:40px;">🛒 السلة فارغة</p>';
        if (summary) summary.innerHTML = '';
        return;
    }
    let total = 0;
    container.innerHTML = cart.map(item => {
        const itemTotal = item.price * item.qty;
        total += itemTotal;
        return `<div class="order-card">
            <div class="order-img">${item.image}</div>
            <div class="order-details">
                <strong>${item.name}</strong>
                <div>الكمية: ${item.qty}</div>
                <div style="color:var(--gold-dark);">💰 $${itemTotal.toFixed(2)}</div>
            </div>
            <button onclick="removeFromCart(${item.id})" style="background:none;color:var(--danger-light);font-size:1.2rem;"><i class="fas fa-trash-alt"></i></button>
        </div>`;
    }).join('');
    if (summary) {
        summary.innerHTML = `<h3>الإجمالي: <span style="color:var(--gold-dark);">💎 $${total.toFixed(2)}</span></h3>
        <button class="btn-primary" onclick="checkout()" style="background:linear-gradient(135deg,var(--success),var(--success-light)); width:100%; padding:16px; border-radius:50px;">✅ إتمام الطلب</button>`;
    }
}

function renderOrdersPage() {
    const container = document.getElementById('ordersList');
    if (!container) return;
    const ordersRef = ref(database, 'orders');
    onValue(ordersRef, (snapshot) => {
        const all = snapshot.val() || {};
        const userOrders = Object.values(all).filter(o => o.userId === currentUserId);
        if (userOrders.length === 0) {
            container.innerHTML = '<p style="text-align:center;padding:40px;">لا توجد طلبات سابقة</p>';
            return;
        }
        container.innerHTML = userOrders.map(order => `
            <div class="order-card">
                <div class="order-img"><i class="fas fa-receipt"></i></div>
                <div class="order-details">
                    <strong>طلب #${order.id.slice(-6)}</strong>
                    <div>${new Date(order.date).toLocaleString()}</div>
                    <div>${order.items.map(i => `${i.name} x${i.qty}`).join(', ')}</div>
                    <div>💰 $${order.total.toFixed(2)}</div>
                    <div class="status ${order.status}">${order.status === 'pending' ? 'قيد المعالجة' : order.status === 'preparing' ? 'تحضير' : 'جاهز'}</div>
                </div>
            </div>
        `).join('');
    });
}

function renderFavoritesPage() {
    const container = document.getElementById('favoritesList');
    if (!container) return;
    if (favorites.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:40px;">💛 لا توجد مفضلات</p>';
        return;
    }
    container.innerHTML = favorites.map(id => {
        const item = menuItems.find(i => i.id === id);
        if (!item) return '';
        return `<div class="fav-item">
            <span style="font-size:2.2rem;">${item.image}</span>
            <span style="flex:1;">${item.name} - 💎 $${item.price.toFixed(2)}</span>
            <span class="remove-fav" onclick="removeFavorite(${item.id})"><i class="fas fa-times-circle"></i></span>
        </div>`;
    }).join('');
}

// ------------------- الشات بوت -------------------
window.toggleChat = () => document.getElementById('chatWindow')?.classList.toggle('open');
window.sendMessage = () => {
    const input = document.getElementById('chatInput');
    const msg = input.value.trim();
    if (!msg) return;
    addChatMessage('user', msg);
    input.value = '';
    setTimeout(() => addChatMessage('bot', generateBotReply(msg)), 500);
};
function addChatMessage(sender, text) {
    const div = document.getElementById('chatMessages');
    if (!div) return;
    const bubble = document.createElement('div');
    bubble.className = `message ${sender}`;
    bubble.style.cssText = `padding:10px 15px; margin:8px 0; border-radius:20px; max-width:80%; ${
        sender === 'user' ? 'background:var(--primary); color:#fff; margin-right:auto;' : 'background:var(--surface); color:var(--text); margin-left:auto;'
    }`;
    bubble.textContent = text;
    div.appendChild(bubble);
    div.scrollTop = div.scrollHeight;
}
function generateBotReply(input) {
    const replies = [
        "شهية طيبة! جرب ستيك الفريتس 🔥", "تشيز كيك نيويورك رائع 🍰", "عصير مانجو منعش 💛",
        "دجاج ألفريدو الأكثر طلباً", "بيتزا مارجريتا لذيذة", "سلطة سيزر صحية"
    ];
    return replies[Math.floor(Math.random() * replies.length)];
}
window.startVoice = function() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { showToast("المتصفح لا يدعم الإدخال الصوتي", "info"); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = 'ar-SA';
    recognition.onresult = (e) => {
        document.getElementById('chatInput').value = e.results[0][0].transcript;
        window.sendMessage();
    };
    recognition.start();
};

window.toggleSettings = () => showToast('⚙️ قريباً', 'info');
window.openGoogleMaps = () => window.open('https://maps.app.goo.gl/97FdFjWhZP7nXE1m8', '_blank');

// ------------------- لعبة 404 -------------------
let gameRunning = false, gameInterval, chefY = 100, vy = 0, obstacles = [], score = 0;
function startGame() {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (gameInterval) clearInterval(gameInterval);
    gameRunning = true;
    chefY = 100; vy = 0; obstacles = []; score = 0;
    function jump() { if (chefY >= 115) vy = -8; }
    canvas.onclick = jump;
    window.onkeydown = (e) => { if (e.code === 'Space') { e.preventDefault(); jump(); } };
    gameInterval = setInterval(() => {
        if (!gameRunning) return;
        vy += 0.5;
        chefY += vy;
        if (chefY > 115) { chefY = 115; vy = 0; }
        if (Math.random() < 0.02) obstacles.push({ x: 300 });
        obstacles.forEach(o => o.x -= 4);
        obstacles = obstacles.filter(o => o.x > -30);
        obstacles.forEach(o => {
            if (o.x < 70 && o.x > 20 && chefY > 85) {
                gameRunning = false;
                clearInterval(gameInterval);
                ctx.fillStyle = 'rgba(0,0,0,0.7)';
                ctx.fillRect(0, 0, 300, 150);
                ctx.fillStyle = 'white';
                ctx.font = 'bold 18px Cairo';
                ctx.fillText('انتهت اللعبة!', 70, 70);
            }
        });
        score++;
        ctx.clearRect(0, 0, 300, 150);
        ctx.fillStyle = '#c8963e';
        ctx.fillRect(40, chefY, 30, 30);
        ctx.fillStyle = 'white';
        ctx.font = '24px Arial';
        ctx.fillText('👨‍🍳', 42, chefY + 26);
        ctx.fillStyle = '#2c3e50';
        obstacles.forEach(o => ctx.fillRect(o.x, 110, 20, 35));
        ctx.fillStyle = '#c8963e';
        ctx.fillRect(0, 145, 300, 5);
        ctx.fillStyle = 'black';
        ctx.font = 'bold 14px';
        ctx.fillText(`🏆 ${score}`, 10, 20);
    }, 30);
}

// إضافة دالة السكرول لأعلى
function setupScrollToTop() {
    const btn = document.getElementById('scrollTopBtn');
    if (!btn) return;
    window.onscroll = () => {
        btn.style.display = window.scrollY > 300 ? 'flex' : 'none';
    };
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ------------------- التهيئة الرئيسية مع شاشة التحميل -------------------
document.addEventListener('DOMContentLoaded', async () => {
    showLoadingDialog("الشيف يجهز أشهى الأطباق لك... 🧑‍🍳");

    try {
        updateLoadingMessage("جاري تحميل قائمة الطعام... 📋");
        await loadMenu();

        updateLoadingMessage("جلب سلة المشتريات والمفضلة... 🛒");
        await loadUserData();

        updateLoadingMessage("تجهيز الصفحة... ✨");

        const page = window.location.pathname.split('/').pop().replace('.html', '');
        if (page === 'home') renderHomeSpecials();
        else if (page === 'menu') {
            const view = localStorage.getItem('menuView') || 'grid';
            window.renderMenuPage(view);
            const gridBtn = document.getElementById('gridViewBtn');
            const listBtn = document.getElementById('listViewBtn');
            if (gridBtn && listBtn) {
                gridBtn.onclick = () => { localStorage.setItem('menuView', 'grid'); window.renderMenuPage('grid'); };
                listBtn.onclick = () => { localStorage.setItem('menuView', 'list'); window.renderMenuPage('list'); };
            }
        }
        else if (page === 'cart') renderCartPage();
        else if (page === 'orders') renderOrdersPage();
        else if (page === 'favorites') renderFavoritesPage();
        else if (page === 'game') startGame();

        updateBadges();
        setupScrollToTop();

        setTimeout(() => hideLoadingDialog(), 500);
    } catch (error) {
        console.error("خطأ في تحميل البيانات:", error);
        updateLoadingMessage("حدث خطأ، جاري إعادة المحاولة...");
        setTimeout(() => hideLoadingDialog(), 2000);
    }
});
