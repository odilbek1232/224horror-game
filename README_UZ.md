# QORONG‘U — Telegram Mini App (boshlang‘ich loyiha)

## Ichida nima bor?
- `index.html` — vertikal 2D o‘yin ekrani, joystick va tugmalar.
- `server.js` — Node.js + Socket.IO multiplayer serveri.
- `package.json` — kerakli kutubxonalar.

## Ishga tushirish
1. Kompyuter yoki hostingda Node.js 20+ o‘rnating.
2. Loyiha papkasida terminal oching.
3. `npm install`
4. `npm start`
5. Brauzerda `http://localhost:3000` oching.

Telefonlardan sinash uchun server va telefonlar bir Wi-Fi tarmog‘ida bo‘lsin, brauzerda server kompyuterining LAN IP manzilini oching. Telefoningiz server bo‘lishi ham mumkin, lekin Android’da Node.js muhit (masalan Termux) va doimiy ishlaydigan hosting sozlamasi kerak bo‘ladi.

## Telegram’ga ulash
Telegram Mini App URL’i HTTPS bo‘lishi shart. BotFather’da bot yarating, Menu Button/Web App URL sifatida deploy qilingan HTTPS manzilni kiriting. `index.html` Telegram WebApp SDK’ni chaqiradi. Bot tokenini hech qachon HTML yoki GitHub’ga yozmang.

## Muhim
Bu — o‘ynab ko‘rish mumkin bo‘lgan birinchi prototip, yakuniy o‘yin emas. Serverdagi harakat va rol mexanikalarini kengaytirish, devor to‘qnashuvi, ko‘rish konusi, mahluqning orqa tomondan ritsarni tutishi, sotqin ushlanganda sherik joyini oshkor qilishi, xona instansiyalari va xavfsiz Telegram initData tekshiruvi keyingi bosqichda to‘liq qilinadi. Hozirgi prototipda xona kodi bo‘yicha bitta sessiya, 14 xona, random yo‘laklar, yashirinish, kalit, batareya va asosiy rollar skeleti bor.
