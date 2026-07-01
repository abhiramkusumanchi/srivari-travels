/**
 * Srivari Travels – Car Rental Booking Platform
 * Node.js + Express + sql.js (pure-JS SQLite)
 */

require('dotenv').config();
const express    = require('express');
const session    = require('express-session');
const bcrypt     = require('bcryptjs');
const initSqlJs  = require('sql.js');
const XLSX       = require('xlsx');
const path       = require('path');
const fs         = require('fs');
const rateLimit  = require('express-rate-limit');
const helmet     = require('helmet');
const compression = require('compression');

const app  = express();
const PORT = process.env.PORT || 3000;
// Use /data volume on Railway (persistent), fallback to local for dev
const DB_PATH = process.env.RAILWAY_VOLUME_MOUNT_PATH
  ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'srivari.db')
  : path.join(__dirname, 'srivari.db');

// ─────────────────────────────────────────────
// PURE-JS SQLITE WRAPPER (mimics better-sqlite3 sync API)
// ─────────────────────────────────────────────
let _sqlDb; // raw sql.js Database

function saveDB() {
  const data = _sqlDb.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

const db = {
  exec(sql) { _sqlDb.exec(sql); },
  pragma(p)  { try { _sqlDb.exec('PRAGMA ' + p + ';'); } catch {} },

  prepare(sql) {
    const self = this;
    const isWrite = /^\s*(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|REPLACE)/i.test(sql);
    return {
      /** Run statement (write). Accepts positional args or one object of named values. */
      run(...args) {
        let params = [];
        if (args.length === 1 && args[0] !== null && typeof args[0] === 'object' && !Array.isArray(args[0])) {
          // named-param object: { key: value } → bind as :key / @key / $key
          const obj = args[0];
          const named = {};
          for (const k of Object.keys(obj)) named[':' + k] = obj[k];
          _sqlDb.run(sql, named);
        } else {
          params = args.flat();
          _sqlDb.run(sql, params);
        }
        const lastId = (_sqlDb.exec('SELECT last_insert_rowid()')[0]?.values[0][0]) || 0;
        const changes = _sqlDb.getRowsModified();
        saveDB();
        return { lastInsertRowid: lastId, changes };
      },
      /** Return first matching row as a plain object (or undefined). */
      get(...args) {
        const stmt = _sqlDb.prepare(sql);
        stmt.bind(args.flat());
        const row = stmt.step() ? stmt.getAsObject() : undefined;
        stmt.free();
        return row;
      },
      /** Return all matching rows as an array of plain objects. */
      all(...args) {
        const stmt = _sqlDb.prepare(sql);
        stmt.bind(args.flat());
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      }
    };
  }
};

// ─────────────────────────────────────────────
// SCHEMA + SEED
// ─────────────────────────────────────────────
function initDB() {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      seats INTEGER NOT NULL,
      transmission TEXT NOT NULL,
      price_per_day INTEGER NOT NULL,
      image_url TEXT DEFAULT '',
      features TEXT DEFAULT '[]',
      available INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id TEXT UNIQUE NOT NULL,
      car_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      pickup_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      total_days INTEGER NOT NULL,
      with_driver INTEGER DEFAULT 0,
      extras TEXT DEFAULT '{}',
      total_price INTEGER NOT NULL,
      discount_code TEXT,
      discount_amount INTEGER DEFAULT 0,
      special_requirements TEXT,
      status TEXT DEFAULT 'Pending',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS discounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      value INTEGER NOT NULL,
      valid_from TEXT,
      valid_to TEXT,
      applicable_cars TEXT DEFAULT 'all',
      usage_limit INTEGER DEFAULT 0,
      times_used INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Admin user
  if (!db.prepare('SELECT id FROM admin_users WHERE username = ?').get('admin')) {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'admin123', 10);
    db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run('admin', hash);
    console.log('✅ Admin user created  (admin / admin123)');
  }

  // Default settings
  const upsertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  [
    ['business_name',           'Srivari Travels'],
    ['business_phone',          '+91 98765 43210'],
    ['whatsapp_number',         process.env.WHATSAPP_NUMBER || '919876543210'],
    ['website_url',             process.env.WEBSITE_URL    || 'http://localhost:3000'],
    ['whatsapp_notifications',  '1'],
    ['email',                   'info@srivaritravels.com'],
    ['address',                 'Chennai, Tamil Nadu, India'],
    ['support_phone',           '9391661915'],
    ['support_email',           'eeswararaokusumanchi@gmail.com'],
    ['support_whatsapp',        '919391661915']
  ].forEach(([k, v]) => upsertSetting.run(k, v));

  // Sample cars
  if (db.prepare('SELECT COUNT(*) as c FROM cars').get().c === 0) {
    const insertCar = db.prepare(
      'INSERT INTO cars (name,type,seats,transmission,price_per_day,image_url,features) VALUES (?,?,?,?,?,?,?)'
    );
    [
      ['Toyota Camry',    'Sedan',   5, 'Automatic', 2500, 'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?w=600&q=80', JSON.stringify(['AC','Bluetooth','USB Charging','Airbags'])],
      ['Honda City',      'Sedan',   5, 'Manual',    2000, 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=600&q=80', JSON.stringify(['AC','Bluetooth','Power Windows','Central Locking'])],
      ['Mahindra Scorpio','SUV',     7, 'Manual',    3500, 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=600&q=80', JSON.stringify(['AC','4WD','Roof Rails','Alloy Wheels','Bluetooth'])],
      ['Toyota Fortuner', 'SUV',     7, 'Automatic', 5500, 'https://images.unsplash.com/photo-1606016159991-dfe4f2746ad5?w=600&q=80', JSON.stringify(['AC','4WD','Leather Seats','Sunroof','Android Auto'])],
      ['Mercedes E-Class','Luxury',  5, 'Automatic', 8000, 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=600&q=80', JSON.stringify(['AC','Leather Seats','Panoramic Sunroof','Ambient Lighting','Premium Audio'])],
      ['BMW 5 Series',    'Luxury',  5, 'Automatic', 9000, 'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=600&q=80', JSON.stringify(['AC','Leather Seats','Sunroof','Harman Kardon Audio','HUD'])]
    ].forEach(row => insertCar.run(...row));

    db.prepare("INSERT OR IGNORE INTO discounts (code,type,value,applicable_cars,usage_limit,active) VALUES (?,?,?,?,?,?)")
      .run('WELCOME10', 'percentage', 10, 'all', 100, 1);
    console.log('✅ Sample cars + discount seeded');
  }

  saveDB();
  console.log('✅ Database ready');
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function generateBookingId() { return 'BK' + Date.now() + Math.floor(Math.random() * 100); }
function getSetting(key) { return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value; }

// ─────────────────────────────────────────────
// MIDDLEWARE
// ─────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false })); // security headers
app.use(compression());                            // gzip all responses
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Car image uploads ──────────────────────────────────────
const multer = require('multer');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads', 'cars');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const carImageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, 'car-' + Date.now() + ext);
  }
});
const carImageUpload = multer({
  storage: carImageStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed'));
  }
});
app.use(session({
  secret: process.env.SESSION_SECRET || 'srivari-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 8 * 60 * 60 * 1000 }
}));

