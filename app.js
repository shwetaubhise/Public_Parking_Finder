/* ============================================================
   ParkEase – app.js  (Complete Working Version)
   ============================================================ */
'use strict';

// ====================== STATE ======================
const State = {
  currentUser: null, currentOwner: null,
  users: [], owners: [], bookings: [], parkingAreas: [],
  selectedParking: null, selectedSlot: null, selectedPayment: null,
  bookingDuration: 1, prevPage: null,
  userLocation: { lat: 12.9716, lng: 77.5946, name: 'Bengaluru' },
  userMap: null, parkingMarkers: [], userMarker: null,
  ownerMap: null, ownerMarker: null, ownerAutocomplete: null, ownerGeocoder: null,
};

const SEED_PARKINGS = [
  { id:'p1', name:'Forum Mall Parking', address:'Koramangala, Bengaluru', lat:12.9356, lng:77.6101, total:80, price:40, type:'Multi-Level', open:'06:00', close:'23:00', ownerId:'demo' },
  { id:'p2', name:'MG Road Metro Parking', address:'MG Road, Bengaluru', lat:12.9752, lng:77.6099, total:60, price:30, type:'Open', open:'05:00', close:'24:00', ownerId:'demo' },
  { id:'p3', name:'Indiranagar Hub', address:'Indiranagar, Bengaluru', lat:12.9784, lng:77.6408, total:45, price:35, type:'Covered', open:'07:00', close:'22:00', ownerId:'demo' },
  { id:'p4', name:'UB City Parking', address:'Vittal Mallya Rd, Bengaluru', lat:12.9726, lng:77.5950, total:120, price:60, type:'Multi-Level', open:'00:00', close:'24:00', ownerId:'demo' },
  { id:'p5', name:'Whitefield IT Park', address:'Whitefield, Bengaluru', lat:12.9698, lng:77.7499, total:200, price:25, type:'Open', open:'06:00', close:'23:00', ownerId:'demo' },
];

// ====================== SLOTS ======================
function getAreaWithSlots(area) {
  if (!area._slots) {
    const slots = [];
    const rows = ['A','B','C'];
    const perRow = Math.ceil(area.total / rows.length);
    let idx = 0;
    const occupiedSet = new Set();
    const occupiedCount = Math.floor(area.total * (0.3 + Math.random() * 0.4));
    while (occupiedSet.size < occupiedCount) occupiedSet.add(Math.floor(Math.random() * area.total));
    rows.forEach(r => {
      for (let i = 1; i <= perRow && idx < area.total; i++, idx++) {
        slots.push({ id: `${r}${i}`, row: r, num: i, status: occupiedSet.has(idx) ? 'occupied' : 'available' });
      }
    });
    area._slots = slots;
  }
  return area;
}

function getAvailable(area) {
  return getAreaWithSlots(area)._slots.filter(s => s.status === 'available').length;
}

// ====================== SAVE/LOAD ======================
function saveState() {
  try {
    localStorage.setItem('pe_users', JSON.stringify(State.users));
    localStorage.setItem('pe_owners', JSON.stringify(State.owners));
    localStorage.setItem('pe_bookings', JSON.stringify(State.bookings));
    localStorage.setItem('pe_parkings', JSON.stringify(State.parkingAreas.filter(p => p.ownerId !== 'demo')));
    if (State.currentUser) localStorage.setItem('pe_curUser', JSON.stringify(State.currentUser));
    if (State.currentOwner) localStorage.setItem('pe_curOwner', JSON.stringify(State.currentOwner));
  } catch(e) { /* localStorage full */ }
}

function loadState() {
  try {
    State.users = JSON.parse(localStorage.getItem('pe_users') || '[]');
    State.owners = JSON.parse(localStorage.getItem('pe_owners') || '[]');
    State.bookings = JSON.parse(localStorage.getItem('pe_bookings') || '[]');
    const custom = JSON.parse(localStorage.getItem('pe_parkings') || '[]');
    State.parkingAreas = [...SEED_PARKINGS, ...custom];
    const cu = localStorage.getItem('pe_curUser');
    const co = localStorage.getItem('pe_curOwner');
    if (cu) State.currentUser = JSON.parse(cu);
    if (co) State.currentOwner = JSON.parse(co);
  } catch(e) {
    State.parkingAreas = [...SEED_PARKINGS];
  }
}

