/**
 * Srivari Travels – Customer Frontend JS
 */

// ── State ──────────────────────────────────────────────────
let allCars = [];
let selectedCar = null;
let totalDays = 0;
let discountData = { code: null, amount: 0 };

// ── Navbar scroll effect ───────────────────────────────────
let currentPage = 'home';
window.addEventListener('scroll', () => {
  const navbar = document.getElementById('navbar');
  if (currentPage !== 'home' || window.scrollY > 50) navbar.classList.add('scrolled');
  else navbar.classList.remove('scrolled');
});

// ── Mobile menu ────────────────────────────────────────────
function toggleMenu() {
  document.getElementById('mobileMenu').classList.toggle('open');
}

// Close menu when link clicked
document.querySelectorAll('.nav-links a').forEach(link => {
  link.addEventListener('click', () => document.getElementById('navLinks').classList.remove('open'));
});

// ── Page switching (SPA) ───────────────────────────────────
function showPage(name) {
  currentPage = name;
  // Hide all pages
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('page-active'));
  // Show target
  const pageId = name === 'home' ? 'page-home' : 'page-' + name;
  const target = document.getElementById(pageId);
  if (target) {
    target.classList.add('page-active');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  // Navbar: always solid on non-home pages
  const navbar = document.getElementById('navbar');
  if (name !== 'home') navbar.classList.add('scrolled');
  else if (window.scrollY <= 50) navbar.classList.remove('scrolled');
  // Update nav active link
  document.querySelectorAll('.nav-links a[data-page]').forEach(a => {
    a.classList.toggle('nav-active', a.dataset.page === name);
  });
  // Load cars when fleet page opens
  if (name === 'fleet') loadCars();
  // Close mobile menu
  document.getElementById('navLinks').classList.remove('open');
  const mm = document.getElementById('mobileMenu');
  if (mm) mm.classList.remove('open');
}

// ── Scroll to booking ──────────────────────────────────────
function scrollToBooking() {
  showPage('booking');
}

// ── Load & render cars ─────────────────────────────────────
async function loadCars(filters = {}) {
  const grid = document.getElementById('carsGrid');
  grid.innerHTML = `<div class="loading-state"><i class="fas fa-spinner fa-spin"></i><p>Loading vehicles...</p></div>`;

  const params = new URLSearchParams();
  if (filters.type && filters.type !== 'all') params.append('type', filters.type);
  if (filters.trans && filters.trans !== 'all') params.append('transmission', filters.trans);
  if (filters.seats) params.append('seats', filters.seats);
  if (filters.max_price) params.append('max_price', filters.max_price);

  try {
    const res = await fetch('/api/cars?' + params);
    allCars = await res.json();
    renderCars(allCars);
    populateBookingCarSelect(allCars);
  } catch (err) {
    grid.innerHTML = `<div class="no-results"><i class="fas fa-exclamation-circle"></i><p>Failed to load cars. Please refresh.</p></div>`;
  }
}

