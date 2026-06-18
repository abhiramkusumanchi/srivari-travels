/**
 * Srivari Travels – Admin Panel JavaScript
 */

// ── State ───────────────────────────────────────────────────
let currentPage = 1;
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth() + 1;
let editingCarId = null;
let editingDiscountId = null;
let searchTimeout = null;

// ── Auth Check ─────────────────────────────────────────────
async function checkAuth() {
  try {
    const res = await fetch('/admin/api/me');
    if (res.ok) {
      const data = await res.json();
      showApp(data.username);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
}

function showLogin() {
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('adminApp').style.display = 'none';
}

function showApp(username) {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminApp').style.display = 'flex';
  document.getElementById('adminUserLabel').innerHTML = `<i class="fas fa-user-circle"></i> ${username}`;
  loadDashboard();
}

// ── Login ──────────────────────────────────────────────────
document.getElementById('loginForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
  btn.disabled = true;

  const errEl = document.getElementById('loginError');
  try {
    const res = await fetch('/admin/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: document.getElementById('loginUsername').value,
        password: document.getElementById('loginPassword').value
      })
    });
    const data = await res.json();
    if (data.success) {
      errEl.classList.remove('show');
      showApp(data.username);
    } else {
      errEl.textContent = data.error || 'Invalid credentials';
      errEl.classList.add('show');
    }
  } catch {
    errEl.textContent = 'Connection error. Please try again.';
    errEl.classList.add('show');
  }
  btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Sign In';
  btn.disabled = false;
});

function togglePw() {
  const input = document.getElementById('loginPassword');
  const eye = document.getElementById('pwEye');
  if (input.type === 'password') {
    input.type = 'text';
    eye.className = 'fas fa-eye-slash';
  } else {
    input.type = 'password';
    eye.className = 'fas fa-eye';
  }
}

async function logout() {
  await fetch('/admin/api/logout', { method: 'POST' });
  showLogin();
}

// ── Navigation ─────────────────────────────────────────────
const panels = ['dashboard', 'bookings', 'calendar', 'cars', 'discounts', 'settings'];
const panelTitles = {
  dashboard: 'Dashboard', bookings: 'Bookings Management', calendar: 'Booking Calendar',
  cars: 'Manage Fleet', discounts: 'Discount Codes', settings: 'Settings'
};

function showSection(name) {
  panels.forEach(p => {
    document.getElementById(p + 'Panel').style.display = p === name ? '' : 'none';
  });
  document.querySelectorAll('.nav-item').forEach((btn, i) => {
    btn.classList.toggle('active', panels[i] === name);
  });
  document.getElementById('topbarTitle').textContent = panelTitles[name];

  // Load section data
  if (name === 'dashboard') loadDashboard();
  if (name === 'bookings') loadBookings();
  if (name === 'calendar') renderCalendar();
  if (name === 'cars') loadAdminCars();
  if (name === 'discounts') loadDiscounts();
  if (name === 'settings') loadSettings();

  // Close sidebar on mobile
  if (window.innerWidth < 768) document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ── Toast ──────────────────────────────────────────────────
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  setTimeout(() => t.className = 'toast', 3000);
}

// ── Dashboard ──────────────────────────────────────────────
async function loadDashboard() {
  try {
    const res = await fetch('/admin/api/dashboard');
    const data = await res.json();
    renderStats(data.stats);
    renderRecentBookings(data.recentBookings);
    renderRevenueChart(data.revenueByDay);

    // Update pending badge
    const badge = document.getElementById('pendingBadge');
    if (data.stats.pendingCount > 0) {
      badge.textContent = data.stats.pendingCount;
      badge.classList.add('show');
    } else {
      badge.classList.remove('show');
    }
  } catch (err) {
    console.error('Dashboard error:', err);
  }
}