// ====================== NAVIGATION ======================
function showPage(pageId, savePrev = true) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const tgt = document.getElementById('page-' + pageId);
  if (tgt) { tgt.classList.add('active'); window.scrollTo(0, 0); }
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const navMap = { home:'navHome', userLogin:'navUser', ownerLogin:'navOwner', contact:'navContact', userDashboard:'navUser', ownerDashboard:'navOwner' };
  if (navMap[pageId]) { const el = document.getElementById(navMap[pageId]); if (el) el.classList.add('active'); }
  if (savePrev) State.prevPage = pageId;
  if (pageId === 'ownerDashboard') renderOwnerDashboard();
  if (pageId === 'bookingHistory') renderBookingHistory();
  if (pageId === 'addParking') setTimeout(initOwnerMap, 100);
}

function goBack() { showPage(State.prevPage || 'userDashboard'); }
function toggleMenu() { document.getElementById('navLinks').classList.toggle('open'); }

// ====================== TOAST ======================
let _toastTimer;
function showToast(msg, type = 'info', dur = 3500) {
  const t = document.getElementById('toast');
  const iconMap = { success:'fa-circle-check', error:'fa-circle-xmark', info:'fa-circle-info' };
  t.innerHTML = `<i class="fa-solid ${iconMap[type] || iconMap.info}"></i> ${msg}`;
  t.className = `toast ${type}`;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.add('hidden'), dur);
}

// ====================== AUTH – USER ======================
function switchAuthTab(tab, role) {
  const p = role === 'user' ? 'user' : 'owner';
  const lf = document.getElementById(p + 'LoginForm');
  const rf = document.getElementById(p + 'RegisterForm');
  const tabs = document.querySelectorAll('#page-' + p + 'Login .auth-tab');
  tabs.forEach(t => t.classList.remove('active'));
  if (tab === 'login') { lf.classList.remove('hidden'); rf.classList.add('hidden'); tabs[0].classList.add('active'); }
  else { lf.classList.add('hidden'); rf.classList.remove('hidden'); tabs[1].classList.add('active'); }
}

function userLogin(e) {
  e.preventDefault();
  const email = document.getElementById('ulEmail').value.trim();
  const pw = document.getElementById('ulPassword').value;
  const err = document.getElementById('userLoginError');
  err.textContent = '';
  if (email === 'demo@parkease.in' && pw === 'demo123') {
    State.currentUser = { name:'Demo User', email, phone:'9876543210' }; saveState(); onUserLoggedIn(); return;
  }
  const u = State.users.find(u => u.email === email && u.password === pw);
  if (!u) { err.textContent = 'Invalid email or password.'; return; }
  State.currentUser = { name: u.name, email: u.email, phone: u.phone }; saveState(); onUserLoggedIn();
}

function userRegister(e) {
  e.preventDefault();
  const name = document.getElementById('urName').value.trim();
  const email = document.getElementById('urEmail').value.trim();
  const phone = document.getElementById('urPhone').value.trim();
  const pw = document.getElementById('urPassword').value;
  const err = document.getElementById('userRegisterError');
  err.textContent = '';
  if (State.users.find(u => u.email === email)) { err.textContent = 'Email already registered.'; return; }
  State.users.push({ name, email, phone, password: pw });
  State.currentUser = { name, email, phone }; saveState();
  showToast('Account created! Welcome to ParkEase 🎉', 'success'); onUserLoggedIn();
}

function onUserLoggedIn() {
  document.getElementById('dashUserName').textContent = State.currentUser.name.split(' ')[0];
  showPage('userDashboard');
  showToast('Welcome, ' + State.currentUser.name.split(' ')[0] + '!', 'success');
}

function userLogout() {
  State.currentUser = null; localStorage.removeItem('pe_curUser');
  showPage('userLogin'); showToast('Logged out successfully.', 'info');
}

// ====================== AUTH – OWNER ======================
function ownerLogin(e) {
  e.preventDefault();
  const email = document.getElementById('olEmail').value.trim();
  const pw = document.getElementById('olPassword').value;
  const err = document.getElementById('ownerLoginError');
  err.textContent = '';
  if (email === 'owner@parkease.in' && pw === 'owner123') {
    State.currentOwner = { name:'Demo Owner', email, phone:'9876500000' }; saveState(); onOwnerLoggedIn(); return;
  }
  const o = State.owners.find(o => o.email === email && o.password === pw);
  if (!o) { err.textContent = 'Invalid email or password.'; return; }
  State.currentOwner = { name: o.name, email: o.email, phone: o.phone }; saveState(); onOwnerLoggedIn();
}

