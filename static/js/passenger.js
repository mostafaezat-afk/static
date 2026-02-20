const socket = io();

// Initialize map centered on Bashtil
const map = L.map('map').setView([30.076, 31.184], 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

const markers = {};

// Custom Icons
const tuktukIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🛺</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

const motoIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🏍️</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

const tricycleIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🚛</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

const deliveryIcon = L.divIcon({
    html: '<div style="font-size: 24px;">📦</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

// Old update code removed. Logic handled in filterMap() and new listener.

const passengerId = 'passenger_' + Math.floor(Math.random() * 1000);
let currentDriverId = null;

function requestRide() {
    const name = document.getElementById('p-name').value;
    const phone = document.getElementById('p-phone').value;

    if (!name || !phone) {
        alert("يرجى إدخال الاسم ورقم الهاتف");
        return;
    }

    if (navigator.geolocation) {
        document.getElementById('request-status').innerText = 'جاري البحث عن سائق...';
        document.getElementById('btn-request').disabled = true;

        navigator.geolocation.getCurrentPosition((position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            // Center map
            map.setView([lat, lng], 16);
            L.marker([lat, lng]).addTo(map).bindPopup("أنا هنا").openPopup();

            socket.emit('request_ride', {
                passenger_id: passengerId,
                name: name,
                phone: phone,
                vehicle_pref: document.getElementById('p-vehicle').value,
                lat: lat,
                lng: lng
            });

        }, (error) => {
            alert("يرجى تفعيل الموقع (GPS) والسماح بالوصول للموقع.");
            document.getElementById('btn-request').disabled = false;
        });
    } else {
        alert("المتصفح لا يدعم تحديد الموقع");
    }
}

function updateServiceUI() {
    const service = document.getElementById('p-service').value;
    const btn = document.getElementById('btn-request');
    if (service === 'delivery') {
        btn.innerText = 'طلب مندوب توصيل 📦';
        btn.style.backgroundColor = '#2EC4B6'; // Teal
    } else {
        btn.innerText = 'طلب توصيلة 🛺';
        btn.style.backgroundColor = '#FF9F1C'; // Orange
    }
}

// Map key for filtering
let allDrivers = {};

socket.on('update_map', (drivers) => {
    allDrivers = drivers;
    filterMap();
});

function filterMap() {
    const pref = document.getElementById('p-vehicle').value;

    // Clear current markers (conceptually, Leaflet re-add is fine but let's be cleaner if possible)
    // For MVP we just update existing or add new. Hiding is trickier without a layer group.

    // Simple approach: Iterate all known drivers, if match pref -> show, else -> remove from map/hide

    // Optimization: Use a LayerGroup in production.
    // MVP:
    for (const [id, data] of Object.entries(allDrivers)) {
        let shouldShow = (pref === 'all') || (data.type === pref);

        // Define Icon
        let iconToUse = tuktukIcon;
        if (data.type === 'moto') iconToUse = motoIcon;
        if (data.type === 'tricycle') iconToUse = tricycleIcon;
        if (data.type === 'delivery') iconToUse = deliveryIcon;

        if (shouldShow) {
            const popupContent = `
                <strong>${data.name || 'سائق'}</strong><br>
                📱 ${data.phone || 'غير متوفر'}<br>
                🛺 ${data.type}
            `;

            if (markers[id]) {
                markers[id].setLatLng([data.lat, data.lng]);
                markers[id].setIcon(iconToUse);
                markers[id].setPopupContent(popupContent);
                if (!map.hasLayer(markers[id])) markers[id].addTo(map);
            } else {
                markers[id] = L.marker([data.lat, data.lng], { icon: iconToUse })
                    .addTo(map)
                    .bindPopup(popupContent);
            }
        } else {
            if (markers[id]) {
                markers[id].remove();
                delete markers[id]; // Re-add if it comes back
            }
        }
    }
}

socket.on('ride_accepted', (data) => {
    if (data.passenger_id === passengerId) {
        currentDriverId = data.driver_id;

        // Format Phone for WhatsApp (Egy format usually starts with 01, remote 0 add 20)
        let waLink = "#";
        if (data.driver_phone) {
            let cleanPhone = data.driver_phone.replace(/\D/g, ''); // remove non-digits
            if (cleanPhone.startsWith('01')) cleanPhone = '2' + cleanPhone;
            waLink = `https://wa.me/${cleanPhone}`;
        }

        document.getElementById('request-status').innerHTML = `
            <div class="success-msg">
                تم قبول الطلب!<br>
                <strong>السائق:</strong> ${data.driver_name} <br>
                <a href="${waLink}" target="_blank" class="btn-wa">📞 واتساب ${data.driver_phone}</a><br>
                <strong>السعر المقدر:</strong> 15-20 ج.م
            </div>
            <div id="chat-box" class="chat-container">
                <div id="chat-messages" class="chat-messages"></div>
                <input type="text" id="chat-input" placeholder="اكتب رسالة...">
                <button onclick="sendMessage()">إرسال</button>
            </div>
        `;
        alert(`تم قبول طلبك بواسطة السائق ${data.driver_name}`);
    }
});

// Chat Logic
function sendMessage() {
    const input = document.getElementById('chat-input');
    const msg = input.value;
    if (msg && currentDriverId) {
        socket.emit('chat_message', {
            sender_id: passengerId,
            receiver_id: currentDriverId,
            message: msg
        });
        addMessage(msg, 'me');
        input.value = '';
    }
}

socket.on('chat_message_received', (data) => {
    if (data.receiver_id === passengerId) {
        addMessage(data.message, 'other');
    }
});

function addMessage(msg, type) {
    const div = document.createElement('div');
    div.className = `msg ${type}`;
    div.innerText = msg;
    document.getElementById('chat-messages').appendChild(div);
}

function sendSOS() {
    if (confirm("هل أنت واثق من إرسال نداء استغاثة؟ سيتم تبليغ الإدارة.")) {
        socket.emit('sos_signal', {
            type: 'passenger',
            id: passengerId,
            lat: 0, // In real app, get current coords
            lng: 0
        });
        alert("تم إرسال نداء الاستغاثة!");
    }
}
