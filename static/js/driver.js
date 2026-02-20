const socket = io();
let watchId = null;
const driverId = 'driver_' + Math.floor(Math.random() * 1000); // Simple random ID for demo

// Initialize map centered on Bashtil (approx coords)
const map = L.map('map').setView([30.076, 31.184], 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

const marker = L.marker([30.076, 31.184]).addTo(map);

function startTracking() {
    if (navigator.geolocation) {
        document.getElementById('btn-available').disabled = true;
        document.getElementById('btn-busy').disabled = false;
        document.getElementById('status-display').innerText = 'الحالة: متاح (جاري التتبع)';

        watchId = navigator.geolocation.watchPosition((position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            // Update map
            marker.setLatLng([lat, lng]);
            map.setView([lat, lng], 16);

            // Send to server
            const type = document.getElementById('d-type').value;
            const name = document.getElementById('d-name').value;
            const phone = document.getElementById('d-phone').value;

            socket.emit('driver_location', {
                id: driverId,
                lat: lat,
                lng: lng,
                status: 'available',
                type: type,
                name: name,
                phone: phone
            });

        }, (error) => {
            console.error(error);
            alert('تعذر الحصول على الموقع. يرجى تفعيل الـ GPS.');
        }, {
            enableHighAccuracy: true
        });
    } else {
        alert("المتصفح لا يدعم تحديد الموقع.");
    }
}

function stopTracking() {
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
    document.getElementById('btn-available').disabled = false;
    document.getElementById('btn-busy').disabled = true;
    document.getElementById('status-display').innerText = 'الحالة: مشغول (توقف التتبع)';

    // Notify server (optional implementation)
}

const passengerIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🧍</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

socket.on('new_ride_request', (data) => {
    // data = {passenger_id, lat, lng}
    const container = document.getElementById('requests-container');
    // Requests stored in global object? Or just pass params.
    // Let's use a global map for requests to access data easily.
    window.currentRequests = window.currentRequests || {};
    window.currentRequests[data.passenger_id] = data;

    const div = document.createElement('div');
    div.className = 'request-card';
    div.innerHTML = `
        <h4>طلب جديد</h4>
        <p><strong>الاسم:</strong> ${data.name || 'غير معروف'}</p>
        <p><strong>الهاتف:</strong> ${data.phone || 'غير متوفر'}</p>
        <p><strong>الخدمة:</strong> ${data.service === 'delivery' ? '📦 توصيل طلبات' : '🛺 توصيل ركاب'}</p>
        <p><strong>المركبة المطلوبة:</strong> ${data.vehicle_pref === 'all' ? 'أي مركبة' : data.vehicle_pref}</p>
        <button onclick="acceptRide('${data.passenger_id}')">قبول الطلب</button>
    `;
    container.appendChild(div);

    // Add marker for passenger
    L.marker([data.lat, data.lng], { icon: passengerIcon }).addTo(map).bindPopup(data.name || 'الراكب').openPopup();
});

let currentPassengerId = null;

function acceptRide(passengerId) {
    const data = window.currentRequests[passengerId];
    // ... validation ...
    const name = document.getElementById('d-name').value;
    const phone = document.getElementById('d-phone').value;

    if (!name || !phone) {
        alert("يرجى إدخال اسمك ورقم هاتفك قبل قبول الطلب");
        return;
    }

    currentPassengerId = passengerId;

    // WA Link logic
    let waLink = "#";
    if (data && data.phone) {
        let cleanPhone = data.phone.replace(/\D/g, '');
        if (cleanPhone.startsWith('01')) cleanPhone = '2' + cleanPhone;
        waLink = `https://wa.me/${cleanPhone}`;
    }

    // Update Chat Box title with WA link
    const chatTitle = document.querySelector('#chat-box h4');
    if (chatTitle) {
        chatTitle.innerHTML = `المحادثة مع ${data.name} <a href="${waLink}" target="_blank" class="btn-wa small">📞 واتساب</a>`;
    }

    socket.emit('accept_ride', {
        driver_id: driverId,
        driver_name: name,
        driver_phone: phone,
        passenger_id: passengerId
    });

    alert('تم قبول الطلب! توجه إلى الراكب.');
    // Clear requests (simple MVP)
    document.getElementById('requests-container').innerHTML = '';

    // Show chat
    document.getElementById('chat-box').style.display = 'block';
}

// Chat Logic
function sendMessage() {
    const input = document.getElementById('chat-input');
    const msg = input.value;
    if (msg && currentPassengerId) {
        socket.emit('chat_message', {
            sender_id: driverId,
            receiver_id: currentPassengerId,
            message: msg
        });
        addMessage(msg, 'me');
        input.value = '';
    } else {
        if (!currentPassengerId) alert("لا يوجد راكب حالياً للمحادثة");
    }
}

// Ensure this listener is active
socket.on('chat_message_received', (data) => {
    // Check if the message is meant for this driver
    // Note: In MVP broadcast, everyone gets it, so we filter by ID
    if (data.receiver_id === driverId) {
        addMessage(data.message, 'other');
        document.getElementById('chat-box').style.display = 'block';
    }
});

function addMessage(msg, type) {
    const div = document.createElement('div');
    div.className = `msg ${type}`;
    div.innerText = msg;
    document.getElementById('chat-messages').appendChild(div);
}

function sendSOS() {
    if (confirm("هل أنت واثق من إرسال نداء استغاثة؟")) {
        socket.emit('sos_signal', {
            type: 'driver',
            id: driverId,
            lat: 0,
            lng: 0
        });
        alert("تم إرسال نداء الاستغاثة!");
    }
}