function renderCars(cars) {
  const grid = document.getElementById('carsGrid');
  if (!cars.length) {
    grid.innerHTML = `<div class="no-results"><i class="fas fa-car" style="font-size:2rem;margin-bottom:12px"></i><p>No vehicles match your filters.</p></div>`;
    return;
  }

  grid.innerHTML = cars.map(car => `
    <div class="car-card" data-id="${car.id}">
      <div class="car-img-wrap">
        <img src="${car.image_url || 'https://via.placeholder.com/400x210?text=No+Image'}"
             alt="${car.name}" loading="lazy"
             onerror="this.src='https://via.placeholder.com/400x210?text=${encodeURIComponent(car.name)}'" />
        <span class="car-type-badge">${car.type}</span>
        ${!car.available ? '<span class="car-unavailable-badge">Unavailable</span>' : ''}
      </div>
      <div class="car-body">
        <h3 class="car-name">${car.name}</h3>
        <div class="car-specs">
          <span class="car-spec"><i class="fas fa-users"></i>${car.seats} Seats</span>
          <span class="car-spec"><i class="fas fa-gears"></i>${car.transmission}</span>
          <span class="car-spec"><i class="fas fa-gas-pump"></i>Petrol</span>
        </div>
        <div class="car-features">
          ${(car.features || []).slice(0, 3).map(f => `<span class="car-feature">${f}</span>`).join('')}
          ${car.features && car.features.length > 3 ? `<span class="car-feature">+${car.features.length - 3} more</span>` : ''}
        </div>
        <div class="car-footer">
          <div>
            <div class="car-price">₹${car.price_per_day.toLocaleString('en-IN')}<span>/day</span></div>
          <div style="font-size:0.72rem;color:#27ae60;font-weight:600;margin-top:2px;letter-spacing:0.01em">&#10003; Price Negotiable</div>
          </div>
          <button class="car-book-btn" onclick="selectCarForBooking(${car.id})"
            ${!car.available ? 'disabled' : ''}>
            ${car.available ? 'Book Now' : 'Unavailable'}
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

function populateBookingCarSelect(cars) {
  const sel = document.getElementById('bookingCar');
  const current = sel.value;
  const opts = cars.map(c =>
    `<option value="${c.id}" data-price="${c.price_per_day}" data-name="${c.name}"
      data-img="${c.image_url}" data-type="${c.type}" data-seats="${c.seats}"
      data-trans="${c.transmission}">
      ${c.name} – ₹${c.price_per_day.toLocaleString('en-IN')}/day (${c.type})
    </option>`
  ).join('');
  sel.innerHTML = '<option value="">-- Choose a car --</option>' + opts;
  if (current) sel.value = current;
}

// ── Filter logic ───────────────────────────────────────────
let activeType = 'all', activeTrans = 'all', activeSeats = '', activePrice = '';

document.getElementById('typeFilter').addEventListener('click', e => {
  if (!e.target.classList.contains('filter-btn')) return;
  document.querySelectorAll('#typeFilter .filter-btn').forEach(b => b.classList.remove('active'));
  e.target.classList.add('active');
  activeType = e.target.dataset.type;
  applyFilters();
});

document.getElementById('transFilter').addEventListener('click', e => {
  if (!e.target.classList.contains('filter-btn')) return;
  document.querySelectorAll('#transFilter .filter-btn').forEach(b => b.classList.remove('active'));
  e.target.classList.add('active');
  activeTrans = e.target.dataset.trans;
  applyFilters();
});

document.getElementById('seatsFilter').addEventListener('change', e => {
  activeSeats = e.target.value;
  applyFilters();
});

document.getElementById('priceFilter').addEventListener('change', e => {
  activePrice = e.target.value;
  applyFilters();
});

function applyFilters() {
  loadCars({ type: activeType, trans: activeTrans, seats: activeSeats, max_price: activePrice });
}

// ── Select car from fleet card ─────────────────────────────
function selectCarForBooking(carId) {
  showPage('booking');
  setTimeout(() => {
    const sel = document.getElementById('bookingCar');
    sel.value = carId;
    sel.dispatchEvent(new Event('change'));
  }, 100);
}

// ── Car selection → preview & price update ─────────────────
document.getElementById('bookingCar').addEventListener('change', function () {
  const opt = this.options[this.selectedIndex];
  if (!this.value) {
    selectedCar = null;
    document.getElementById('selectedCarPreview').style.display = 'none';
    updatePriceSummary();
    return;
  }
  selectedCar = {
    id: this.value,
    name: opt.dataset.name,
    price: parseInt(opt.dataset.price),
    img: opt.dataset.img,
    type: opt.dataset.type,
    seats: opt.dataset.seats,
    trans: opt.dataset.trans
  };

  // Show preview
  document.getElementById('selectedCarPreview').style.display = 'flex';
  document.getElementById('previewImg').src = selectedCar.img || 'https://via.placeholder.com/100x70';
  document.getElementById('previewName').textContent = selectedCar.name;
  document.getElementById('previewBadges').innerHTML = `
    <span class="preview-badge">${selectedCar.type}</span>
    <span class="preview-badge">${selectedCar.seats} Seats</span>
    <span class="preview-badge">${selectedCar.trans}</span>
  `;
  document.getElementById('previewPrice').textContent = `₹${selectedCar.price.toLocaleString('en-IN')}/day`;
  updatePriceSummary();
});

// ── Date change → days calc ────────────────────────────────
function onDateChange() {
  const pickup = document.getElementById('pickupDate').value;
  const ret = document.getElementById('returnDate').value;
  if (pickup && ret && ret > pickup) {
    totalDays = Math.ceil((new Date(ret) - new Date(pickup)) / 86400000);
  } else {
    totalDays = 0;
  }
  updatePriceSummary();
}

document.getElementById('pickupDate').addEventListener('change', function () {
  // Set min return date to day after pickup
  const d = new Date(this.value);
  d.setDate(d.getDate() + 1);
  document.getElementById('returnDate').min = d.toISOString().split('T')[0];
  if (document.getElementById('returnDate').value <= this.value) {
    document.getElementById('returnDate').value = d.toISOString().split('T')[0];
  }
  onDateChange();
});
document.getElementById('returnDate').addEventListener('change', onDateChange);

// Set min pickup date to today
const today = new Date().toISOString().split('T')[0];
document.getElementById('pickupDate').min = today;
document.getElementById('returnDate').min = today;

// ── Add-on changes → price update ─────────────────────────
['withDriver', 'gps', 'childSeat', 'insurance'].forEach(id => {
  document.getElementById(id).addEventListener('change', updatePriceSummary);
});

// ── Price summary calc ─────────────────────────────────────
function updatePriceSummary() {
  const content = document.getElementById('priceSummaryContent');
  const formTotal = document.getElementById('formTotal');

  if (!selectedCar || totalDays <= 0) {
    content.innerHTML = `<p class="price-placeholder">Select a car and dates to see pricing</p>`;
    formTotal.textContent = '';
    return;
  }

  const withDriver = document.getElementById('withDriver').checked;
  const gps = document.getElementById('gps').checked;
  const childSeat = document.getElementById('childSeat').checked;
  const insurance = document.getElementById('insurance').checked;

  const basePrice = selectedCar.price * totalDays;
  const driverCost = withDriver ? 500 * totalDays : 0;
  const gpsCost = gps ? 100 * totalDays : 0;
  const childSeatCost = childSeat ? 150 * totalDays : 0;
  const insuranceCost = insurance ? 200 * totalDays : 0;
  const subtotal = basePrice + driverCost + gpsCost + childSeatCost + insuranceCost;
  const discount = discountData.amount;
  const total = Math.max(0, subtotal - discount);

  content.innerHTML = `
    <div class="price-row"><span class="price-label">${selectedCar.name}</span><span>₹${selectedCar.price.toLocaleString('en-IN')} × ${totalDays}d</span></div>
    <div class="price-row"><span class="price-label">Base fare</span><span>₹${basePrice.toLocaleString('en-IN')}</span></div>
    ${driverCost ? `<div class="price-row"><span class="price-label">Driver</span><span>₹${driverCost.toLocaleString('en-IN')}</span></div>` : ''}
    ${gpsCost ? `<div class="price-row"><span class="price-label">GPS</span><span>₹${gpsCost.toLocaleString('en-IN')}</span></div>` : ''}
    ${childSeatCost ? `<div class="price-row"><span class="price-label">Child Seat</span><span>₹${childSeatCost.toLocaleString('en-IN')}</span></div>` : ''}
    ${insuranceCost ? `<div class="price-row"><span class="price-label">Insurance</span><span>₹${insuranceCost.toLocaleString('en-IN')}</span></div>` : ''}
    ${discount > 0 ? `<div class="price-row"><span class="price-label">Discount (${discountData.code})</span><span class="discount">−₹${discount.toLocaleString('en-IN')}</span></div>` : ''}
    <div class="price-row total"><span class="price-label">Total</span><span>₹${total.toLocaleString('en-IN')}</span></div>
    <small style="color:var(--text-muted);font-size:0.78rem">${totalDays} day${totalDays !== 1 ? 's' : ''} rental</small>
  `;

  formTotal.textContent = `Total: ₹${total.toLocaleString('en-IN')}`;
}

// ── Discount code ──────────────────────────────────────────
async function applyDiscount() {
  const code = document.getElementById('discountCode').value.trim();
  const msgEl = document.getElementById('discountMsg');
  if (!code) { msgEl.textContent = 'Please enter a discount code'; msgEl.className = 'discount-msg error'; return; }
  if (!selectedCar) { msgEl.textContent = 'Please select a car first'; msgEl.className = 'discount-msg error'; return; }

  // Calculate current subtotal
  const withDriver = document.getElementById('withDriver').checked;
  const gps = document.getElementById('gps').checked;
  const childSeat = document.getElementById('childSeat').checked;
  const insurance = document.getElementById('insurance').checked;
  let subtotal = selectedCar.price * (totalDays || 1);
  if (withDriver) subtotal += 500 * (totalDays || 1);
  if (gps) subtotal += 100 * (totalDays || 1);
  if (childSeat) subtotal += 150 * (totalDays || 1);
  if (insurance) subtotal += 200 * (totalDays || 1);

  try {
    const res = await fetch('/api/discounts/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, car_id: selectedCar.id, total: subtotal })
    });
    const data = await res.json();
    if (data.valid) {
      discountData = { code, amount: data.discount_amount };
      msgEl.textContent = '✓ ' + data.message;
      msgEl.className = 'discount-msg success';
    } else {
      discountData = { code: null, amount: 0 };
      msgEl.textContent = '✗ ' + data.message;
      msgEl.className = 'discount-msg error';
    }
    updatePriceSummary();
  } catch {
    msgEl.textContent = 'Failed to validate code';
    msgEl.className = 'discount-msg error';
  }
}

// ── Form submission ────────────────────────────────────────
document.getElementById('bookingForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  // Validation
  const errors = [];
  if (!selectedCar) errors.push('bookingCar');
  if (!document.getElementById('pickupDate').value) errors.push('pickupDate');
  if (!document.getElementById('returnDate').value) errors.push('returnDate');
  if (!document.getElementById('custName').value.trim()) errors.push('custName');

  const phoneVal = document.getElementById('custPhone').value.trim().replace(/\s|-/g, '');
  const phoneValid = /^[6-9]\d{9}$/.test(phoneVal);
  if (!phoneVal) errors.push('custPhone');
  else if (!phoneValid) errors.push('custPhone');

  if (!document.getElementById('custEmail').value.trim()) errors.push('custEmail');

  // Highlight errors
  ['bookingCar','pickupDate','returnDate','custName','custPhone','custEmail'].forEach(id => {
    document.getElementById(id).classList.remove('error');
  });
  errors.forEach(id => document.getElementById(id).classList.add('error'));

  // Show phone-specific message
  const phoneHint = document.getElementById('phoneHint');
  if (errors.includes('custPhone')) {
    phoneHint.textContent = phoneVal ? 'Enter a valid 10-digit Indian mobile number' : 'Phone number is required';
    phoneHint.style.display = 'block';
  } else {
    phoneHint.style.display = 'none';
  }

  if (errors.length) {
    const first = document.getElementById(errors[0]);
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

  const extras = {
    gps: document.getElementById('gps').checked,
    child_seat: document.getElementById('childSeat').checked,
    insurance: document.getElementById('insurance').checked
  };

  const payload = {
    car_id: document.getElementById('bookingCar').value,
    customer_name: document.getElementById('custName').value.trim(),
    customer_phone: document.getElementById('custPhone').value.trim(),
    customer_email: document.getElementById('custEmail').value.trim(),
    pickup_date: document.getElementById('pickupDate').value,
    return_date: document.getElementById('returnDate').value,
    with_driver: document.getElementById('withDriver').checked ? 1 : 0,
    extras: JSON.stringify(extras),
    discount_code: discountData.code || '',
    discount_amount: discountData.amount || 0,
    special_requirements: document.getElementById('specialReq').value.trim()
  };

  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (res.status === 429) {
      alert('Too many booking attempts from your device. Please try again after an hour.');
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-paper-plane"></i> Confirm Booking';
      return;
    }

    if (data.success) {
      // Show success modal
      document.getElementById('modalMsg').textContent =
        `Your booking has been received! We'll confirm via WhatsApp shortly.`;
      document.getElementById('modalBookingId').textContent = 'Booking ID: ' + data.booking_id;

      if (data.whatsapp_url) {
        const waBtn = document.getElementById('modalWaBtn');
        waBtn.href = data.whatsapp_url;
        waBtn.style.display = 'inline-flex';
      }
      document.getElementById('successModal').style.display = 'flex';
      this.reset();
      selectedCar = null;
      discountData = { code: null, amount: 0 };
      totalDays = 0;
      document.getElementById('selectedCarPreview').style.display = 'none';
      updatePriceSummary();
    } else {
      alert('Error: ' + (data.error || 'Booking failed. Please try again.'));
    }
  } catch (err) {
    alert('Network error. Please try again.');
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fas fa-paper-plane"></i> Confirm Booking';
});