function renderStats(s) {
  const grid = document.getElementById('statsGrid');
  grid.innerHTML = [
    { icon: 'fas fa-calendar-check', color: 'blue', val: s.totalBookings, label: 'Total Bookings' },
    { icon: 'fas fa-clock', color: 'gold', val: s.pendingCount, label: 'Pending' },
    { icon: 'fas fa-check-circle', color: 'green', val: s.confirmedCount, label: 'Confirmed' },
    { icon: 'fas fa-ban', color: 'red', val: s.cancelledCount, label: 'Cancelled' },
    { icon: 'fas fa-calendar-day', color: 'indigo', val: s.todayBookings, label: "Today's Bookings" },
    { icon: 'fas fa-chart-line', color: 'purple', val: s.weekBookings, label: 'This Week' },
    { icon: 'fas fa-indian-rupee-sign', color: 'teal', val: '₹' + (s.monthRevenue || 0).toLocaleString('en-IN'), label: 'Monthly Revenue' },
    { icon: 'fas fa-star', color: 'orange', val: s.popularCar || 'N/A', label: 'Most Popular Car' }
  ].map(item => `
    <div class="stat-card">
      <div class="stat-icon ${item.color}"><i class="${item.icon}"></i></div>
      <div class="stat-body">
        <span class="stat-val">${item.val}</span>
        <span class="stat-label">${item.label}</span>
      </div>
    </div>
  `).join('');
}

function renderRecentBookings(bookings) {
  const tbody = document.getElementById('recentTbody');
  if (!bookings || !bookings.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px">No bookings yet</td></tr>';
    return;
  }
  tbody.innerHTML = bookings.map(b => `
    <tr>
      <td><code style="font-size:0.78rem">${b.booking_id}</code></td>
      <td>${b.customer_name}</td>
      <td>${b.car_name}</td>
      <td>${b.pickup_date} → ${b.return_date}</td>
      <td>₹${(b.total_price || 0).toLocaleString('en-IN')}</td>
      <td><span class="status-badge ${b.status}">${b.status}</span></td>
    </tr>
  `).join('');
}

function renderRevenueChart(data) {
  const el = document.getElementById('revenueChart');
  if (!data || !data.length) {
    el.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem;text-align:center;padding:40px 0">No data this week</p>';
    return;
  }
  const max = Math.max(...data.map(d => d.revenue), 1);
  el.innerHTML = data.map(d => {
    const h = Math.round((d.revenue / max) * 100);
    const day = new Date(d.day).toLocaleDateString('en-IN', { weekday: 'short' });
    return `
      <div class="rev-bar-wrap">
        <span class="rev-amount">₹${(d.revenue/1000).toFixed(1)}k</span>
        <div class="rev-bar" style="height:${h}%"></div>
        <span class="rev-day">${day}</span>
      </div>
    `;
  }).join('');
}

// ── Bookings ───────────────────────────────────────────────
async function loadBookings() {
  const status = document.getElementById('statusFilter').value;
  const car = document.getElementById('carFilter').value;
  const from = document.getElementById('fromDate').value;
  const to = document.getElementById('toDate').value;
  const search = document.getElementById('searchInput').value;

  const params = new URLSearchParams({ status, car_id: car, page: currentPage, limit: 20 });
  if (from) params.append('from_date', from);
  if (to) params.append('to_date', to);
  if (search) params.append('search', search);

  try {
    const res = await fetch('/admin/api/bookings?' + params);
    const data = await res.json();
    renderBookingsTable(data.bookings);
    renderPagination(data.total, data.page, data.limit);

    // Populate car filter if not done
    if (document.getElementById('carFilter').options.length <= 1) {
      await populateCarFilter();
    }
  } catch (err) {
    console.error(err);
  }
}

async function populateCarFilter() {
  const sel = document.getElementById('carFilter');
  try {
    const res = await fetch('/admin/api/cars');
    const cars = await res.json();
    cars.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  } catch {}
}