function ownerRegister(e) {
  e.preventDefault();
  const name = document.getElementById('orName').value.trim();
  const email = document.getElementById('orEmail').value.trim();
  const phone = document.getElementById('orPhone').value.trim();
  const pw = document.getElementById('orPassword').value;
  const err = document.getElementById('ownerRegisterError');
  err.textContent = '';
  if (State.owners.find(o => o.email === email)) { err.textContent = 'Email already registered.'; return; }
  State.owners.push({ name, email, phone, password: pw });
  State.currentOwner = { name, email, phone }; saveState();
  showToast('Owner account created!', 'success'); onOwnerLoggedIn();
}

function onOwnerLoggedIn() {
  showPage('ownerDashboard');
  showToast('Welcome to Owner Portal, ' + State.currentOwner.name.split(' ')[0] + '!', 'success');
}

function ownerLogout() {
  State.currentOwner = null; localStorage.removeItem('pe_curOwner');
  showPage('ownerLogin'); showToast('Logged out.', 'info');
}

// ====================== LOCATION / MAP ======================
window.mapsReady = false;
window.pendingMapInit = null;

const CITY_SUGGESTIONS = [
  'Koramangala, Bengaluru','MG Road, Bengaluru','Indiranagar, Bengaluru',
  'Whitefield, Bengaluru','HSR Layout, Bengaluru','Jayanagar, Bengaluru',
  'Electronic City, Bengaluru','Hebbal, Bengaluru','Marathahalli, Bengaluru',
  'JP Nagar, Bengaluru','Malleshwaram, Bengaluru','Rajajinagar, Bengaluru',
  'Mumbai Central, Mumbai','Andheri, Mumbai','Bandra, Mumbai',
  'Connaught Place, Delhi','Dwarka, Delhi','Lajpat Nagar, Delhi',
  'T Nagar, Chennai','Anna Nagar, Chennai','Velachery, Chennai',
  'Banjara Hills, Hyderabad','Gachibowli, Hyderabad','Hitech City, Hyderabad',
];

// lat/lng lookup for demo cities
const CITY_LATLNG = {
  'Koramangala':      [12.9352, 77.6245],
  'MG Road':         [12.9752, 77.6099],
  'Indiranagar':     [12.9784, 77.6408],
  'Whitefield':      [12.9698, 77.7499],
  'HSR Layout':      [12.9116, 77.6389],
  'Jayanagar':       [12.9299, 77.5833],
  'Electronic City': [12.8399, 77.6770],
  'Bengaluru':       [12.9716, 77.5946],
  'Mumbai':          [19.0760, 72.8777],
  'Delhi':           [28.6139, 77.2090],
  'Chennai':         [13.0827, 80.2707],
  'Hyderabad':       [17.3850, 78.4867],
};

function getCityLatLng(input) {
  for (const [key, val] of Object.entries(CITY_LATLNG)) {
    if (input.toLowerCase().includes(key.toLowerCase())) return val;
  }
  return [12.9716, 77.5946]; // default Bengaluru
}

let _acService = null;

function searchPlacesAutocomplete(val) {
  const dd = document.getElementById('autocompleteDropdown');
  if (!val || val.length < 2) { dd.classList.add('hidden'); return; }
  if (window.mapsReady && !_acService) {
    try { _acService = new google.maps.places.AutocompleteService(); } catch(e) {}
  }
  if (_acService) {
    _acService.getPlacePredictions({ input: val, componentRestrictions: { country:'in' } }, (preds, st) => {
      if (st !== google.maps.places.PlacesServiceStatus.OK || !preds) { showFallbackSugg(val, dd); return; }
      fillDropdown(preds.map(p => p.description), dd, 'searchLocation');
    });
  } else { showFallbackSugg(val, dd); }
}

function showFallbackSugg(val, dd) {
  const matches = CITY_SUGGESTIONS.filter(s => s.toLowerCase().includes(val.toLowerCase())).slice(0, 7);
  fillDropdown(matches.length ? matches : [val + ' (continue searching)'], dd, 'searchLocation');
}

function fillDropdown(items, dd, inputId) {
  dd.innerHTML = '';
  items.forEach(item => {
    const div = document.createElement('div');
    div.className = 'autocomplete-item';
    div.innerHTML = '<i class="fa-solid fa-location-dot" style="color:var(--danger)"></i> ' + item;
    div.onclick = () => {
      document.getElementById(inputId).value = item;
      dd.classList.add('hidden');
      State.userLocation.name = item;
      const ll = getCityLatLng(item);
      State.userLocation.lat = ll[0];
      State.userLocation.lng = ll[1];
    };
    dd.appendChild(div);
  });
  dd.classList.remove('hidden');
}