// ── Modal close ────────────────────────────────────────────
function closeModal() {
  document.getElementById('successModal').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Close modal on overlay click
document.getElementById('successModal').addEventListener('click', function (e) {
  if (e.target === this) closeModal();
});

// ── Support Widget ─────────────────────────────────────────
function toggleSupport() {
  document.getElementById('supportPopup').classList.toggle('open');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.support-widget')) {
    document.getElementById('supportPopup').classList.remove('open');
  }
});

async function loadSupportInfo() {
  try {
    const res = await fetch('/api/support');
    const s = await res.json();
    if (s.phone) {
      document.getElementById('supportCallBtn').href = 'tel:' + s.phone;
      document.getElementById('supportPhoneLabel').textContent = s.phone;
    }
    if (s.email) {
      document.getElementById('supportEmailBtn').href = 'mailto:' + s.email;
      document.getElementById('supportEmailLabel').textContent = s.email;
    }
    if (s.whatsapp) {
      document.getElementById('supportWaBtn').href = 'https://wa.me/' + s.whatsapp + '?text=Hi%20Srivari%20Travels%2C%20I%20need%20support';
      document.getElementById('supportWaLabel').textContent = '+' + s.whatsapp;
    }
  } catch {}
}

// ── Booking status lookup ──────────────────────────────────
async function lookupBooking() {
  const id = document.getElementById('statusInput').value.trim().toUpperCase();
  const result = document.getElementById('statusResult');
  if (!id) { result.innerHTML = '<p class="status-error">Please enter a Booking ID</p>'; return; }

  result.innerHTML = '<p style="color:var(--text-muted)"><i class="fas fa-spinner fa-spin"></i> Looking up...</p>';

  try {
    const res = await fetch('/api/bookings/status/' + encodeURIComponent(id));
    const data = await res.json();

    if (!res.ok) {
      result.innerHTML = `<p class="status-error"><i class="fas fa-exclamation-circle"></i> ${data.error || 'Booking not found'}</p>`;
      return;
    }

    const statusColor = {
      Pending: '#f39c12', Confirmed: '#27ae60', Completed: '#3498db', Cancelled: '#e74c3c'
    }[data.status] || '#888';

    result.innerHTML = `
      <div class="status-card">
        <div class="status-card-header">
          <div>
            <div class="status-booking-id">${data.booking_id}</div>
            <div class="status-customer">${data.customer_name}</div>
          </div>
          <span class="status-badge" style="background:${statusColor}">${data.status}</span>
        </div>
        <div class="status-car-row">
          ${data.car_image ? `<img src="${data.car_image}" alt="${data.car_name}" class="status-car-img" onerror="this.style.display='none'" />` : ''}
          <div>
            <div class="status-car-name">${data.car_name}</div>
            <div class="status-car-type">${data.car_type}${data.with_driver ? ' · With Chauffeur' : ' · Self-Drive'}</div>
          </div>
        </div>
        <div class="status-dates">
          <div class="status-date-item"><i class="fas fa-calendar-check"></i><span>Pickup</span><strong>${new Date(data.pickup_date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</strong></div>
          <div class="status-date-sep"><i class="fas fa-arrow-right"></i></div>
          <div class="status-date-item"><i class="fas fa-calendar-times"></i><span>Return</span><strong>${new Date(data.return_date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</strong></div>
        </div>
        <div class="status-footer">
          <span>${data.total_days} day${data.total_days !== 1 ? 's' : ''}</span>
          <span class="status-total">₹${Number(data.total_price).toLocaleString('en-IN')}</span>
        </div>
      </div>`;
  } catch {
    result.innerHTML = '<p class="status-error"><i class="fas fa-wifi"></i> Network error. Please try again.</p>';
  }
}