function renderBookingsTable(bookings) {
  const tbody = document.getElementById('bookingsTbody');
  if (!bookings || !bookings.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:40px">No bookings found</td></tr>';
    return;
  }
  tbody.innerHTML = bookings.map(b => `
    <tr>
      <td><code style="font-size:0.75rem">${b.booking_id}</code></td>
      <td>
        <strong>${b.customer_name}</strong><br>
        <small style="color:var(--text-muted)">${b.customer_email}</small>
      </td>
      <td>${b.car_name}</td>
      <td>${b.pickup_date}</td>
      <td>${b.return_date}</td>
      <td style="text-align:center">${b.total_days}</td>
      <td><strong>₹${(b.total_price || 0).toLocaleString('en-IN')}</strong>
        ${b.discount_amount > 0 ? `<br><small style="color:#16a34a">-₹${b.discount_amount}</small>` : ''}
      </td>
      <td>
        <select class="status-select ${b.status}" onchange="updateStatus(${b.id}, this.value, this)">
          <option ${b.status==='Pending'?'selected':''}>Pending</option>
          <option ${b.status==='Confirmed'?'selected':''}>Confirmed</option>
          <option ${b.status==='Completed'?'selected':''}>Completed</option>
          <option ${b.status==='Cancelled'?'selected':''}>Cancelled</option>
        </select>
      </td>
      <td>
        <div class="contact-btns">
          <a class="cbtn wa" href="https://wa.me/${sanitizePhone(b.customer_phone)}?text=${encodeURIComponent(`Hi ${b.customer_name}, your booking ${b.booking_id} for ${b.car_name}...`)}" target="_blank" title="WhatsApp"><i class="fab fa-whatsapp"></i></a>
          <a class="cbtn ph" href="tel:${b.customer_phone}" title="Call"><i class="fas fa-phone"></i></a>
          <a class="cbtn em" href="mailto:${b.customer_email}?subject=Booking ${b.booking_id}" title="Email"><i class="fas fa-envelope"></i></a>
        </div>
      </td>
      <td>
        <div class="action-btns">
          <button class="action-btn view" onclick="viewBookingDetail(${b.id})" title="View"><i class="fas fa-eye"></i></button>
          <button class="action-btn delete" onclick="deleteBooking(${b.id})" title="Delete"><i class="fas fa-trash"></i></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function sanitizePhone(phone) {
  return phone.replace(/[^0-9]/g, '').replace(/^0/, '91');
}

async function updateStatus(id, status, sel) {
  try {
    const res = await fetch(`/admin/api/bookings/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (res.ok) {
      sel.className = `status-select ${status}`;
      showToast('Status updated', 'success');
      loadDashboard(); // refresh badge
    }
  } catch { showToast('Failed to update', 'error'); }
}

async function deleteBooking(id) {
  if (!confirm('Delete this booking? This cannot be undone.')) return;
  try {
    const res = await fetch(`/admin/api/bookings/${id}`, { method: 'DELETE' });
    if (res.ok) { showToast('Booking deleted', 'success'); loadBookings(); }
    else { const d = await res.json(); showToast(d.error || 'Delete failed', 'error'); }
  } catch { showToast('Delete failed', 'error'); }
}

