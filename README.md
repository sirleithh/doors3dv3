# DOORS 3D — Otel (1–4 kişi)

Siteye girince otel lobisine düşersin. Asansöre bin → "kaç kişilik oda?" sorusu çıkar (1, 2, 3, 4).
Tek başına da, arkadaşlarınla (kodla) da, rastgele eşleşmeyle de oynanır. Asansör iner, odalar art arda gelir (ışınlanma yok).

## Dosyalar (klasör yapısı AYNEN böyle olmalı)
```
server.js
package.json
README.md
public/
  index.html  plan.js  gfx.js  ents.js  world.js  audio.js  core.js  play.js  game.js
```

## Bilgisayarında dene
1. https://nodejs.org → Node.js (LTS) kur.
2. Klasörün içinde cmd aç (adres çubuğuna `cmd` yaz, Enter) ve: `node server.js`
3. Tarayıcıda http://localhost:3000 aç. Birden fazla sekmeyle kendi kendine 2–4 kişilik deneyebilirsin
   (ya da bir sekmede "1 Kişi" seç).

## Render.com'da yayınla
1. GitHub reponda ESKİ dosyaları sil (eski index.html, world.js, game.js, audio.js, server.js, package.json — kökte veya public içinde ne varsa).
2. Bu klasörün İÇİNDEKİLERİ (server.js, package.json, README.md ve `public` klasörünün kendisi) repoya yükle
   (Add file → Upload files → hepsini sürükle; `public` klasörünü klasör olarak sürükle).
3. Render: Runtime = Node, Build Command = boş, Start Command = `node server.js`.
   Dosyalar repo kökündeyse Root Directory boş kalsın; bir alt klasördeyse (örn. doors3d) Root Directory'ye o klasörün adını yaz.
4. Deploy bitince adresi arkadaşlarına gönder. Ücretsiz Render 15 dk kullanılmazsa uyur; ilk açılış ~50 sn sürer.
5. Güncelleme sonrası tarayıcıda Ctrl+F5 yap (eski dosyalar önbellekte kalmasın).

## Kontroller
W A S D yürü · **C çömel (sessiz)** · **1 eşya (anahtar elde)** · FARE bak · E etkileşim · ESC ayarlar menüsü
Koşma ve can yenilenmesi YOK. Kapılar yaklaşınca kendiliğinden açılır (E gerekmez). E: dolap, çekmece, şalter, kitap, afiş, şifre, asansör.
ESC menüsünde: ana ses, efekt sesi, müzik sesi, fare hassasiyeti, parlaklık, FOV, grafik seviyesi, tuş atamaları.

## Oyun
- İsmi girince herkes AYNI otel lobisine düşer (diğer oyuncuları insan modelleriyle görürsün). Lobinin arka kapısı göl kıyısına açılır (gece, yağmur, gök gürültüsü).
- Odalar yalnızca düz değil: bazı odalar sağa-sola kıvrılır (3 dönüş). Üst kat yok; sadece mahzen var.
- **Sahte kapılar**: her odanın sonunda 3 kapı var; yalnızca biri doğru (bir sonraki oda numarası). Yanlışa yaklaşınca kapı açılır, karanlıktan yaratık çıkar, canın yarısı gider. Girdiğin odanın arkasındaki kapı numaraları silinir; anahtardaki numara da silinir. HUD'da oda numarası gösterilmez: hatırla!
- Kilitli kapı: çekmeceden anahtar → envanterde (alt çubuk) → **1** ile ele al → kapıya yaklaş.
- Her 7 odada bir Rush (ışıklar titrer → dolaba gir). Ambush daha seyrek.
- Demir kapılı odalarda mahzene in, şalteri çek. Eyes: bakma. Seek (15, 30, 42): kıvrımlı koridor, yanlış kavşak ölümdür; Seek yürüme hızından yavaştır, durma.
- Sargı bezi çok nadir; can kendiliğinden yenilenmez.
- **Oda 50**: çok büyük kütüphane. Gözsüz **Figure** rastgele dolaşır, sadece ses duyunca koşar (yürümek ses çıkarır, çömelince neredeyse duymaz, kitap/çekmece alırken de ses çıkar). Çok yaklaşırsa ölürsün. 5 parlayan kitap + afişle 5 haneli şifre.
- Ölüm kalıcıdır: tek kişilikte oyun biter; 2–4 kişilikte ölen kişi hayatta kalan arkadaşlarını izler (E / ← → ile oyuncu değiştir).
