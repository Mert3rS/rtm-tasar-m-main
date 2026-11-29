# RTM tasarım atölyesi: katalog ve mekân

Mevcut `/tasarim-olustur` sayfasının altı adımı ve ürün tiplerine özel editörleri korunur. Yeni **Katalog ve mekân** aracı adımların yanına açılır; **Çıktılar** native dialog içinde sunulur. Hero, CMS şeması, başvuru güvenliği ve mevcut bağımlılıklar değiştirilmez.

**Kapak ve renk** adımı kataloğu doğrudan panelin içinde gösterir; başlangıç sekmesi Kapak'tır. Tezgâh, seramik ve ortam sekmelerine aynı panelden geçilir. Önceki panelin renk, cam ve ürüne özel seçenekleri alttaki kapalı **Renk ve ürün ayrıntıları** bölümündedir; sahnedeki renk düğmesi bu bölümü doğrudan açar. Bölme/iç düzen adımları modül kataloğunu, ürün/ölçü ve detay adımları mekân ve seramik seçeneklerini açar. Ayrı açılan katalogda **Tasarım adımına dön** aynı adıma ve açan düğmeye odağı geri getirir. Katalog etkileşimleri 3B sahneyi yeniden kurmaz.

Hazır renk kombinasyonları tüm ürün editörlerinden kaldırılmıştır. Kapak sekmesinde, ortamda kullanılan aynı yedi gruplu 53 renk paleti **Kapak rengi** bölümünden açılır. Sahnedeki renk düğmesi bu bölümü açarak seçili renge odaklanır. Seçim mevcut `o.ral` alanında HEX olarak saklanır; önizleme etiketi, özet ve PDF karşılık gelen RAL adını gösterir. Elle RAL girişi 53 kodu da tanır; eski bağlantıların mevcut renk değerleri korunur. Ahşap, ikinci renk ve gövde seçenekleri ayrıntı bölümündedir; kapak ile aynı gövde seçimi ana rengi takip eder. Gardırop kapak sistemi, bölme seçimleri ve cam ayarları kombinasyonların kaldırılmasından etkilenmez.

Katalog kategorileri yatay kaydırma gerektirmeyen ikonlu bir ızgaradadır. Mobilde katalog ve kapak adımı tam panel açılır; **Önizle** düğmesi paneli kapatıp mevcut 3B sahneyi gösterir. Sahne yeniden kurulmaz; tam panelin arkasındaki sahne araçları panelin üstüne taşmaz. Mekân sekmesi **Ölçüler / Işık ve stil / Öğeler** olarak ayrılır. Arama, seri/ebat filtresi, filtre temizleme, seçili ürün işareti ve sayfa geçişinde sonuç başlığına odak korunur.

## EMSY kapak kataloğu

28 Kasım 2026 tarihli kullanıcı talebiyle `https://www.emsykapak.com.tr/` sitesindeki dört kapak galerisinin tamamı mevcut kataloğa eklenmiştir: **1000: 59, 2000: 125, 3000: 18, 4000: 19; toplam 221 görsel kayıt**. Önceki yedi kapak seçeneğiyle kapak sekmesinde 228 kayıt vardır. Çekmece, pano ve yatak başlığı galerileri kapak modeli olarak sınıflandırılmaz.

Kaynak sayfalar `1000-Serisi-Kapaklar/`, `2000-Serisi-Kapaklar/`, `3000-Serisi-Kapakmodelleri/` ve `4000-Serisi/` adresleridir. Menüdeki `3000-Serisi/` yanlışlıkla 2000 galerisini içerdiği için ana sayfanın doğru kapak bağlantısı kullanılır. Kaynaktaki mükerrer `1056` ve `4505 BOY` etiketli farklı görseller korunur; `44502` kodu tahminle düzeltilmez. Kimlikler kaynak görsel yolunun özetiyle ayrılır; arayüzde üreticinin kodu gösterilir.

Aktarma: `pnpm exec node scripts/import-emsy-catalog.mjs`. Betik kaynak JavaScript'i çalıştırmadan yalnızca `GalleryLib` içindeki JSON verisini okur, aynı HTTPS origin'indeki görselleri alır, Sharp ile doğrular ve WebP olarak `public/material-catalog/emsy` altına kaydeder. Tüm varlıklar tamamlandıktan sonra ayrı `src/lib/configurator/emsy-catalog.json` manifestini yazar; MekânProva manifestine dokunmaz. Kaynaklar, aktarım zamanı ve yerel görsel SHA-256 değerleri `public/material-catalog/emsy/provenance.json` içindedir. Çalışma anında haricî görsel/doku isteği yapılmaz.

