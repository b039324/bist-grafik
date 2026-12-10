# BIST Terminal - Online kurulum

Dosyalar: site dosyalari (index.html, app.js, style.css, config.js, data, vendor) + worker/worker.js.

## 1) Cloudflare (once bu)
1. dash.cloudflare.com > Workers & Pages > Create > Worker. Ad: `bist-grafik`. Deploy et.
2. Edit code: icindeki her seyi sil, `worker/worker.js` icerigini yapistir, Deploy.
3. Workers & Pages > KV > Create namespace. Ad: `bist-grafik-data`.
4. Worker `bist-grafik` > Settings > Bindings > Add > KV namespace. Variable name: `GRAFIK_KV`, namespace: `bist-grafik-data`.
5. Settings > Variables and Secrets > Add > tip **Secret**, ad `AUTH_PASSWORD`, deger: kendi parolan. Deploy.
6. Worker adresini not al (https://bist-grafik.HESAP.workers.dev). Test: adresin sonuna /api/health ekle, `ok` gelmeli.

## 2) GitHub
1. Yeni repo (ornek: `bist-grafik`), Public.
2. Bu klasorun icindeki dosyalari repo kokune yukle (Add file > Upload files). `worker` klasoru de yuklenebilir, zarari yok.
3. Settings > Pages > Source: Deploy from a branch > main / (root) > Save.
4. 1-2 dk sonra https://KULLANICI.github.io/bist-grafik/ acilir.

## 3) Ilk acilis
Sayfa Worker adresi ve parola sorar. Gir, Baglan. Bilgiler sadece o cihazda saklanir.
Her yeni cihazda ayni adres + parola. Favori, alarm, portfoy, cizim, gosterge ayarlari cihazlar arasi senkronlanir.
Istersen `config.js` icinde `apiBase` satirina Worker adresini yazarsan adres sorulmaz (parola yine sorulur).

## Notlar
- Heatmap, Scanner, TradingView puani online'da henuz yok (Paket 2).
- Yerelde kullanim aynen devam eder (BASLAT ile); bu dosyalar yerel web klasorunun uzerine de yazilabilir.
- Veri Yahoo'dan gelir, gecikmeli olabilir. Yatirim tavsiyesi degildir.
- Cloudflare ucretsiz plan sinirlari: gunluk 100 bin istek, KV 1000 yazma. Senkron toplu (8 sn) gonderir.
- Yahoo, Cloudflare IP'lerinden cevap vermezse grafikler bos kalir; haber ver, cozeriz.
- Hisseler (ust cubuktaki "Hisseler" dugmesi): BIST 100 / BIST 30 tablosu. Fiyat 10 sn'de bir, gunluk mumlar (hacim, RSI, MACD, donem degisimleri) 5 dk'da bir yenilenir. Worker'da degisiklik gerekmez; mevcut /api/quotes ve /api/bars kullanilir.
