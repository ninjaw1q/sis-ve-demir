# SİS VE DEMİR — Oyun Tasarım Belgesi (GDD)

## 1. Özet
- **Tür:** 3D Hayatta Kalma-Korku / Taktiksel Aksiyon (PS1/PS2 retro estetiği)
- **Konsept:** *Signalis*'in soğuk endüstriyel gerilimi + *Resident Evil 4*'ün omuz üstü nişan, zayıf noktadan sersemletme ve tekme (finisher) temposu.
- **Mekân:** Karakol-09 (terk edilmiş, nemli ve sisli yer altı izleme/kazan istasyonu).
- **Hedef:** **2 Sigorta + 1 Erişim Kartı** toplayıp Giriş Holü'ndeki kilitli dış çıkış kapısını açarak kaçmak.

## 2. Görsel & İşitsel Kimlik
- **Renk Paleti:** Soğuk yeşil-gri sis (`#202b2a`), paslı demir (`#684031`), nemli beton (`#5a625e`), sıcak tungsten lambalar (`#f5ba70`), kırmızı acil durum ışıkları (`#d63b2f`), CRT fosfor yeşili (`#7dff9c`).
- **Retro Görüntü Hattı:** Düşük çözünürlüklü `WebGLRenderTarget` + tam ekran GLSL post-process shader: 4×4 Bayer sıralı dithering, renk nicemleme, vignette, ince film gren, düşük can kırmızı nabzı ve hasar flash'ı.
- **Çözünürlük Modları:** `PS1 (240p)`, `PS2 (480p)` (varsayılan), `Net HD` + Dithering ve hafif Vertex Jitter seçenekleri.
- **Ses:** Tamamen prosedürel `Web Audio API` (ambiyans uğultusu, metal gıcırtıları, ConvolverNode reverb, malzeme bazlı ayak sesleri, silah/şarjör/kovan, fener klik, kapı çarpma, kritik çınlama, tekme darbesi, yakınlık geiger cızırtısı, kalp atışı).

## 3. Karakol-09 Harita Akışı (7 Bağlantılı Oda, Softlock Sıfır)
1. **Giriş Holü** (Başlangıç & Kilitli Dış Çıkış: `2 Sigorta + 1 Erişim Kartı`)
2. **Ana Koridor** (Merkez bağlantı, titreyen lambalar, ilk İşçi karşılaşması, içeriden kilitli kısayol kapısı)
3. **Revir** (Kayıt Terminali `localStorage` + can tazeleme, lore notu, Serum, M9-K mermisi)
4. **Atölye ve Depo** (Geliştirme Tezgahı `Hurda` harcama, 3 haneli şifreli dolap -> `S-12 Pompalı`, hızlı Sürüngeç)
5. **Jeneratör Odası** (Ana Güç Şalteri: ışıkları/kırmızı alarmı canlandırır, Kazan Dairesi manyetik kilidini açar, kısa pusu tetikler; şifre ipucu notu; **1. Sigorta**)
6. **Güvenlik Odası** (Ana Koridor kısayol mandalını içeriden açar; **Erişim Kartı**, mühimmat, hurda, CRT uyarı notu)
7. **Kazan Dairesi** (Buharlı sisli mini-boss arenası; **Zırhlı Bekçi** -> **2. Sigorta**; dönüş yolunda kaçış gerilimi için 1–2 yeni aktif düşman)

### Mantıksal Erişilebilirlik (Softlock Sıfır)
- Giriş Holü ↔ Ana Koridor (açık)
- Ana Koridor ↔ Revir (açık)
- Ana Koridor ↔ Atölye ve Depo (açık)
- Atölye ve Depo ↔ Jeneratör Odası (açık)
- Jeneratör Odası'nda **Ana Güç Şalteri** → Kazan Dairesi manyetik kilidini açar + **1. Sigorta**
- Atölye ve Depo ↔ Güvenlik Odası (açık) → **Erişim Kartı** + Güvenlik-Ana Koridor kısayol mandalı
- Ana Koridor ↔ Kazan Dairesi (`power_on` ile açılır) → **Zırhlı Bekçi** → **2. Sigorta**
- Giriş Holü Dış Çıkış: `fuse_1` + `fuse_2` + `access_card` → **Kaçış / Zafer**
- Şifre Notu (Jeneratör Odası) → Şifreli Dolap (Atölye ve Depo) → `S-12 Pompalı` (opsiyonel ama güçlü ödül; oyun bıçak ve tabanca ile de bitirilebilir).

## 4. Savaş Döngüsü
- **Silahlar:**
  - `M9-K Tabanca` — isabetli, yüksek kritik (zayıf nokta) çarpanı.
  - `S-12 Pompalı` — yakın mesafe saçma, yüksek sersemletme.
  - `Bıçak` — sınırsız yakın dövüş güvencesi.
- **Düşmanlar:**
  - `İşçi (Sürüklenen)` — yavaş, kafa/vizör zayıf noktası.
  - `Sürüngeç (Avcı)` — alçak, hızlı, atlamadan önce kırmızı parlama + sesli telegraph.
  - `Zırhlı Bekçi` — gövde zırhlı, saldırı sonrası göğüs/omuz kehribar valf çekirdeği açılır.
- **Sersemleme & Finisher:** Zayıf nokta vuruşu düşmanın sersemletme barını doldurur → diz çökme + `[E] TEKME` → hit-stop + kamera sarsıntısı + geri fırlatma ve çevresel çarpma hasarı.

## 5. Kontroller
- **Klavye + Fare (Pointer Lock):** `WASD`, `Shift`, `Fare`, `Sol Tık`, `Sağ Tık`, `E/F`, `R`, `Q/L`, `1/2/3`, `Tab/M`, `Esc`, `F3`.
- **Dokunmatik:** Sol joystick, sağ sürükleme bakış, Nişan / Ateş / Tekme-Etkileşim / Fener / Şarjör / Çanta-Harita.
- **Gamepad API:** Sol/Sağ çubuk, `L2/R2`, `A/X/Y/B`, `Start`, `Select`.