Üretici 3B geometrisi yayımlamadığı için kapak fotoğrafından nötrleştirilmiş, renklendirilebilir tek yüz önizlemesi kullanılır. Doku her kapak/çekmece önüne bir kez uyarlanır; cam, ayna, açılma ve kulp davranışları korunur. Bu görüntü bir CNC, kabartma veya üretim ölçüsü değildir. Kaynakta doğrulanmayan ölçü, malzeme veya parlaklık eklenmez; EMSY seçimi kullanıcının mevcut boya ve malzeme spesifikasyonunu korur. Renk/profil fiziksel numuneyle doğrulanır. Seçim mevcut `studio.front` ile bağlantı, geri al/ileri al, mekân özeti ve çıktılara taşınır; yeni storage anahtarı veya CMS şeması yoktur.

## Onaylı kaynak

Kullanıcı 28 Kasım 2026 tarihinde MekânProva ürün verileri, görselleri ve modelleri için kullanım iznini bildirdi. Kaynaklar `https://mekanprova.com/katalog.html` ve `https://mekanprova.com/mutfak-dolap.html` sayfalarının herkese açık ürün veri dosyalarıdır. Oturum gerektiren API'lere erişilmez; giriş denetimleri aşılmaz. Referans uygulamanın JavaScript işleyişi kopyalanmaz.

`scripts/import-authorized-catalog.mjs` kaynak JavaScript'i çalıştırmadan TypeScript AST üzerinden yalnızca açık ürün sabitlerini okur. Görseller ve ürün başına ilk seramik yüzü yerel `public/material-catalog` altına alınır. Üretici modellerindeki nicemlenmiş mesh verileri standart glTF 2.0 / GLB'ye dönüştürülür. Kaynak ölçüleri santimetreden metreye ve Y-up koordinatlarına çevrilir. Lavabo/ayna gruplarında gövde yüksekliğiyle tüm model grubunun yüksekliği karıştırılmaz.

- 327 seramik, 68 banyo dolabı, 3 klozet.
- 42 mutfak modülü, 7 temel kapak ve 44 tezgâh seçeneği; ayrıca 221 EMSY kapak kaydı.
- Üretici modeli bulunan kayıtlarda yerel GLB yüklenir. Diğer kayıtlar ölçülere göre oluşturulan temsili geometri kullanır; bunlara üretici modeli etiketi verilmez.
- Seramiklerin tüm yüz varyantları topluca yüklenmez. Katalog kartı ve ilk yüz kullanılır; görseller lazy, katalog 24 kayıtlık sayfalarla sunulur.
- Çalışma anında kaynak siteye, CDN'ye veya üçüncü taraf servise istek yapılmaz.

Manuel yenileme: `pnpm exec node scripts/import-authorized-catalog.mjs`. Mevcut görseller korunur; JSON manifest ancak bütün aktarımlar tamamlanınca yazılır. Model dosyaları yeniden oluşturulur. Ürün çıkarılması mevcut tasarım referanslarını etkileyebileceğinden yenilenen katalog önce gözden geçirilmelidir. Kaynak ve aktarım tarihi `public/material-catalog/provenance.json` dosyasındadır.

## Yerleşim ve kalıcılık

### Ölçülü yerleşim planı

Sahnenin **Yerleşim** sekmesi, bütün ürün tiplerinde aynı oda ve nesne verisinden üstten SVG planı açar. **Öğeleri yerleştir / Duvarları çiz** araçları; oda ölçüleri, dört duvar adı, dolap izleri, evye/ocak, kapı açılımı, pencere ve banyo öğeleri birlikte gösterilir. Bağımsız öğeler sürüklenir; ana dolap sıraları ürün editöründeki ölçü ve modüllerle düzenlenir. Üst dolaplar alt sırayı örtmez; bağımsız üst öğeler kesikli çizilir.