async function viewBookingDetail(id) {
  try {
    // Fetch from current loaded data (or refetch)
    const res = await fetch(`/admin/api/bookings?search=&page=1&limit=1000`);
    const data = await res.json();
    const b = data.bookings.find(x => x.id === id);
    if (!b) return;

    const extras = typeof b.extras === 'string' ? JSON.parse(b.extras) : (b.extras || {});
    const extrasList = [
      b.with_driver ? 'Driver' : '',
      extras.gps ? 'GPS' : '',
      extras.child_seat ? 'Child Seat' : '',
      extras.insurance ? 'Insurance' : ''
    ].filter(Boolean).join(', ') || 'None';

    document.getElementById('bookingDetailContent').innerHTML = `
      <div class="bd-row"><span class="bd-label">Booking ID</span><span class="bd-val">${b.booking_id}</span></div>
      <div class="bd-row"><span class="bd-label">Status</span><span class="bd-val"><span class="status-badge ${b.status}">${b.status}</span></span></div>
      <div class="bd-row"><span class="bd-label">Customer</span><span class="bd-val">${b.customer_name}</span></div>
      <div class="bd-row"><span class="bd-label">Phone</span><span class="bd-val">${b.customer_phone}</span></div>
      <div class="bd-row"><span class="bd-label">Email</span><span class="bd-val">${b.customer_email}</span></div>
      <div class="bd-row"><span class="bd-label">Car</span><span class="bd-val">${b.car_name}</span></div>
      <div class="bd-row"><span class="bd-label">Pickup Date</span><span class="bd-val">${b.pickup_date}</span></div>
      <div class="bd-row"><span class="bd-label">Return Date</span><span class="bd-val">${b.return_date}</span></div>
      <div class="bd-row"><span class="bd-label">Total Days</span><span class="bd-val">${b.total_days}</span></div>
      <div class="bd-row"><span class="bd-label">Extras</span><span class="bd-val">${extrasList}</span></div>
      ${b.discount_code ? `<div class="bd-row"><span class="bd-label">Discount</span><span class="bd-val">${b.discount_code} (−₹${b.discount_amount})</span></div>` : ''}
      <div class="bd-row"><span class="bd-label">Total Price</span><span class="bd-val" style="font-size:1.1rem;color:var(--navy)">₹${(b.total_price||0).toLocaleString('en-IN')}</span></div>
      ${b.special_requirements ? `<div class="bd-row"><span class="bd-label">Special Req.</span><span class="bd-val">${b.special_requirements}</span></div>` : ''}
      <div class="bd-row"><span class="bd-label">Booked On</span><span class="bd-val">${b.created_at}</span></div>
    `;
    document.getElementById('bookingModal').style.display = 'flex';
  } catch (err) { console.error(err); }
}

function closeBookingModal() { document.getElementById('bookingModal').style.display = 'none'; }

function exportBookings() {
  const params = new URLSearchParams();
  const status = document.getElementById('statusFilter').value;
  const from = document.getElementById('fromDate').value;
  const to = document.getElementById('toDate').value;
  if (status !== 'all') params.append('status', status);
  if (from) params.append('from_date', from);
  if (to) params.append('to_date', to);
  window.location.href = '/admin/api/bookings/export?' + params;
  showToast('Downloading Excel...', 'success');
}

function renderPagination(total, page, limit) {
  const pages = Math.ceil(total / limit);
  const el = document.getElementById('bookingsPagination');
  if (pages <= 1) { el.innerHTML = ''; return; }
  let html = '';
  for (let i = 1; i <= pages; i++) {
    html += `<button class="page-btn${i === page ? ' active' : ''}" onclick="goPage(${i})">${i}</button>`;
  }
  el.innerHTML = html;
}

function goPage(p) {
  currentPage = p;
  loadBookings();
}

function debounceSearch() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => { currentPage = 1; loadBookings(); }, 300);
}

