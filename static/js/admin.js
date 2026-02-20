const socket = io();

// Map Initialization
const map = L.map('map').setView([30.076, 31.184], 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

const driverMarkers = {};
const requestMarkers = {};

// Custom Icons
const tuktukIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🛺</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

const passengerIcon = L.divIcon({
    html: '<div style="font-size: 24px;">🧍</div>',
    className: 'custom-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
});

// Listen for driver updates
socket.on('update_map', (drivers) => {
    const list = document.getElementById('drivers-list');
    list.innerHTML = '';

    for (const [id, data] of Object.entries(drivers)) {
        if (data.status !== 'available') continue; // Only show available on map/list usually

        // Update List
        const item = document.createElement('div');
        item.className = 'list-item driver';
        item.innerHTML = `<strong>${id}</strong> <span class="badge">متاح</span>`;
        list.appendChild(item);

        // Update Map
        if (driverMarkers[id]) {
            driverMarkers[id].setLatLng([data.lat, data.lng]);
        } else {
            driverMarkers[id] = L.marker([data.lat, data.lng], { icon: tuktukIcon })
                .addTo(map)
                .bindPopup(`توكتوك: ${id}`);
        }
    }
});

// Handle initial requests list
socket.on('initial_requests', (requests) => {
    for (const [id, data] of Object.entries(requests)) {
        addRequestToMapAndList(data);
    }
});

// Listen for new requests
socket.on('new_ride_request', (data) => {
    addRequestToMapAndList(data);
});

function addRequestToMapAndList(data) {
    if (document.getElementById(`req-${data.passenger_id}`)) return; // Prevent duplicates

    const list = document.getElementById('requests-list');
    const item = document.createElement('div');
    item.className = 'list-item request';
    item.id = `req-${data.passenger_id}`;
    item.innerText = `طلب من ${data.passenger_id}`;
    list.appendChild(item);

    // Add marker
    if (!requestMarkers[data.passenger_id]) {
        requestMarkers[data.passenger_id] = L.marker([data.lat, data.lng], { icon: passengerIcon })
            .addTo(map)
            .bindPopup(`طلب: ${data.passenger_id}`);
    }
}

// Listen for accepted rides (to remove from list)
socket.on('ride_accepted', (data) => {
    const item = document.getElementById(`req-${data.passenger_id}`);
    if (item) item.remove();

    if (requestMarkers[data.passenger_id]) {
        map.removeLayer(requestMarkers[data.passenger_id]);
        delete requestMarkers[data.passenger_id];
    }
});

// SOS Alert Handler
socket.on('sos_alert', (data) => {
    alert(`⚠️ إنذار طوارئ (SOS) من ${data.type} (${data.id}) ⚠️`);
    // Ideally play a sound or show a modal
    const list = document.getElementById('requests-list');
    const item = document.createElement('div');
    item.className = 'list-item request';
    item.style.backgroundColor = '#ffebee';
    item.style.border = '2px solid red';
    item.innerHTML = `<strong>🚨 SOS: ${data.id}</strong>`;
    list.prepend(item);
});