Plan, kapı/pencere/havalandırma/havlupanı duvara, duşakabini yakalama açıkken köşeye yerleştirir. Serbest yerleşim, ızgara, ok tuşları, Shift ile beş adım, sayısal konum/ölçü ve duvar seçme düğmeleri sürüklemeye alternatiftir. Sürükleme sırasında yalnızca SVG önizlemesi değişir; bırakma tek geçmiş kaydı oluşturur. Escape, odak kaybı ve pointer iptali kaydetmeden geri döner. İkinci dokunuş aktif sürüklemeyi değiştirmez. Oda veya ürün değişikliği devam eden hareketi iptal eder.

Oda genişlik/derinlik sınırı 100–900 cm'dir; 200 × 150 cm gibi küçük banyolar desteklenir. Oda küçültme nesneleri sınırda tutar ve bölme uçlarını orantılı taşır; sığmayan ölçü önceki geçerli tasarımı koruyarak reddedilir. Çakışan öğe/duvar silinmez, uyarı gösterilir. Tavan sınırı 240–720 cm'dir; 350 cm nesne yüksekliği + 350 cm kot ve tezgâh payı birlikte desteklenir.

`roomFit.ts` mobilya ölçüsü değiştiğinde oda genişliği, derinliği ve tavanını aynı düzenleme içinde büyütür. Gerçek ana/üst/yan modüller, döndürülmüş nesne ayak izleri, parametrik tezgâh payları, kapalı öğeler ve bölme duvarları hesaba katılır. Küçülen eşya odayı otomatik küçültmez. Duvara dayalı öğeler duvarı, ana hattın yanındaki cihazlar dolabın ucunu izler; serbest öğenin merkezi korunur, azami oda sınırında içeride tutulur. Oda ve eşya tek geri al/ileri al adımıdır; URL ve yeniden yükleme aynı ölçüleri kullanır. Salt bağlantı okuması eski v2 verisini değiştirmez.

Yeni serbest eşya için dolaplar, döndürülmüş nesneler ve bölme duvarları arasında boş yer aranır. Yer kalmadığında oda sınırlar içinde büyütülerek arama sürer; hiç yer yoksa mevcut tasarım korunur ve açıklama gösterilir. Kullanıcının bilerek yaptığı çakışan yerleşimler otomatik silinmez; plan ve katalog uyarıları görünür kalır. Bu, kapak açılma/yürüme mesafeleri için fizik simülasyonu değildir.

Ölçü değişikliği önceden çakışmayan hareketli mobilyayı dolaba/başka eşyaya sokarsa en yakın boş konum aranır. Gerekirse oda büyütülür. Kolon, kiriş, açıklık gibi yapısal öğeler bu nedenle kendiliğinden taşınmaz; önceden var olan kasıtlı çakışmalar korunur. Yeni paylaşım bağlantısı açıldığında bekleyen eski otomatik kayıt yeni hash'i ezmez; geri al/ileri al ve bağlantı geri yükleme eski ölçü bildirimini temizler.

Katalog GLB'leri gerçek `Box3` boyutlarına ölçeklenir ve alt sınırları zemine taşınır. Zemine gömme klozetin 1 cm model yüksekliği desteklenir. Diğer bağımsız öğelerin yüksekliği 5–350 cm, kotu 0–350 cm sınırındadır. Çok ince parametrik öğeler negatif pano/cam ölçüsü üretmez.

Penceredeki perde rayı için yatay ve tavan payları da oda hesabına girer. Duvar öğeleri 90° döndürüldüğünde yeni duvara oturur; açıklıkları odanın ortasında bırakılmaz. Dar ekranlarda malzeme düğmesi seçim çubuğundan ayrı bir sıradadır. Katalog görselleri sabit çerçeve içinde `fill` + `contain` kullanır; kart ve detay görsellerinin oranı bozulmaz.

`studio.partitions` en fazla 16 yatay/dikey duvar içerir. Uçlar oda sol/üst köşesinden santimetredir; uzunluk en az 10 cm, kalınlık 5–30 cm'dir. Alan isteğe bağlıdır; eski v2 bağlantılarına otomatik eklenmez. Çizim hem iki nokta seçimi/sürükleme hem sayısal alanlarla yapılır. Duvarlar 3B oda, DXF planı ve teklif/çıktı özetine taşınır; mobilya panel kesimine eklenmez. Dış oda sınırı bu sürümde dikdörtgendir.