// ── Calendar ───────────────────────────────────────────────
async function renderCalendar() {
  const res = await fetch(`/admin/api/bookings/calendar?year=${calYear}&month=${calMonth}`);
  const bookings = await res.json();

  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('calendarTitle').textContent = `${monthNames[calMonth - 1]} ${calYear}`;

  const firstDay = new Date(calYear, calMonth - 1, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const today = new Date().toISOString().split('T')[0];

  // Group bookings by pickup date
  const byDate = {};
  bookings.forEach(b => {
    const d = b.pickup_date;
    if (!byDate[d]) byDate[d] = [];
    byDate[d].push(b);
  });

  let html = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => `<div class="cal-header">${d}</div>`).join('');

  // Empty cells before first day
  for (let i = 0; i < firstDay; i++) html += '<div class="cal-day other-month"></div>';

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${calYear}-${String(calMonth).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const isToday = dateStr === today;
    const dayBookings = byDate[dateStr] || [];

    html += `<div class="cal-day${isToday ? ' today' : ''}" onclick="showCalendarDetail('${dateStr}', ${JSON.stringify(dayBookings).replace(/"/g,'&quot;')})">
      <span class="cal-num">${day}</span>
      <div class="cal-events">
        ${dayBookings.slice(0, 2).map(b => `
          <div class="cal-event ${b.status}" title="${b.customer_name} – ${b.car_name}">${b.customer_name.split(' ')[0]}</div>
        `).join('')}
        ${dayBookings.length > 2 ? `<span class="cal-more">+${dayBookings.length - 2} more</span>` : ''}
      </div>
    </div>`;
  }

  document.getElementById('calendarGrid').innerHTML = html;
  document.getElementById('calendarDetail').style.display = 'none';
}

function changeMonth(dir) {
  calMonth += dir;
  if (calMonth > 12) { calMonth = 1; calYear++; }
  if (calMonth < 1) { calMonth = 12; calYear--; }
  renderCalendar();
}

function showCalendarDetail(date, bookings) {
  const det = document.getElementById('calendarDetail');
  const title = document.getElementById('calendarDetailTitle');
  const list = document.getElementById('calendarDetailList');

  title.textContent = new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  if (!bookings || !bookings.length) {
    list.innerHTML = '<p style="color:var(--text-muted)">No bookings on this date.</p>';
  } else {
    list.innerHTML = `<table class="admin-table" style="margin-top:8px">
      <thead><tr><th>Booking ID</th><th>Customer</th><th>Car</th><th>Return</th><th>Status</th></tr></thead>
      <tbody>
        ${bookings.map(b => `
          <tr>
            <td><code>${b.booking_id}</code></td>
            <td>${b.customer_name}</td>
            <td>${b.car_name}</td>
            <td>${b.return_date}</td>
            <td><span class="status-badge ${b.status}">${b.status}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
  }
  det.style.display = 'block';
}

// ── Cars ───────────────────────────────────────────────────
async function loadAdminCars() {
  try {
    const res = await fetch('/admin/api/cars');
    const cars = await res.json();
    renderAdminCars(cars);
  } catch { showToast('Failed to load cars', 'error'); }
}