function useMyLocation() {
  showToast('Getting your location...', 'info');
  if (!navigator.geolocation) { showToast('Geolocation not supported', 'error'); return; }
  navigator.geolocation.getCurrentPosition(
    pos => {
      State.userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude, name: 'My Location' };
      document.getElementById('searchLocation').value = 'My Current Location';
      showToast('Location found!', 'success');
    },
    () => {
      showToast('Using Bengaluru center as default.', 'info');
      document.getElementById('searchLocation').value = 'Bengaluru, Karnataka';
      State.userLocation.name = 'Bengaluru, Karnataka';
    }
  );
}

function searchParking() {
  const locInput = document.getElementById('searchLocation').value.trim();
  if (!locInput) { showToast('Please enter a location first', 'error'); return; }
  State.userLocation.name = locInput;
  // Set lat/lng from known cities
  const ll = getCityLatLng(locInput);
  State.userLocation.lat = ll[0];
  State.userLocation.lng = ll[1];
  document.getElementById('mapSection').style.display = 'block';
  document.getElementById('mapLocationLabel').textContent = locInput;
  document.getElementById('autocompleteDropdown').classList.add('hidden');
  renderMapAndResults();
}

function renderMapAndResults() {
  const container = document.getElementById('googleMap');
  const { lat, lng } = State.userLocation;

  if (window.mapsReady) {
    try {
      if (!State.userMap) {
        State.userMap = new google.maps.Map(container, {
          center: { lat, lng }, zoom: 14, styles: darkMapStyle(),
        });
      } else {
        State.userMap.setCenter({ lat, lng });
      }
      State.parkingMarkers.forEach(m => m.setMap(null));
      State.parkingMarkers = [];
      if (State.userMarker) State.userMarker.setMap(null);
      State.userMarker = new google.maps.Marker({
        position: { lat, lng }, map: State.userMap, title: 'You',
        icon: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png'
      });
      State.parkingAreas.forEach(p => {
        const m = new google.maps.Marker({ position: { lat: p.lat, lng: p.lng }, map: State.userMap, title: p.name });
        m.addListener('click', () => openParkingDetail(p));
        State.parkingMarkers.push(m);
      });
    } catch(e) {
      renderFallbackMap(container, lat, lng);
    }
  } else {
    renderFallbackMap(container, lat, lng);
  }

  renderParkingBoxes();
  showToast('Found ' + State.parkingAreas.length + ' parking areas near you!', 'success');
}

function renderFallbackMap(container, lat, lng) {
  container.innerHTML = `
    <div style="width:100%;height:100%;background:linear-gradient(135deg,#0f1b2d,#1a2d3d);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;position:relative;overflow:hidden;border-radius:var(--radius);">
      <div style="position:absolute;width:100%;height:8px;background:#2a3a4a;top:50%;transform:translateY(-50%);"></div>
      <div style="position:absolute;width:8px;height:100%;background:#2a3a4a;left:50%;transform:translateX(-50%);"></div>
      ${State.parkingAreas.map((p,i) => `
        <div style="position:absolute;background:#6c63ff;color:#fff;padding:4px 8px;border-radius:20px;font-size:11px;font-weight:700;cursor:pointer;
          top:${20+i*14}%;left:${15+i*15}%;white-space:nowrap;box-shadow:0 2px 8px rgba(108,99,255,0.5);z-index:2;"
          onclick="openParkingDetail(State.parkingAreas[${i}])">
          P ${p.name.split(' ')[0]}
        </div>`).join('')}
      <div style="position:relative;z-index:3;text-align:center;">
        <i class="fa-solid fa-location-dot" style="font-size:2.5rem;color:#6c63ff;display:block;margin-bottom:8px;"></i>
        <span style="color:#43c6ac;font-size:.85rem;font-weight:600;">${State.userLocation.name} (${lat.toFixed(3)}, ${lng.toFixed(3)})</span>
      </div>
    </div>`;
}