Yeni `shower`, `bath`, `towelRadiator`, `vent` türleri markasız sunum geometrisidir. İsteğe bağlı `visible` alanı bir nesneyi plan, 3B, pencere açıklığı, ölçüm/nesne dökümü ve kesim hesabından birlikte çıkarır; kaydı ve konumunu saklar. Yeniden açılınca aynı tasarım öğesi geri gelir. 32 öğe ve 21.000 bayt sınırları korunur. Yeni storage anahtarı, CMS koleksiyonu, migration veya bağımlılık yoktur.

**Kaydet ve 3B tasarıma geç** mevcut tasarım bağlantısı/izinli tarayıcı kaydını günceller ve aynı canvas'a döner. Sunucuda yeni bir müşteri projesi oluşturmaz. WebGL kapalıyken plan editörü çalışır. `roomPlan.int.spec.ts` geometri/şema/çıktıları, `room-plan.e2e.spec.ts` gerçek fare ve dokunma, iptal, geçmiş, duvarlar, görünürlük, paylaşım, 320/390 px ve WebGL fallback davranışlarını denetler. Görseller `.tools/room-plan/` altındadır.

Oda sınırları gerçek dolap geometrisiyle aynı koordinatlarda hesaplanır. Arka yüz doğrudan arka duvara yaslanır; L mutfağın dönüşü soldaysa sol duvar, sağdaysa sağ duvar dolabın dış sınırına oturur. Oda genişliği serbest tarafa açılır. Izgara, duvar yakalama, kapı/pencere yerleşimi ve DXF plan/görünüşleri bu ortak sınırları kullanır. Yeni nesne yerleştirilirken L dönüşündeki alt dolaplarla çakışmayan boş alan aranır.

**Ortam** sekmesindeki gündüz/gece, 2700/4000/6000 K, gömme spot/ray spot/sarkıt/dolap altı LED, üç tavan tipi, dolap üstü kapatma, 53 RAL ekran örneği, dört vurgu duvarı, kapı boya/ahşap, stor/tül ve dekor seçimleri isteğe bağlı `studio.environment` içindedir. Eski bağlantılara bu alan otomatik eklenmez. Renk verisi onaylı kaynaktaki `KT_RAL` sabitinden, kod çalıştırmadan çıkarılır; aktarma betiği aynı JSON'u yeniden oluşturabilir. Boya duvar dokusunun üzerinde gösterilir; yeni duvar seramiği seçmek genel boyayı kaldırır. Vurgu duvarı ayrı korunur.

Duvara yaslanan kapı ve pencereler duvarda gerçek açıklık üretir; perde pencereye bağlanır. Duvar ve tavan yüzeyleri içeriden görünür, dışarıdan incelemede kesit görünümü verir. **Tavan** kamerası oda içinden yukarı bakar. Gece gün ışığı azaltılır ve seçili armatürler etkinleşir; ilave ışıklarda gölge haritası üretilmez. Armatürler, tavan, dolap üstü kapatma ve dekor sunum geometrisidir; mobilya kesim listesine eklenmez. Ortam seçimleri sunum/teklif özetine ve 3B çıktıya taşınır.

`Config.studio` isteğe bağlıdır; eski v2 bağlantılarına otomatik eklenmez. Oda ölçüleri, malzeme kimlikleri ve en fazla 32 nesne mevcut undo/redo, bağlantı ve Functional onaylı kayıt yolunu kullanır. Yeni Web Storage anahtarı yoktur. Strict Zod sınırları, tekil UUID'ler, sayısal ölçü sınırları ve 21.000 UTF-8 bayt tasarım bütçesi korunur. Harici doku/model URL'si kabul edilmez.

**Gezin** kamerayı, **Yerleştir** nesneleri hareket ettirir. Nesne sürükleme ray/zemin kesişiminden hesaplanır, oda sınırlarında tutulur ve seçili ızgaraya yakalanır. Her karede React state veya geçmiş yazılmaz; bırakmada tek değişiklik kaydedilir. Escape, pointer cancellation ve pencere odağı kaybı hareketi iptal eder; OrbitControls durumu geri yüklenir. Sayısal konum/ölçü alanları ve modül sıralama düğmeleri sürüklemeye alternatiftir.

Yerleşik dolap modülleri kendi sıraları içinde taşınır. Genişlik, iç düzen, kilit ve cihaz kimlikleri birlikte taşınır. Serbest oda nesneleri ise X/Z ekseninde taşınabilir, yerden yükseltilebilir ve döndürülebilir. Çakışmalar ve oda sınırı uyarıları panelde gösterilir; çakışan nesne sessizce silinmez.