function requireAuth(req, res, next) {
  if (req.session?.adminLoggedIn) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

// ─────────────────────────────────────────────
// PUBLIC API – AI CHATBOT (Gemini)
// ─────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) return res.status(400).json({ error: 'Message required' });

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return res.json({ reply: "AI assistant is not configured yet. Please contact us at 9391661915." });

    // Build fleet context from DB
    const cars = db.prepare('SELECT name, type, seats, transmission, price_per_day FROM cars WHERE available=1').all()
      .map(c => `${c.name} (${c.type}, ${c.seats} seats, ${c.transmission}, ₹${c.price_per_day}/day)`).join('\n');

    const systemPrompt = `You are a helpful booking assistant for Srivari Travels, a premium car rental company in India.

Available Cars:
${cars || 'Check our fleet page for available cars'}

Services: Self-drive and with chauffeur options available.
Add-ons: GPS Navigation (+₹100/day), Child Seat (+₹150/day), Full Insurance (+₹200/day), Driver (+₹500/day)
Support: Call/WhatsApp 9391661915 | Email: eeswararaokusumanchi@gmail.com

Rules:
- Be helpful, friendly and concise
- Help customers choose the right car based on their needs
- Guide them to book via the "Book Now" section
- Answer in the same language the customer uses (English or Telugu or Hindi)
- Keep replies short (2-4 sentences max)`;

    // Build messages in OpenAI format (Groq is OpenAI-compatible)
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.map(h => ({
        role: h.role === 'model' ? 'assistant' : h.role,
        content: h.parts ? h.parts[0].text : (h.content || '')
      })),
      { role: 'user', content: message }
    ];

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages,
        max_tokens: 300,
        temperature: 0.7
      })
    });

    const data = await response.json();
    if (data.error) {
      console.error('Groq API error:', JSON.stringify(data.error));
      return res.json({ reply: "AI assistant is temporarily unavailable. Please contact us at 9391661915." });
    }
    const reply = data?.choices?.[0]?.message?.content || "Sorry, I couldn't process that. Please try again.";
    res.json({ reply });
  } catch (err) {
    console.error('Chat error:', err.message);
    res.json({ reply: "Sorry, I'm having trouble right now. Please contact us directly." });
  }
});

