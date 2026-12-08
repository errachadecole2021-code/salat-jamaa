importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAy8h6IaYAHK22080_DCLr1nWtR-UroMk8',
  authDomain: 'salat-jamaa.firebaseapp.com',
  projectId: 'salat-jamaa',
  storageBucket: 'salat-jamaa.firebasestorage.app',
  messagingSenderId: '91647379554',
  appId: '1:91647379554:web:cb137f50dbd5687548293b'
});

const messaging = firebase.messaging();

// الرسائل بيانات فقط، ونعرض الإشعار هنا (مطلوب على الآيفون).
messaging.onBackgroundMessage(payload => {
  const d = payload.data || {};
  return self.registration.showNotification(d.title || 'صلاة الجماعة', {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    data: { url: d.url || './' }
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus(); }
    return clients.openWindow(url);
  }));
});