Kamera açıları genel, üstten, iki yandan ve yüksek açıdan görünümü destekler. Plan/yan açılarda ortografik kamera kullanılır. Demand rendering, sınırlı DPR, düşük kaliteye otomatik geçiş, reduced-motion ve mevcut WebGL fallback korunur. Dokular değişimde/unmount'ta dispose edilir; GLTF geometrileri Drei önbelleğine aittir, kopyalanan malzemeler bileşene aittir.

## Sahnedeki ölçüm ve taşıma araçları

Kamera açıları üst sırada, **Çalışma üçgeni / Ölçüler / Nesne taşı / Mesafe ölç** düğmeleri sahnenin altındadır. Aktif düğme seçili görünür; görünüm seçenekleri tasarım bağlantısına veya yeni bir storage anahtarına yazılmaz.

- **Ölçüler:** Ana ve L dönüş hattının toplamı, gerçek alt/üst modül genişlikleri ve toplam yükseklik santimetreyle çizilir. Kör köşede kesilen modülün görünen genişliği `kitchenGeometry` ile aynıdır. Seçili bağımsız nesnenin genişlik, derinlik ve yüksekliği kendi koordinatlarında çizilir; sürüklemede nesneyi takip eder. Üstteki **Ölçü listesi** bütün değerlerin HTML karşılığıdır. Etiketler ekranda çakıştığında seyreltilir; kamera yakınlaşınca tekrar görünür. Ana/dönüş hattı etiketleri dolap uzunluğudur, ölçülmemiş bir duvar uzunluğu olarak sunulmaz.
- **Çalışma üçgeni:** Yerleşimdeki evye, ocak ve ilk buzdolabının merkezleri arasındaki yatay mesafeler hesaplanır. L dönüşü gerçek sahne dönüşümüyle hesaplanır. Eksik cihaz için konum veya mesafe uydurulmaz. Buzdolabı yoksa kullanıcı **Buzdolabı ekle** ile geometrik bir mekân öğesi ekleyebilir; otomatik içerik oluşturulmaz. Mobilde açılır bilgi kartında her kenarın adı ve uzunluğu okunabilir. Bunlar yürüyüş güzergâhı veya ergonomi uygunluk puanı değildir.
- **Nesne taşı:** Bağımsız nesneyi sol tuşla/dokunarak sürükleyin veya seçili nesnenin panelindeki sol/sağ/ön/arka düğmelerini kullanın. Adım, odanın yerleşim ızgarasının 1/2/5 katıdır; varsayılan oda için 5/10/25 cm. Kontroller odaktayken ok tuşları taşır, Shift beş adım ilerletir. 90° döndürme sonrasında döndürülmüş ayak izi yeniden oda sınırlarına alınır. X/Z oda eksenleridir; kamera döndüğünde eksenler değişmez.
- **Dolap modülü:** Kendi dolap sırası içinde sürüklenir veya **Sola taşı / Sağa taşı** ile komşusuyla yer değiştirir. Ana hat ile dönüş veya alt ile üst arasında taşınmaz. Genişlik, iç düzen, kilit ve cihaz kimlikleri birlikte taşınır. Kör köşe görünmeyen modülünü varsayılan taşıma seçimi olarak sunmaz.
- **Mesafe ölç:** Üstten görünüme geçer; zeminde iki ayrı dokunuş yatay mesafeyi gösterir. Sonraki dokunuş yeni ölçümü başlatır. Ölçüm sırasında kamera sürüklemesi ve nesne taşıma etkin değildir. Esc ölçümden çıkar; pointer iptali veya pencere odağı kaybı yarım dokunuşu temizler.

Taşıma ve düğme işlemleri mevcut geri al/ileri al geçmişini kullanır. Sürüklemede her karede React state, URL veya geçmiş yazılmaz; yalnızca sahne dönüşümü güncellenir, bırakmada tek düzenleme kaydedilir. Esc/blur/pointercancel kaydetmeden geri döndürür. Oda dışına çıkma sınırlandırılır; çakışma uyarıları panelde kalır, nesne kendiliğinden silinmez. Ölçü çizgileri toplu GPU geometrisidir; etiket yerleşimi DOM ölçümü yapmadan kamera projeksiyonundan hesaplanır. Demand rendering ve reduced-motion korunur; WebGL/canvas tema veya araç değişiminde yeniden kurulmaz. Sabit FPS garantisi verilmez; düşük kalite ve WebGL fallback mevcut davranışını korur.