function renderParkingBoxes() {
  const container = document.getElementById('parkingResults');
  container.innerHTML = '';
  State.parkingAreas.forEach((area, idx) => {
    const avail = getAvailable(area);
    const pct = Math.round((avail / area.total) * 100);
    const dist = (0.3 + (idx * 0.7 + Math.random() * 0.5)).toFixed(1);
    const card = document.createElement('div');
    card.className = 'parking-box';
    card.onclick = () => openParkingDetail(area);
    card.innerHTML = `
      <div class="parking-box-header">
        <div class="parking-name">${area.name}</div>
        <div class="parking-type-badge">${area.type}</div>
      </div>
      <div class="parking-address"><i class="fa-solid fa-location-dot" style="color:var(--danger)"></i> ${area.address}</div>
      <div class="parking-stats">
        <div class="pstat"><div class="pstat-val total">${area.total}</div><div class="pstat-label">Total</div></div>
        <div class="pstat"><div class="pstat-val avail">${avail}</div><div class="pstat-label">Available</div></div>
        <div class="pstat"><div class="pstat-val price">₹${area.price}</div><div class="pstat-label">Per Hour</div></div>
      </div>
      <div class="avail-bar"><div class="avail-fill" style="width:${pct}%"></div></div>
      <div class="distance-badge"><i class="fa-solid fa-route"></i> ${dist} km away &nbsp;·&nbsp; Open ${area.open} – ${area.close}</div>`;
    container.appendChild(card);
  });
}

// ====================== PARKING DETAIL ======================
function openParkingDetail(area) {
  State.selectedParking = getAreaWithSlots(area);
  State.selectedSlot = null;
  State.bookingDuration = 1;
  document.getElementById('detailName').textContent = area.name;
  document.getElementById('detailAddress').textContent = area.address;
  document.getElementById('detailTotal').textContent = area.total;
  document.getElementById('detailAvail').textContent = getAvailable(area);
  document.getElementById('detailPrice').textContent = area.price;
  renderSlotsGrid();
  document.getElementById('bookingSummary').style.display = 'none';
  State.prevPage = 'parkingDetail';
  showPage('parkingDetail', false);
}

function renderSlotsGrid() {
  const grid = document.getElementById('slotsGrid');
  grid.innerHTML = '';
  State.selectedParking._slots.forEach(slot => {
    const el = document.createElement('div');
    el.className = 'slot-item ' + slot.status;
    el.id = 'slot-' + slot.id;
    el.innerHTML = '<i class="fa-solid fa-car"></i><span>' + slot.id + '</span>';
    if (slot.status === 'available') el.onclick = () => selectSlot(slot);
    grid.appendChild(el);
  });
}

function selectSlot(slot) {
  if (State.selectedSlot) {
    const old = document.getElementById('slot-' + State.selectedSlot.id);
    if (old) old.className = 'slot-item available';
  }
  State.selectedSlot = slot;
  const el = document.getElementById('slot-' + slot.id);
  if (el) el.className = 'slot-item selected';
  const summary = document.getElementById('bookingSummary');
  summary.style.display = 'flex';
  summary.style.flexDirection = 'column';
  updateBookingSummary();
  document.getElementById('proceedBtn').disabled = false;
}

function updateBookingSummary() {
  const area = State.selectedParking;
  const total = area.price * State.bookingDuration;
  document.getElementById('selectedSlotName').textContent = State.selectedSlot ? 'Slot ' + State.selectedSlot.id : '-';
  document.getElementById('durationHours').textContent = State.bookingDuration;
  document.getElementById('summaryRate').textContent = '₹' + area.price + '/hr';
  document.getElementById('summaryTotal').textContent = '₹' + total;
}

function changeDuration(delta) {
  State.bookingDuration = Math.max(1, Math.min(12, State.bookingDuration + delta));
  updateBookingSummary();
}

function proceedToPayment() {
  if (!State.currentUser) { showPage('userLogin'); return; }
  if (!State.selectedSlot) { showToast('Please select a slot first', 'error'); return; }
  const area = State.selectedParking;
  const total = area.price * State.bookingDuration;
  document.getElementById('payParkingName').textContent = area.name;
  document.getElementById('paySlot').textContent = 'Slot ' + State.selectedSlot.id;
  document.getElementById('payDuration').textContent = State.bookingDuration + ' hour' + (State.bookingDuration > 1 ? 's' : '');
  document.getElementById('payTotal').textContent = '₹' + total;
  document.querySelectorAll('.upi-btn').forEach(b => b.classList.remove('selected'));
  State.selectedPayment = null;
  document.getElementById('payNowBtn').disabled = true;
  document.getElementById('upiIdInput').classList.add('hidden');
  showPage('payment', false);
}