function renderAdminCars(cars) {
  const grid = document.getElementById('carsAdminGrid');
  if (!cars.length) {
    grid.innerHTML = '<p style="color:var(--text-muted)">No cars yet. Add your first car!</p>';
    return;
  }
  grid.innerHTML = cars.map(c => `
    <div class="car-admin-card">
      <div class="car-admin-img">
        <img src="${c.image_url || 'https://via.placeholder.com/280x160?text=' + encodeURIComponent(c.name)}"
             alt="${c.name}" onerror="this.src='https://via.placeholder.com/280x160?text=No+Image'" />
        <span class="car-avail-badge ${c.available ? 'avail' : 'unavail'}">${c.available ? 'Available' : 'Unavailable'}</span>
      </div>
      <div class="car-admin-body">
        <h4>${c.name}</h4>
        <div class="car-meta">
          <span><i class="fas fa-tag"></i>${c.type}</span>
          <span><i class="fas fa-users"></i>${c.seats} Seats</span>
          <span><i class="fas fa-gears"></i>${c.transmission}</span>
        </div>
        <div class="car-admin-price">₹${c.price_per_day.toLocaleString('en-IN')}<span style="font-size:0.78rem;font-weight:400;color:var(--text-muted)">/day</span></div>
        <div class="car-admin-actions">
          <button class="car-btn edit" onclick="openCarModal(${c.id})"><i class="fas fa-pen"></i> Edit</button>
          <button class="car-btn toggle" onclick="toggleCarAvail(${c.id}, ${c.available})">${c.available ? '<i class="fas fa-eye-slash"></i> Disable' : '<i class="fas fa-eye"></i> Enable'}</button>
          <button class="car-btn delete" onclick="deleteCar(${c.id})"><i class="fas fa-trash"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

// ── Car image upload ───────────────────────────────────────
async function uploadCarImage(input) {
  const file = input.files[0];
  if (!file) return;
  const status = document.getElementById('carImageUploadStatus');
  const preview = document.getElementById('carImagePreview');
  const wrap = document.getElementById('carImagePreviewWrap');
  status.textContent = 'Uploading...';
  wrap.style.display = 'block';
  preview.src = URL.createObjectURL(file); // instant local preview

  const fd = new FormData();
  fd.append('image', file);
  try {
    const res = await fetch('/admin/api/cars/upload-image', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.url) {
      document.getElementById('carImage').value = data.url;
      status.textContent = '✓ Uploaded';
      status.style.color = 'var(--success, #27ae60)';
    } else {
      status.textContent = data.error || 'Upload failed';
      status.style.color = '#e74c3c';
    }
  } catch {
    status.textContent = 'Upload failed';
    status.style.color = '#e74c3c';
  }
}

function openCarModal(id = null) {
  editingCarId = id;
  document.getElementById('carModalTitle').textContent = id ? 'Edit Car' : 'Add New Car';
  document.getElementById('carForm').reset();
  document.getElementById('carId').value = '';
  document.getElementById('carAvailable').checked = true;
  document.getElementById('carImagePreviewWrap').style.display = 'none';
  document.getElementById('carImageUploadStatus').textContent = '';

  if (id) {
    fetch('/admin/api/cars').then(r => r.json()).then(cars => {
      const car = cars.find(c => c.id === id);
      if (!car) return;
      document.getElementById('carId').value = car.id;
      document.getElementById('carName').value = car.name;
      document.getElementById('carType').value = car.type;
      document.getElementById('carSeats').value = car.seats;
      document.getElementById('carTrans').value = car.transmission;
      document.getElementById('carPrice').value = car.price_per_day;
      document.getElementById('carImage').value = car.image_url || '';
      document.getElementById('carFeatures').value = (car.features || []).join(', ');
      document.getElementById('carAvailable').checked = !!car.available;
      if (car.image_url) {
        document.getElementById('carImagePreview').src = car.image_url;
        document.getElementById('carImagePreviewWrap').style.display = 'block';
      }
    });
  }
  document.getElementById('carModal').style.display = 'flex';
}

function closeCarModal() { document.getElementById('carModal').style.display = 'none'; }

document.getElementById('carForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const id = document.getElementById('carId').value;
  const featuresRaw = document.getElementById('carFeatures').value;
  const features = featuresRaw.split(',').map(f => f.trim()).filter(Boolean);

  const payload = {
    name: document.getElementById('carName').value,
    type: document.getElementById('carType').value,
    seats: document.getElementById('carSeats').value,
    transmission: document.getElementById('carTrans').value,
    price_per_day: document.getElementById('carPrice').value,
    image_url: document.getElementById('carImage').value,
    features, available: document.getElementById('carAvailable').checked
  };

  try {
    const method = id ? 'PUT' : 'POST';
    const url = id ? `/admin/api/cars/${id}` : '/admin/api/cars';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      closeCarModal();
      showToast(id ? 'Car updated!' : 'Car added!', 'success');
      loadAdminCars();
    } else {
      showToast(data.error || 'Save failed', 'error');
    }
  } catch { showToast('Save failed', 'error'); }
});

async function toggleCarAvail(id, current) {
  try {
    const res = await fetch(`/admin/api/cars/${id}/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: !current })
    });
    if (res.ok) { showToast('Availability updated', 'success'); loadAdminCars(); }
  } catch { showToast('Update failed', 'error'); }
}

