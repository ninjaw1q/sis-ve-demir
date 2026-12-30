# SİS VE DEMİR — Teknik Mimari (ARCHITECTURE.md)

## 1. Dizin Yapısı
- `src/data/` — Tek veri kaynağı (JSON): `config.json`, `map.json`, `weapons.json`, `enemies.json`, `items.json`, `notes.json`
- `src/engine/`
  - `Game.ts` — Ana döngü, durum makinesi (`title | playing | paused | inventory | workbench | keypad | note | victory | gameover`), oyuncu fiziği, kamera spring-arm raycast, hit-stop.
  - `Renderer.ts` — Three.js `WebGLRenderer`, düşük çözünürlüklü `WebGLRenderTarget`, tam ekran GLSL retro post-process quad (4×4 Bayer dithering, color quantization, vignette, grain, damage flash, low-HP pulse).
  - `InputManager.ts` — Birleşik Klavye/Fare (Pointer Lock) + Gamepad API + Dokunmatik giriş katmanı.
  - `Collision.ts` — `map.json` duvar ve kapılarından türetilen AABB çarpışma, kayma (sliding) destekli circle-vs-AABB, 2D/3D segment-vs-AABB raycast (kamera koruması, görüş hattı, ateş).
  - `SaveManager.ts` — `localStorage` üzerinden oyun kaydı ve ayar saklama.
  - `Debug.ts` — `F3` geliştirici paneli (FPS, aktif oda, koordinat, düşman AI durumları, çarpışma istatistikleri).
- `src/graphics/`
  - `ProceduralTextures.ts` — `CanvasTexture` ile 10+ retro piksel doku (`NearestFilter`).
  - `Models.ts` — Çok parçalı low-poly karakter, silah, düşman (zayıf nokta + eklemler), kapı, terminal, tezgah, şifreli dolap, eşya modelleri.
  - `Particles.ts` — Toz, kan/kıvılcım, namlu alevi, buhar bulutları, ses halkası (görsel/debug).
- `src/audio/`
  - `AudioEngine.ts` — Prosedürel Web Audio sentezleyici + matematiksel impulse response `ConvolverNode`.
- `src/systems/`
  - `LevelBuilder.ts` — `map.json`'dan tek kaynak olarak 3D oda/duvar/zemin/tavan/kapı/prop/ışık ve çarpışma kutularını üretir.
  - `EnemyAI.ts` — `idle | patrol | investigate | chase | windup | attack | staggered | dead` durum makinesi, LOS ve ses algılama, zayıf nokta ve telegraph animasyonu.
  - `CombatSystem.ts` — Silah atışı, saçma yayılımı, kritik zayıf nokta tespiti, sersemleme barı, tekme finisher AoE.
  - `InteractionSystem.ts` — Eşya toplama, kapı/kısayol açma, güç şalteri, şifreli dolap, geliştirme tezgahı, kayıt terminali, CRT notları, çıkış kapısı.
  - `InventorySystem.ts` — Izgara çanta, hızlı slotlar, silah yükseltme seviyeleri, toplanan notlar ve keşfedilen odalar.
- `src/ui/`
  - `HUD.ts` — Minimal oyun içi HUD, dinamik nişangâh, hit-marker, bağlamsal `[E]`, alt yazı/bildirim.
  - `Menus.ts` — Başlangıç ekranı, Duraklat, Ayarlar, Ölüm/Zafer ekranları.
  - `OverlayUI.ts` — CRT Çanta + otomatik çizilen 2D vektör harita, Tezgah yükseltme, 3 haneli Şifreli Dolap, Not okuyucu.
  - `TouchControls.ts` — Mobil/tablet sanal joystick ve dokunsal eylem düğmeleri.

## 2. Tek Kaynak (Single Source of Truth) İlkesi
`src/data/map.json` odaları, kapıları, duvar açıklıklarını, nesne konumlarını, ışıkları ve düşman spawn noktalarını tanımlar. `LevelBuilder` aynı geometri verisini kullanarak hem Three.js mesh'lerini hem de `CollisionWorld` AABB kutularını üretir. Bu nedenle görsel geometri ile fizik asla kaymaz.

## 3. Kamera Duvar Koruması
Her karede omuz pivot noktasından hedef kamera konumuna `CollisionWorld.raycastSegment` çalıştırılır. Engel varsa kamera engel noktasından güvenli bir tampon mesafe geriye çekilir; böylece kamera hiçbir duvarın veya kapalı kapının içine girmez.

## 4. Çevrimdışı & Bağımlılık Güvencesi
Tek çalışma zamanı bağımlılığı `three` paketidir. Dış dosya, CDN veya ağ isteği yoktur.