Sayısal geometri/taşıma kontrolleri `tests/int/measurements.int.spec.ts`; dokunma, klavye, modül sırası, ölçüm ve aynı canvas'ın korunması `tests/e2e/workspace-tools.e2e.spec.ts` ile 320/390/1440 px genişliklerinde doğrulanır. Gerçek sürükleme/geri alma/DXF indirme mevcut `workspace.e2e.spec.ts` kapsamındadır.

## Çıktılar ve sınırlar

- **ZIP:** Altı adet 1600 × 1000 PNG. Renderer boyutu ve pixel ratio `finally` içinde geri yüklenir.
- **Sunum PDF:** Görseller, mevcut teknik çizim, tasarım bağlantısı/QR, malzeme ve nesne dökümü. Türkçe yazılar yerel canvas metniyle üretilir.
- **DXF:** Milimetre birimi, oda planı, nesne/modül dikdörtgenleri ve dört duvarın projeksiyonu. Bu bir ön tasarım çizimidir; görünürlük/örtüşme çözülmüş üretim CAD'i değildir.
- **DAE:** Render edilen mobilya ve oda mesh'leri dünya dönüşümleri uygulanarak metre/Y-up COLLADA olarak çıkarılır. Instanced panolar ayrı mesh olarak yazılır. Malzeme/doku kaplamaları DAE'ye gömülmez. COLLADA destekleyen SketchUp sürümlerinde içe aktarılabilir; uygulamaya özgü uyumluluk o uygulamada ayrıca kontrol edilmelidir.
- **İmalat ön hazırlık PDF/CSV:** Standart dikdörtgen gövde, raf ve önler için 18 mm, dıştan arkalık için 8 mm varsayımlı parça listesi. Kapak ve çekmece önlerinde önizlemeyle uyumlu toplam 4 mm pay düşülür; ölçüler 0,1 mm hassasiyetle listelenir. Açılım/menteşe yönleri, bağımsız üst depolama ve sürgülü panellerin bindirme payı döküme dahildir. Üretici GLB'lerinden kesim ölçüsü tahmin edilmez. Çekmece kutusu/ray boşlukları, özel köşe/bağlantı, menteşe delikleri, cam iç dolgusu ve atölye donanım ölçüleri bu ön föyün kapsamında değildir. Üretim onayı yerine geçmez.
- **Maliyet ön hesabı:** Yalnızca kullanıcının girdiği TL/m² değeriyle listelenen parça alanı hesaplanır. Kaynak kodda fiyat yoktur; fire, vergi, donanım ve işçilik eklenmez.

## Doğrulama

`tests/int/workspace.int.spec.ts` eski bağlantıları, altı ürün tipinde round-trip'i, modül kimliklerini, sınır/çakışmaları ve çıktı ölçülerini kontrol eder. `tests/int/catalogAssets.int.spec.ts` tüm yerel varlık referanslarını ve dönüştürülen GLB'lerin geometri sınırlarını doğrular. Tarayıcı kontrolleri yerel servis üzerinde gerçek sürükleme, geri al/ileri al, malzeme uygulama, mobil görünüm ve dosya indirmeleriyle yapılır. CMS testi `RTM_CMS_E2E=1` ve yerel veritabanı gerektirir; şema push kapalıdır.

`roomFit.int.spec.ts` altı ürün × 21 nesne türünü büyük ölçü/kot/dönüşlerde, 113 yerleştirilebilir katalog ürününü ayrı ayrı ve boş yer arama/sınır durumlarını sınar. `designHistory.int.spec.ts` oda ve eşyanın atomik geri alınmasını ve bekleyen kayıt/hash yarışını denetler. `room-fit.e2e.spec.ts` 21 nesnenin gerçek ölçü alanlarını, altı ürünün genişlik kontrolünü, her katalog ürününün ayrı 3B yüklenmesini ve 320–1920 px araç çubuğu/plan davranışını doğrular. Yerel görsel QA çıktıları `.tools/room-fit` altındadır; CMS'ye test içeriği yazılmaz.