async function deleteCar(id) {
  if (!confirm('Delete this car?')) return;
  try {
    const res = await fetch(`/admin/api/cars/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) { showToast('Car deleted', 'success'); loadAdminCars(); }
    else showToast(data.error, 'error');
  } catch { showToast('Delete failed', 'error'); }
}

// ── Discounts ──────────────────────────────────────────────
async function loadDiscounts() {
  try {
    const res = await fetch('/admin/api/discounts');
    const discounts = await res.json();
    renderDiscounts(discounts);
  } catch { showToast('Failed to load discounts', 'error'); }
}

function renderDiscounts(discounts) {
  const tbody = document.getElementById('discountsTbody');
  if (!discounts.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:40px">No discount codes yet</td></tr>';
    return;
  }
  tbody.innerHTML = discounts.map(d => `
    <tr>
      <td><strong>${d.code}</strong></td>
      <td>${d.type === 'percentage' ? 'Percentage' : 'Fixed'}</td>
      <td>${d.type === 'percentage' ? d.value + '%' : '₹' + d.value}</td>
      <td>${d.valid_from || '—'}</td>
      <td>${d.valid_to || '—'}</td>
      <td>${d.times_used} / ${d.usage_limit === 0 ? '∞' : d.usage_limit}</td>
      <td><span class="disc-active ${d.active ? 'on' : 'off'}">${d.active ? 'Active' : 'Inactive'}</span></td>
      <td>
        <div class="action-btns">
          <button class="action-btn edit" onclick="openDiscountModal(${d.id})" title="Edit"><i class="fas fa-pen"></i></button>
          <button class="action-btn view" onclick="toggleDiscount(${d.id})" title="Toggle">${d.active ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>'}</button>
          <button class="action-btn delete" onclick="deleteDiscount(${d.id})" title="Delete"><i class="fas fa-trash"></i></button>
        </div>
      </td>
    </tr>
  `).join('');
}

async function openDiscountModal(id = null) {
  editingDiscountId = id;
  document.getElementById('discountModalTitle').textContent = id ? 'Edit Discount Code' : 'Create Discount Code';
  document.getElementById('discountForm').reset();
  document.getElementById('discountId').value = '';
  document.getElementById('dActive').checked = true;

  if (id) {
    const res = await fetch('/admin/api/discounts');
    const discounts = await res.json();
    const d = discounts.find(x => x.id === id);
    if (!d) return;
    document.getElementById('discountId').value = d.id;
    document.getElementById('dCode').value = d.code;
    document.getElementById('dType').value = d.type;
    document.getElementById('dValue').value = d.value;
    document.getElementById('dFrom').value = d.valid_from || '';
    document.getElementById('dTo').value = d.valid_to || '';
    document.getElementById('dLimit').value = d.usage_limit;
    document.getElementById('dActive').checked = !!d.active;
  }
  document.getElementById('discountModal').style.display = 'flex';
}

function closeDiscountModal() { document.getElementById('discountModal').style.display = 'none'; }

document.getElementById('discountForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const id = document.getElementById('discountId').value;
  const payload = {
    code: document.getElementById('dCode').value,
    type: document.getElementById('dType').value,
    value: document.getElementById('dValue').value,
    valid_from: document.getElementById('dFrom').value,
    valid_to: document.getElementById('dTo').value,
    applicable_cars: 'all',
    usage_limit: document.getElementById('dLimit').value,
    active: document.getElementById('dActive').checked
  };

  try {
    const method = id ? 'PUT' : 'POST';
    const url = id ? `/admin/api/discounts/${id}` : '/admin/api/discounts';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      closeDiscountModal();
      showToast(id ? 'Discount updated!' : 'Discount created!', 'success');
      loadDiscounts();
    } else {
      showToast(data.error || 'Save failed', 'error');
    }
  } catch { showToast('Save failed', 'error'); }
});

async function toggleDiscount(id) {
  try {
    const res = await fetch(`/admin/api/discounts/${id}/toggle`, { method: 'PATCH' });
    if (res.ok) { showToast('Status toggled', 'success'); loadDiscounts(); }
  } catch { showToast('Toggle failed', 'error'); }
}

async function deleteDiscount(id) {
  if (!confirm('Delete this discount code?')) return;
  try {
    const res = await fetch(`/admin/api/discounts/${id}`, { method: 'DELETE' });
    if (res.ok) { showToast('Discount deleted', 'success'); loadDiscounts(); }
  } catch { showToast('Delete failed', 'error'); }
}

// ── Settings ───────────────────────────────────────────────
async function loadSettings() {
  try {
    const res = await fetch('/admin/api/settings');
    const s = await res.json();
    document.getElementById('sBusinessName').value = s.business_name || '';
    document.getElementById('sPhone').value = s.business_phone || '';
    document.getElementById('sEmail').value = s.email || '';
    document.getElementById('sAddress').value = s.address || '';
    document.getElementById('sWhatsapp').value = s.whatsapp_number || '';
    document.getElementById('sWebsite').value = s.website_url || '';
    document.getElementById('sWaNotif').checked = s.whatsapp_notifications === '1';
    // Support fields
    document.getElementById('sSupportPhone').value = s.support_phone || '';
    document.getElementById('sSupportEmail').value = s.support_email || '';
    document.getElementById('sSupportWhatsapp').value = s.support_whatsapp || '';
  } catch {}
}

document.getElementById('supportForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const msg = document.getElementById('supportMsg');
  try {
    const res = await fetch('/admin/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        support_phone:    document.getElementById('sSupportPhone').value,
        support_email:    document.getElementById('sSupportEmail').value,
        support_whatsapp: document.getElementById('sSupportWhatsapp').value
      })
    });
    if (res.ok) showToast('Support info saved!', 'success');
    else showToast('Save failed', 'error');
  } catch { showToast('Save failed', 'error'); }
});

document.getElementById('settingsForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const payload = {
    business_name: document.getElementById('sBusinessName').value,
    business_phone: document.getElementById('sPhone').value,
    email: document.getElementById('sEmail').value,
    address: document.getElementById('sAddress').value,
    whatsapp_number: document.getElementById('sWhatsapp').value,
    website_url: document.getElementById('sWebsite').value,
    whatsapp_notifications: document.getElementById('sWaNotif').checked ? '1' : '0'
  };
  try {
    const res = await fetch('/admin/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    if (res.ok) showToast('Settings saved!', 'success');
    else showToast('Save failed', 'error');
  } catch { showToast('Save failed', 'error'); }
});

document.getElementById('passwordForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const msg = document.getElementById('pwMsg');
  const np = document.getElementById('newPw').value;
  const cp = document.getElementById('confirmPw').value;
  if (np !== cp) {
    msg.textContent = 'New passwords do not match';
    msg.className = 'settings-msg error';
    return;
  }
  try {
    const res = await fetch('/admin/api/password', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password: document.getElementById('currentPw').value, new_password: np })
    });
    const data = await res.json();
    if (data.success) {
      msg.textContent = 'Password changed successfully!';
      msg.className = 'settings-msg success';
      document.getElementById('passwordForm').reset();
    } else {
      msg.textContent = data.error || 'Failed';
      msg.className = 'settings-msg error';
    }
  } catch {
    msg.textContent = 'Request failed';
    msg.className = 'settings-msg error';
  }
});

// ── Close modals on overlay click ─────────────────────────
['carModal','discountModal','bookingModal'].forEach(id => {
  document.getElementById(id).addEventListener('click', function(e) {
    if (e.target === this) this.style.display = 'none';
  });
});

// ── Init ───────────────────────────────────────────────────
checkAuth();