// ── Phone live validation hint ─────────────────────────────
document.getElementById('custPhone').addEventListener('input', function () {
  const val = this.value.trim().replace(/\s|-/g, '');
  const hint = document.getElementById('phoneHint');
  if (!val) { hint.style.display = 'none'; return; }
  if (/^[6-9]\d{9}$/.test(val)) {
    hint.style.display = 'none';
    this.classList.remove('error');
  } else {
    hint.textContent = 'Must be a 10-digit Indian mobile (starts with 6–9)';
    hint.style.display = 'block';
  }
});

// ── Init ───────────────────────────────────────────────────
// Pre-load cars in background so booking dropdown is populated
loadCars();
loadSupportInfo();

// ── AI Chatbot ─────────────────────────────────────────────
let aiChatHistory = [];

function toggleAIChat() {
  const popup = document.getElementById('aiChatPopup');
  const badge = document.getElementById('aiChatBadge');
  popup.classList.toggle('open');
  if (badge) badge.style.display = 'none';
}

async function sendAIMessage() {
  const input = document.getElementById('aiChatInput');
  const messages = document.getElementById('aiChatMessages');
  const msg = input.value.trim();
  if (!msg) return;

  // User bubble
  messages.innerHTML += `<div class="ai-msg ai-msg-user"><div class="ai-msg-bubble">${escapeHtml(msg)}</div></div>`;
  input.value = '';
  messages.scrollTop = messages.scrollHeight;

  // Typing indicator
  const typingId = 'typing-' + Date.now();
  messages.innerHTML += `<div class="ai-msg ai-msg-bot ai-msg-typing" id="${typingId}"><div class="ai-msg-bubble">● ● ●</div></div>`;
  messages.scrollTop = messages.scrollHeight;

  // Add to history
  aiChatHistory.push({ role: 'user', parts: [{ text: msg }] });

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, history: aiChatHistory.slice(-10) })
    });
    const data = await res.json();
    const reply = data.reply || 'Sorry, I could not get a response.';

    // Remove typing indicator
    document.getElementById(typingId)?.remove();

    // Bot bubble
    messages.innerHTML += `<div class="ai-msg ai-msg-bot"><div class="ai-msg-bubble">${reply.replace(/\n/g,'<br>')}</div></div>`;
    messages.scrollTop = messages.scrollHeight;

    aiChatHistory.push({ role: 'model', parts: [{ text: reply }] });
  } catch {
    document.getElementById(typingId)?.remove();
    messages.innerHTML += `<div class="ai-msg ai-msg-bot"><div class="ai-msg-bubble">⚠️ Network error. Please try again.</div></div>`;
    messages.scrollTop = messages.scrollHeight;
  }
}

function escapeHtml(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