// ====================== PAYMENT ======================
function selectPayment(btn, method) {
  document.querySelectorAll('.upi-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  State.selectedPayment = method;
  document.getElementById('payNowBtn').disabled = false;
  document.getElementById('upiIdInput').classList[method === 'upi' ? 'remove' : 'add']('hidden');
}

function demoPayment() {
  if (!State.selectedPayment) { showToast('Select a payment method', 'error'); return; }
  const area = State.selectedParking;
  const total = area.price * State.bookingDuration;
  const names = { gpay:'Google Pay', phonepe:'PhonePe', bhim:'BHIM UPI', upi:'UPI ID' };
  document.getElementById('modalPayMsg').textContent = '₹' + total + ' paid via ' + names[State.selectedPayment];
  document.getElementById('paymentModal').classList.remove('hidden');
}

function closePaymentModal() {
  document.getElementById('paymentModal').classList.add('hidden');
  confirmBooking();
}

function confirmBooking() {
  const area = State.selectedParking;
  const total = area.price * State.bookingDuration;
  const bookingId = 'BK' + Date.now();
  const now = new Date();
  const slot = area._slots.find(s => s.id === State.selectedSlot.id);
  if (slot) slot.status = 'occupied';
  const booking = {
    id: bookingId, parkingId: area.id, parkingName: area.name, address: area.address,
    slot: State.selectedSlot.id, duration: State.bookingDuration, amount: total,
    payment: State.selectedPayment, user: State.currentUser,
    time: now.toISOString(), status: 'Confirmed'
  };
  State.bookings.unshift(booking);
  saveState();
  document.getElementById('confParkingName').textContent = area.name;
  document.getElementById('confSlot').textContent = 'Slot ' + State.selectedSlot.id;
  document.getElementById('confDuration').textContent = State.bookingDuration + ' hr' + (State.bookingDuration > 1 ? 's' : '');
  document.getElementById('confTotal').textContent = '₹' + total;
  document.getElementById('confTime').textContent = now.toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short' });
  generateQR(bookingId, area.name, State.selectedSlot.id);
  document.getElementById('extraCharges').textContent = '₹0';
  document.getElementById('overstayMins').textContent = '0';
  _overstayCount = 0;
  showPage('confirmed', false);
}

// ====================== QR CODE ======================
function generateQR(bookingId, parking, slot) {
  const el = document.getElementById('qrCanvas');
  const data = 'PARKEASE|' + bookingId + '|' + parking + '|' + slot + '|ENTRY-EXIT';
  el.innerHTML = '';
  try {
    new QRCode(el, {
      text: data, width: 180, height: 180,
      colorDark: '#000000', colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  } catch(e) {
    el.innerHTML = '<div style="background:#fff;padding:1rem;border-radius:8px;color:#111;font-size:.7rem;word-break:break-all;max-width:180px;text-align:center;">' + data + '</div>';
  }
}

// ====================== OVERSTAY ======================
let _overstayCount = 0;
function simulateOverstay() {
  _overstayCount += 30;
  const rate = State.selectedParking ? State.selectedParking.price : 30;
  const extra = Math.floor((_overstayCount / 60) * rate * 1.5);
  document.getElementById('overstayMins').textContent = _overstayCount;
  document.getElementById('extraCharges').textContent = '₹' + extra;
  showToast('⚠️ Overstay ' + _overstayCount + ' min! Extra: ₹' + extra, 'error', 4000);
}

// ====================== BOOKING HISTORY ======================
function showBookingHistory() { showPage('bookingHistory', false); }

function renderBookingHistory() {
  const list = document.getElementById('historyList');
  list.innerHTML = '';
  const ub = State.currentUser
    ? State.bookings.filter(b => b.user && b.user.email === State.currentUser.email)
    : [];
  if (!ub.length) {
    list.innerHTML = '<div class="empty-history"><i class="fa-solid fa-clock-rotate-left"></i><p>No bookings yet.<br/>Find a spot and book your first slot!</p></div>';
    return;
  }
  ub.forEach(b => {
    const d = new Date(b.time);
    const el = document.createElement('div');
    el.className = 'history-item';
    el.innerHTML = `
      <div class="history-left">
        <div class="history-parking">${b.parkingName}</div>
        <div class="history-slot"><i class="fa-solid fa-car"></i> Slot ${b.slot} &nbsp;·&nbsp; ${b.duration} hr${b.duration>1?'s':''}</div>
        <div class="history-date"><i class="fa-solid fa-calendar"></i> ${d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</div>
      </div>
      <div class="history-right">
        <div class="history-amount">₹${b.amount}</div>
        <span class="history-badge badge-done"><i class="fa-solid fa-check"></i> ${b.status}</span>
      </div>`;
    list.appendChild(el);
  });
}

// ====================== OWNER DASHBOARD ======================
function renderOwnerDashboard() {
  const myAreas = State.parkingAreas.filter(p =>
    State.currentOwner && (p.ownerId === State.currentOwner.email || p.ownerId === 'demo')
  );
  const ts = myAreas.reduce((a,p) => a + p.total, 0);
  const avs = myAreas.reduce((a,p) => a + getAvailable(p), 0);
  const rev = State.bookings.filter(b => myAreas.find(p => p.id === b.parkingId)).reduce((a,b) => a + b.amount, 0);
  document.getElementById('oTotalAreas').textContent = myAreas.length;
  document.getElementById('oTotalSlots').textContent = ts;
  document.getElementById('oAvailSlots').textContent = avs;
  document.getElementById('oRevenue').textContent = rev;
  const container = document.getElementById('ownerAreasList');
  if (!myAreas.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-square-parking"></i><p>No areas listed yet.</p></div>'; return;
  }
  container.innerHTML = myAreas.map(p => {
    const avail = getAvailable(p);
    return `<div class="owner-area-card">
      <div class="oac-header"><div class="oac-name">${p.name}</div><div class="parking-type-badge">${p.type}</div></div>
      <div class="parking-address"><i class="fa-solid fa-location-dot" style="color:var(--danger)"></i> ${p.address}</div>
      <div class="oac-stats">
        <div class="oac-stat">Total: <span>${p.total}</span></div>
        <div class="oac-stat">Available: <span style="color:var(--accent)">${avail}</span></div>
        <div class="oac-stat">Rate: <span>₹${p.price}/hr</span></div>
        <div class="oac-stat">Hours: <span>${p.open}–${p.close}</span></div>
      </div></div>`;
  }).join('');
}

// ====================== ADD PARKING ======================
function initOwnerMap() {
  const container = document.getElementById('ownerMapContainer');
  if (!container) return;
  if (window.mapsReady) {
    try {
      if (!State.ownerMap) {
        State.ownerMap = new google.maps.Map(container, { center: { lat:12.9716, lng:77.5946 }, zoom:12, styles: darkMapStyle() });
        State.ownerMap.addListener('click', e => placeOwnerMarker(e.latLng.lat(), e.latLng.lng()));
      }
      State.ownerGeocoder = State.ownerGeocoder || new google.maps.Geocoder();
      State.ownerAutocomplete = State.ownerAutocomplete || new google.maps.places.AutocompleteService();
    } catch(e) { renderOwnerFallbackMap(container); }
  } else {
    renderOwnerFallbackMap(container);
  }
}

function renderOwnerFallbackMap(container) {
  container.innerHTML = `
    <div style="width:100%;height:100%;background:linear-gradient(135deg,#0f1b2d,#1a2d3d);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;border-radius:var(--radius);">
      <i class="fa-solid fa-map-pin" style="font-size:2rem;color:var(--primary);"></i>
      <span style="color:var(--text-muted);font-size:.85rem;">Enter address above to set location</span>
    </div>`;
}

function ownerSearchPlaces(val) {
  const dd = document.getElementById('ownerAutocomplete');
  if (!val || val.length < 2) { dd.classList.add('hidden'); return; }
  if (State.ownerAutocomplete) {
    State.ownerAutocomplete.getPlacePredictions({ input: val, componentRestrictions: { country:'in' } }, (preds, st) => {
      if (st !== google.maps.places.PlacesServiceStatus.OK || !preds) { ownerFallbackSugg(val, dd); return; }
      fillOwnerDropdown(preds.map(p => p.description), dd);
    });
  } else { ownerFallbackSugg(val, dd); }
}

function ownerFallbackSugg(val, dd) {
  const m = CITY_SUGGESTIONS.filter(s => s.toLowerCase().includes(val.toLowerCase())).slice(0, 6);
  fillOwnerDropdown(m.length ? m : [val + ' (typed)'], dd);
}

function fillOwnerDropdown(items, dd) {
  dd.innerHTML = items.map(item =>
    `<div class="autocomplete-item" onclick="selectOwnerPlace('${item.replace(/'/g,"\\'")}')">
      <i class="fa-solid fa-location-dot" style="color:var(--danger)"></i> ${item}</div>`
  ).join('');
  dd.classList.remove('hidden');
}

function selectOwnerPlace(addr) {
  document.getElementById('apAddress').value = addr;
  document.getElementById('ownerAutocomplete').classList.add('hidden');
  if (State.ownerGeocoder) {
    State.ownerGeocoder.geocode({ address: addr + ', India' }, (res, st) => {
      if (st === 'OK' && res.length) {
        const loc = res[0].geometry.location;
        placeOwnerMarker(loc.lat(), loc.lng());
        if (State.ownerMap) State.ownerMap.setCenter({ lat: loc.lat(), lng: loc.lng() });
      }
    });
  }
}

function ownerUseLocation() {
  if (!navigator.geolocation) { showToast('Geolocation not supported', 'error'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lng } = pos.coords;
    placeOwnerMarker(lat, lng);
    document.getElementById('apAddress').value = lat.toFixed(5) + ', ' + lng.toFixed(5);
    if (State.ownerMap) State.ownerMap.setCenter({ lat, lng });
  }, () => showToast('Could not get location', 'error'));
}

function placeOwnerMarker(lat, lng) {
  if (!State.ownerMap) return;
  if (State.ownerMarker) State.ownerMarker.setMap(null);
  State.ownerMarker = new google.maps.Marker({ position: { lat, lng }, map: State.ownerMap });
  if (State.ownerGeocoder) {
    State.ownerGeocoder.geocode({ location: { lat, lng } }, (res, st) => {
      if (st === 'OK' && res.length) document.getElementById('apAddress').value = res[0].formatted_address;
    });
  }
}

function addParkingArea(e) {
  e.preventDefault();
  if (!State.currentOwner) { showToast('Please login as owner first', 'error'); return; }
  const name = document.getElementById('apName').value.trim();
  const address = document.getElementById('apAddress').value.trim();
  const slots = parseInt(document.getElementById('apSlots').value);
  const price = parseInt(document.getElementById('apPrice').value);
  const open = document.getElementById('apOpen').value;
  const close = document.getElementById('apClose').value;
  const type = document.getElementById('apType').value;
  let lat = 12.9716 + (Math.random() - 0.5) * 0.1;
  let lng = 77.5946 + (Math.random() - 0.5) * 0.1;
  if (State.ownerMarker) { lat = State.ownerMarker.getPosition().lat(); lng = State.ownerMarker.getPosition().lng(); }
  const newArea = { id:'p'+Date.now(), name, address, lat, lng, total:slots, price, open, close, type, ownerId: State.currentOwner.email };
  State.parkingAreas.push(newArea);
  saveState();
  showToast('"' + name + '" registered successfully!', 'success');
  document.getElementById('addParkingForm').reset();
  showPage('ownerDashboard');
}

// ====================== CONTACT ======================
function submitContact(e) {
  e.preventDefault();
  showToast("Message sent! We'll get back to you soon.", 'success');
  e.target.reset();
}

// ====================== DARK MAP STYLE ======================
function darkMapStyle() {
  return [
    { elementType:'geometry', stylers:[{ color:'#1d2c4d' }] },
    { elementType:'labels.text.fill', stylers:[{ color:'#8ec3b9' }] },
    { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#023e58' }] },
    { featureType:'road', elementType:'geometry', stylers:[{ color:'#304a7d' }] },
    { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#2c6675' }] },
    { featureType:'water', elementType:'geometry', stylers:[{ color:'#0e1626' }] },
    { featureType:'poi', elementType:'geometry', stylers:[{ color:'#283d6a' }] },
  ];
}

// ====================== INIT ======================
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  showPage('home');
  if (State.currentUser) document.getElementById('dashUserName').textContent = State.currentUser.name.split(' ')[0];
  document.addEventListener('click', e => {
    if (!e.target.closest('.location-inputs')) document.getElementById('autocompleteDropdown').classList.add('hidden');
    if (!e.target.closest('.addr-input-wrap') && !e.target.closest('#ownerAutocomplete')) {
      const dd = document.getElementById('ownerAutocomplete');
      if (dd) dd.classList.add('hidden');
    }
    if (!e.target.closest('.navbar')) document.getElementById('navLinks').classList.remove('open');
  });
});

// Google Maps callback
function initMap() {
  window.mapsReady = true;
  if (window.pendingMapInit) window.pendingMapInit();
}