// ─────────────────────────────────────────────
// PUBLIC API – SUPPORT CONTACT
app.get('/api/support', (req, res) => {
  res.json({
    phone:     getSetting('support_phone')    || '',
    email:     getSetting('support_email')    || '',
    whatsapp:  getSetting('support_whatsapp') || ''
  });
});

// PUBLIC API – BOOKING STATUS LOOKUP
// ─────────────────────────────────────────────
app.get('/api/bookings/status/:bookingId', (req, res) => {
  try {
    const row = db.prepare(`
      SELECT b.booking_id, b.customer_name, b.pickup_date, b.return_date,
             b.total_days, b.total_price, b.status, b.with_driver,
             b.created_at, c.name AS car_name, c.type AS car_type,
             c.image_url AS car_image
      FROM bookings b
      JOIN cars c ON b.car_id = c.id
      WHERE b.booking_id = ?
    `).get(req.params.bookingId.toUpperCase());
    if (!row) return res.status(404).json({ error: 'Booking not found' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUBLIC API – CARS
// ─────────────────────────────────────────────
app.get('/api/cars', (req, res) => {
  try {
    const { type, transmission, seats, max_price } = req.query;
    let sql    = 'SELECT * FROM cars WHERE available = 1';
    const args = [];
    if (type && type !== 'all')         { sql += ' AND type = ?';         args.push(type); }
    if (transmission && transmission !== 'all') { sql += ' AND transmission = ?'; args.push(transmission); }
    if (seats)     { sql += ' AND seats >= ?';       args.push(+seats); }
    if (max_price) { sql += ' AND price_per_day <= ?'; args.push(+max_price); }
    sql += ' ORDER BY price_per_day ASC';

    const cars = db.prepare(sql).all(...args)
      .map(c => ({ ...c, features: JSON.parse(c.features || '[]'), available: !!c.available }));
    res.json(cars);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/cars/:id', (req, res) => {
  try {
    const car = db.prepare('SELECT * FROM cars WHERE id = ?').get(req.params.id);
    if (!car) return res.status(404).json({ error: 'Car not found' });
    res.json({ ...car, features: JSON.parse(car.features || '[]'), available: !!car.available });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// PUBLIC API – DISCOUNTS
// ─────────────────────────────────────────────
app.post('/api/discounts/validate', (req, res) => {
  try {
    const { code, car_id, total } = req.body;
    if (!code) return res.json({ valid: false, message: 'No code provided' });

    const d = db.prepare('SELECT * FROM discounts WHERE code = ? AND active = 1').get(code.toUpperCase().trim());
    if (!d) return res.json({ valid: false, message: 'Invalid discount code' });

    const now = new Date().toISOString().split('T')[0];
    if (d.valid_from && now < d.valid_from) return res.json({ valid: false, message: 'Discount not active yet' });
    if (d.valid_to   && now > d.valid_to)   return res.json({ valid: false, message: 'Discount has expired' });
    if (d.usage_limit > 0 && d.times_used >= d.usage_limit) return res.json({ valid: false, message: 'Usage limit reached' });

    if (d.applicable_cars !== 'all') {
      const ids = JSON.parse(d.applicable_cars);
      if (!ids.includes(+car_id)) return res.json({ valid: false, message: 'Not applicable to this car' });
    }

    const subtotal      = +total || 0;
    const discountAmount = d.type === 'percentage'
      ? Math.round(subtotal * d.value / 100)
      : Math.min(d.value, subtotal);

    res.json({
      valid: true,
      discount_amount: discountAmount,
      message: `${d.type === 'percentage' ? d.value + '%' : '₹' + d.value} discount applied!`
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// PUBLIC API – CREATE BOOKING
// ─────────────────────────────────────────────
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3,                    // max 3 bookings per IP per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many booking attempts. Please try again after an hour.' }
});

app.post('/api/bookings', bookingLimiter, (req, res) => {
  try {
    const {
      car_id, customer_name, customer_phone, customer_email,
      pickup_date, return_date, with_driver, extras,
      discount_code, discount_amount, special_requirements
    } = req.body;

    if (!car_id || !customer_name || !customer_phone || !customer_email || !pickup_date || !return_date)
      return res.status(400).json({ error: 'Missing required fields' });

    // Validate Indian mobile number (10 digits, starts with 6-9)
    const cleanPhone = String(customer_phone).trim().replace(/[\s\-\+]/g, '').replace(/^91/, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone))
      return res.status(400).json({ error: 'Invalid phone number. Please enter a valid 10-digit Indian mobile number.' });

    const car = db.prepare('SELECT * FROM cars WHERE id = ? AND available = 1').get(+car_id);
    if (!car) return res.status(404).json({ error: 'Car not found or unavailable' });

    const pickup  = new Date(pickup_date);
    const returnD = new Date(return_date);
    if (returnD <= pickup) return res.status(400).json({ error: 'Return date must be after pickup date' });

    const totalDays   = Math.ceil((returnD - pickup) / 86400000);
    const parsedExtras = typeof extras === 'string' ? JSON.parse(extras) : (extras || {});
    const driverOn    = with_driver === 1 || with_driver === '1' || with_driver === true;

    let subtotal = car.price_per_day * totalDays;
    if (driverOn)              subtotal += 500 * totalDays;
    if (parsedExtras.gps)      subtotal += 100 * totalDays;
    if (parsedExtras.child_seat) subtotal += 150 * totalDays;
    if (parsedExtras.insurance)  subtotal += 200 * totalDays;

    const discountAmt = +discount_amount || 0;
    const totalPrice  = Math.max(0, subtotal - discountAmt);

    if (discount_code) {
      db.prepare('UPDATE discounts SET times_used = times_used + 1 WHERE code = ?')
        .run(discount_code.toUpperCase());
    }

    const bookingId = generateBookingId();
    db.prepare(`
      INSERT INTO bookings
        (booking_id,car_id,customer_name,customer_phone,customer_email,
         pickup_date,return_date,total_days,with_driver,extras,
         total_price,discount_code,discount_amount,special_requirements)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      bookingId, +car_id, customer_name, customer_phone, customer_email,
      pickup_date, return_date, totalDays, driverOn ? 1 : 0,
      JSON.stringify(parsedExtras), totalPrice,
      discount_code || null, discountAmt, special_requirements || null
    );

    // Build WhatsApp URL for admin notification
    const waNumber  = getSetting('whatsapp_number');
    const waEnabled = getSetting('whatsapp_notifications') === '1';
    const siteUrl   = getSetting('website_url') || 'http://localhost:' + PORT;
    let waUrl = null;
    if (waEnabled && waNumber) {
      waUrl = `https://wa.me/${waNumber}?text=` + encodeURIComponent(
        `🚗 NEW BOOKING - Srivari Travels\n` +
        `Booking ID: ${bookingId}\n` +
        `Customer: ${customer_name}\n` +
        `Phone: ${customer_phone}\n` +
        `Car: ${car.name}\n` +
        `Dates: ${pickup_date} to ${return_date} (${totalDays} days)\n` +
        `Total: ₹${totalPrice.toLocaleString('en-IN')}\n` +
        `View details: ${siteUrl}/admin`
      );
    }

    res.json({ success: true, booking_id: bookingId, total_price: totalPrice, total_days: totalDays, whatsapp_url: waUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────
// ADMIN AUTH
// ─────────────────────────────────────────────
app.post('/admin/api/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
    const user = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
    if (!user || !bcrypt.compareSync(password, user.password_hash))
      return res.status(401).json({ error: 'Invalid credentials' });
    req.session.adminLoggedIn  = true;
    req.session.adminUsername  = user.username;
    res.json({ success: true, username: user.username });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/admin/api/logout', (req, res) => { req.session.destroy(); res.json({ success: true }); });
app.get('/admin/api/me', requireAuth, (req, res) => res.json({ username: req.session.adminUsername }));

// ─────────────────────────────────────────────
// ADMIN DASHBOARD
// ─────────────────────────────────────────────
app.get('/admin/api/dashboard', requireAuth, (req, res) => {
  try {
    const today   = new Date().toISOString().split('T')[0];
    const weekAgo = new Date(Date.now() - 7  * 86400000).toISOString().split('T')[0];
    const monAgo  = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];

    const g = (sql, ...p) => db.prepare(sql).get(...p);
    const stats = {
      totalBookings:  g('SELECT COUNT(*) as c FROM bookings').c,
      todayBookings:  g("SELECT COUNT(*) as c FROM bookings WHERE date(created_at) = ?", today).c,
      weekBookings:   g("SELECT COUNT(*) as c FROM bookings WHERE date(created_at) >= ?", weekAgo).c,
      monthBookings:  g("SELECT COUNT(*) as c FROM bookings WHERE date(created_at) >= ?", monAgo).c,
      pendingCount:   g("SELECT COUNT(*) as c FROM bookings WHERE status = 'Pending'").c,
      confirmedCount: g("SELECT COUNT(*) as c FROM bookings WHERE status = 'Confirmed'").c,
      completedCount: g("SELECT COUNT(*) as c FROM bookings WHERE status = 'Completed'").c,
      cancelledCount: g("SELECT COUNT(*) as c FROM bookings WHERE status = 'Cancelled'").c,
      totalRevenue:   g("SELECT COALESCE(SUM(total_price),0) as r FROM bookings WHERE status != 'Cancelled'").r,
      monthRevenue:   g("SELECT COALESCE(SUM(total_price),0) as r FROM bookings WHERE status != 'Cancelled' AND date(created_at) >= ?", monAgo).r,
      popularCar:     g("SELECT c.name FROM bookings b JOIN cars c ON b.car_id=c.id GROUP BY b.car_id ORDER BY COUNT(*) DESC LIMIT 1")?.name || 'N/A'
    };

    const recentBookings = db.prepare(
      'SELECT b.*, c.name as car_name FROM bookings b JOIN cars c ON b.car_id=c.id ORDER BY b.created_at DESC LIMIT 5'
    ).all();

    const revenueByDay = db.prepare(
      "SELECT date(created_at) as day, SUM(total_price) as revenue, COUNT(*) as count FROM bookings WHERE status!='Cancelled' AND date(created_at)>=? GROUP BY day ORDER BY day"
    ).all(weekAgo);

    res.json({ stats, recentBookings, revenueByDay });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// ADMIN BOOKINGS
// ─────────────────────────────────────────────
app.get('/admin/api/bookings', requireAuth, (req, res) => {
  try {
    const { status, car_id, from_date, to_date, search, page = 1, limit = 20 } = req.query;
    let sql = 'SELECT b.*, c.name as car_name FROM bookings b JOIN cars c ON b.car_id=c.id WHERE 1=1';
    const args = [];

    if (status && status !== 'all')   { sql += ' AND b.status = ?';        args.push(status); }
    if (car_id && car_id !== 'all')   { sql += ' AND b.car_id = ?';        args.push(+car_id); }
    if (from_date) { sql += ' AND b.pickup_date >= ?'; args.push(from_date); }
    if (to_date)   { sql += ' AND b.pickup_date <= ?'; args.push(to_date); }
    if (search) {
      sql += ' AND (b.customer_name LIKE ? OR b.customer_phone LIKE ? OR b.booking_id LIKE ?)';
      const s = `%${search}%`;
      args.push(s, s, s);
    }

    const total = db.prepare(sql.replace('SELECT b.*, c.name as car_name', 'SELECT COUNT(*) as c')).get(...args).c;
    sql += ' ORDER BY b.created_at DESC LIMIT ? OFFSET ?';
    args.push(+limit, (+page - 1) * +limit);

    const bookings = db.prepare(sql).all(...args);
    res.json({ bookings, total, page: +page, limit: +limit });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/admin/api/bookings/calendar', requireAuth, (req, res) => {
  try {
    const y = req.query.year  || new Date().getFullYear();
    const m = String(req.query.month || new Date().getMonth() + 1).padStart(2, '0');
    const bookings = db.prepare(`
      SELECT b.booking_id, b.customer_name, b.pickup_date, b.return_date, b.status, b.total_price, c.name as car_name
      FROM bookings b JOIN cars c ON b.car_id=c.id
      WHERE b.pickup_date <= ? AND b.return_date >= ?
      ORDER BY b.pickup_date
    `).all(`${y}-${m}-31`, `${y}-${m}-01`);
    res.json(bookings);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/api/bookings/:id/status', requireAuth, (req, res) => {
  try {
    const { status } = req.body;
    if (!['Pending','Confirmed','Completed','Cancelled'].includes(status))
      return res.status(400).json({ error: 'Invalid status' });
    const r = db.prepare("UPDATE bookings SET status=?, updated_at=datetime('now','localtime') WHERE id=?").run(status, +req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Booking not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/admin/api/bookings/:id', requireAuth, (req, res) => {
  try {
    const r = db.prepare('DELETE FROM bookings WHERE id = ?').run(+req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Booking not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/admin/api/bookings/export', requireAuth, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT b.booking_id "Booking ID", c.name "Car", b.customer_name "Customer",
             b.customer_phone "Phone", b.customer_email "Email",
             b.pickup_date "Pickup Date", b.return_date "Return Date",
             b.total_days "Days",
             CASE WHEN b.with_driver=1 THEN 'Yes' ELSE 'No' END "With Driver",
             b.total_price "Total (INR)", b.discount_code "Discount Code",
             b.discount_amount "Discount (INR)", b.status "Status",
             b.special_requirements "Special Requirements", b.created_at "Booked On"
      FROM bookings b JOIN cars c ON b.car_id=c.id ORDER BY b.created_at DESC
    `).all();

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Array(15).fill({ wch: 18 });
    XLSX.utils.book_append_sheet(wb, ws, 'Bookings');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Disposition', `attachment; filename="srivari-bookings-${new Date().toISOString().split('T')[0]}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// ADMIN CARS
// ─────────────────────────────────────────────
app.get('/admin/api/cars', requireAuth, (req, res) => {
  try {
    const cars = db.prepare('SELECT * FROM cars ORDER BY id').all()
      .map(c => ({ ...c, features: JSON.parse(c.features || '[]'), available: !!c.available }));
    res.json(cars);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/admin/api/cars', requireAuth, (req, res) => {
  try {
    const { name, type, seats, transmission, price_per_day, image_url, features, available } = req.body;
    if (!name || !type || !seats || !transmission || !price_per_day)
      return res.status(400).json({ error: 'Missing required fields' });
    const r = db.prepare(
      'INSERT INTO cars (name,type,seats,transmission,price_per_day,image_url,features,available) VALUES (?,?,?,?,?,?,?,?)'
    ).run(name, type, +seats, transmission, +price_per_day, image_url || '', JSON.stringify(features || []), available ? 1 : 0);
    res.json({ success: true, id: r.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/api/cars/:id', requireAuth, (req, res) => {
  try {
    const { name, type, seats, transmission, price_per_day, image_url, features, available } = req.body;
    const r = db.prepare(
      'UPDATE cars SET name=?,type=?,seats=?,transmission=?,price_per_day=?,image_url=?,features=?,available=? WHERE id=?'
    ).run(name, type, +seats, transmission, +price_per_day, image_url || '', JSON.stringify(features || []), available ? 1 : 0, +req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Car not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/admin/api/cars/:id', requireAuth, (req, res) => {
  try {
    const active = db.prepare("SELECT COUNT(*) as c FROM bookings WHERE car_id=? AND status NOT IN ('Completed','Cancelled')").get(+req.params.id).c;
    if (active > 0) return res.status(400).json({ error: 'Cannot delete car with active bookings' });
    const r = db.prepare('DELETE FROM cars WHERE id=?').run(+req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Car not found' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Upload car image → returns { url }
app.post('/admin/api/cars/upload-image', requireAuth, (req, res) => {
  carImageUpload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ url: '/uploads/cars/' + req.file.filename });
  });
});

app.patch('/admin/api/cars/:id/availability', requireAuth, (req, res) => {
  try {
    db.prepare('UPDATE cars SET available=? WHERE id=?').run(req.body.available ? 1 : 0, +req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// ADMIN DISCOUNTS
// ─────────────────────────────────────────────
app.get('/admin/api/discounts', requireAuth, (req, res) => {
  try { res.json(db.prepare('SELECT * FROM discounts ORDER BY created_at DESC').all()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/admin/api/discounts', requireAuth, (req, res) => {
  try {
    const { code, type, value, valid_from, valid_to, applicable_cars, usage_limit, active } = req.body;
    if (!code || !type || !value) return res.status(400).json({ error: 'Code, type and value required' });
    const r = db.prepare(
      'INSERT INTO discounts (code,type,value,valid_from,valid_to,applicable_cars,usage_limit,active) VALUES (?,?,?,?,?,?,?,?)'
    ).run(code.toUpperCase().trim(), type, +value, valid_from||null, valid_to||null, applicable_cars||'all', +usage_limit||0, active?1:0);
    res.json({ success: true, id: r.lastInsertRowid });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'Code already exists' });
    res.status(500).json({ error: err.message });
  }
});

app.put('/admin/api/discounts/:id', requireAuth, (req, res) => {
  try {
    const { code, type, value, valid_from, valid_to, applicable_cars, usage_limit, active } = req.body;
    db.prepare(
      'UPDATE discounts SET code=?,type=?,value=?,valid_from=?,valid_to=?,applicable_cars=?,usage_limit=?,active=? WHERE id=?'
    ).run(code.toUpperCase().trim(), type, +value, valid_from||null, valid_to||null, applicable_cars||'all', +usage_limit||0, active?1:0, +req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/admin/api/discounts/:id', requireAuth, (req, res) => {
  try { db.prepare('DELETE FROM discounts WHERE id=?').run(+req.params.id); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch('/admin/api/discounts/:id/toggle', requireAuth, (req, res) => {
  try { db.prepare('UPDATE discounts SET active = CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id=?').run(+req.params.id); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// ADMIN SETTINGS
// ─────────────────────────────────────────────
app.get('/admin/api/settings', requireAuth, (req, res) => {
  try {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const s = {}; rows.forEach(r => s[r.key] = r.value);
    res.json(s);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/api/settings', requireAuth, (req, res) => {
  try {
    const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    ['business_name','business_phone','whatsapp_number','website_url','whatsapp_notifications','email','address']
      .filter(k => req.body[k] !== undefined)
      .forEach(k => upsert.run(k, req.body[k]));
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/admin/api/password', requireAuth, (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) return res.status(400).json({ error: 'Both passwords required' });
    if (new_password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const user = db.prepare('SELECT * FROM admin_users WHERE username=?').get(req.session.adminUsername);
    if (!bcrypt.compareSync(current_password, user.password_hash))
      return res.status(401).json({ error: 'Current password is incorrect' });
    db.prepare('UPDATE admin_users SET password_hash=? WHERE username=?')
      .run(bcrypt.hashSync(new_password, 10), req.session.adminUsername);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─────────────────────────────────────────────
// SPA ROUTES
// ─────────────────────────────────────────────
app.get('/admin', (_, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/admin/*', (_, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ─────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────
async function boot() {
  const SQL = await initSqlJs();

  // Load existing DB file or create fresh
  if (fs.existsSync(DB_PATH)) {
    _sqlDb = new SQL.Database(fs.readFileSync(DB_PATH));
    console.log('✅ Loaded existing database');
  } else {
    _sqlDb = new SQL.Database();
    console.log('✅ Created new database');
  }

  initDB();

  app.listen(PORT, () => {
    console.log(`\n🚗 Srivari Travels running!`);
    console.log(`   Customer site → http://localhost:${PORT}`);
    console.log(`   Admin panel   → http://localhost:${PORT}/admin`);
    console.log(`   Login         → admin / admin123\n`);
  });
}

boot().catch(err => { console.error('Startup failed:', err); process.exit(1); });
