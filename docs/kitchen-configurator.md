# Mutfak tasarım atölyesi

Yeni `/tasarim-olustur` oturumu ve `?urun=mutfak` ürün seçimi, ziyaretçinin paylaştığı görsele göre hazırlanmış **Referans mutfak** başlangıcını açar: beyaz mat kapaklı sağ L düzen, açık kuvars tezgâh, çekmeceler, üst dolaplar, siyah buzdolabı, evye, ocak, davlumbaz ve ankastre fırın. Yeşil yan duvarlar, kapı, pencere ve gömme spotlar aynı düzenin oda öğeleridir. Bunlar geometrik ön tasarım seçenekleridir; müşteri/CMS kaydı, cihaz markası veya üretim uygunluğu iddiası değildir. Kayıtlı ve paylaşılan tasarımlar aynen geri yüklenir; eski bağlantılara bu başlangıç eklenmez.

**Başlangıç düzeni / Mutfak planı** seçimleri ayrı gruplardır. Vitrinli 300, Kompakt 240 ve Dengeli 360 kendi düz planını, 88 cm alt dolap/60 cm derinlik/10 cm baza ve tezgâhını uygular; önceki L düzenini veya kapalı cihaz durumunu devralmaz. Seçili kart `kitchenPlanning.ts` içindeki yapısal karşılaştırmayla belirlenir; özel ölçü ve modül değişiminde **Özel düzen** gösterilir. Renk değiştirmek tek başına başlangıç seçimini kaldırmaz. Kart seçimi için ayrı kalıcı durum veya storage anahtarı yoktur; geri al ve paylaşılan bağlantıyı açma aynı seçimi gösterir.

Sol/sağ L geçişi ana dolap ve genişlik kilitlerini, oda nesnelerini ve bölme duvarlarını birlikte aynalar. Düzden L'ye geçişte cihazlar kör köşeden korunur ve mevcut davlumbaz ocağa hizalanır. Oda öğeleri silinmez; yan cihazlara yer açmak için gerekirse oda genişler, kapı/pencere köşedeki dönüşün dışında tutulur. Dönüşte cihaz varken düz plan seçimi sessizce cihazı gizlemez; cihazın İç düzen üzerinden ana sıraya alınması istenir. Geçiş kopya üzerinde doğrulanır, başarısızlık mevcut tasarımı ve geçmişi değiştirmez. Referans mutfak seçimi bütün başlangıç odasını yeniden kurar; tek Geri al işlemi önceki tasarımı geri getirir. `kitchenPlanning.int.spec.ts` ve `kitchen-planning.e2e.spec.ts` bu geçişleri, gerçek cihaz görünürlüğünü, seçim durumunu ve 320/390 px panel taşmalarını denetler.

**Mutfağı incele** aynı canvas'ı tam pencere gösterir. Genel, üstten, yan duvar ve tavan kameraları; gündüz/gece ve 2700/4000/6000 K; kapakları tek tek veya topluca açma ve otomatik döndürme bulunur. Elle kamera hareketi ve kamera açısı değişimi otomatik döndürmeyi durdurur; reduced-motion tercihi döndürmeyi kapatır. Tekil kapak seçimi görünümden çıkmadan seçili modülü günceller. **Düzenlemeye dön** veya Escape seçenek panelini yeniden açar; odak incelemeyi açan düğmeye döner. İncelemede Tab odağı görünür kamera ve inceleme düğmeleri arasında kalır. Mobil araçlar satırlara bölünür, 320 px genişlikte taşmaz. WebGL fallback ve teknik çizim korunur.

Gündüz/gece ve ışık sıcaklığı mevcut `studio.environment` içinde tutulur; geri al/ileri al, bağlantı ve teklif özetine taşınır. İnceleme modu, kamera ve kapak açılımı geçici görüntü durumudur; storage anahtarı veya CMS alanı eklenmez. Yeni başlangıç `kitchenReference.ts` içinde tanımlıdır; tekrar seçmek mevcut tasarımı tek geri alınabilir işlemle değiştirir.

Ürün ve ölçü adımında düz, sola dönen L ve sağa dönen L planları bulunur. Ana duvar genişliği `d.w`, dolap derinliği `d.d`, dönüş duvarının köşe dahil toplam uzunluğu `k.length` alanındadır. L planında ana duvarın köşe alanı ayrılır; dönüşteki net dolap sırası `k.length - d.d` uzunluğundadır. Köşe kör köşedir; özel köşe mekanizması temsil edilmez. Dönüş modülleri her iki L yönünde köşeden serbest uca doğru sıralanır.

`k.modules` isteğe bağlı genişletmesi üst ve alt sıraları bağımsız tutar. Ana alt sıra mevcut `r.main` ölçülerini kullanır; üst sıra ve dönüşün iki sırası ayrı genişlik/kilit/tip/cam dizilerine sahiptir. Her sıra 1–8 modüldür; genişlik en az 30 cm'dir. Kilitli ölçüler korunur, imkânsız düzenleme atomik reddedilir. Dönüş kısalırken kilitsiz sıralar minimum genişliğe sığacak kadar azaltılabilir; kilitler otomatik silinmez. Evye/fırın/bulaşık makinesi tekil seçimlerdir ve başka sıraya taşınırken önceki konum kapaklıya döner. Ocak ayrıca seçilir. Üst sırada kapak, cam vitrin, açık raf ve davlumbaz vardır. Cam türü modül bazında, çerçeve rengi ortaktır. Şeffaf, füme, buzlu ve yivli cam temsil edilir.

Vitrinli 300, Kompakt 240 ve Dengeli 360 başlangıçları ziyaretçinin açık seçimiyle uygulanır; CMS kaydı veya seed oluşturmaz. 300 cm düzeni kullanıcının paylaştığı [referanstan](https://rtratolye.com/siparis.html) esinlenir: 50/60/50/80/60 cm alt modüller, ankastre/evye/bulaşık makinesi, iki cam vitrin ve bronz çerçeve. Hazır renk kombinasyonları ölçüleri değiştirmez. Seçim odağı, gövde/kapak renkleri, 10 cm baza, düğme kulp, ek tezgâh yüzeyleri ve gola LED mevcut izinli tasarım akışına dahildir. Yeni storage anahtarı, haricî görsel veya betik yoktur.

`d.h` baza dahil alt dolap yüksekliğidir. Seçili tezgâh 4 cm, üst dolap başlangıcı ise tezgâh üst kotu + `k.gap` olarak çizilir. Toplam yükseklik üst dolaplar varsa üst dolap yüksekliğini de içerir. 3B görünüm, teknik plan, açılmış dönüş görünüşü ve teklif aynı geometri yardımcılarını kullanır. Evye/ocak için seçili tezgâh ve en az 50 cm modül gerekir. Fırın en az 50 cm genişlik ve 60 cm net yükseklik; bulaşık makinesi en az 45 cm genişlik ve 60 cm net yükseklik ister. Bunlar temsilî önizleme eşikleridir. Sığmayan cihaz çizimde kapaklı görünür ve teklif metnine cihaz olarak eklenmez. Ocak evye/bulaşık makinesiyle aynı modülde çizilmez.

Yeni mutfak tasarımları mevcut strict v2 şemasındaki isteğe bağlı `k.modules` nesnesini kullanır. Eski bağlantılara varsayılan alan eklenmez; kanonik paylaşım kimliği korunur. Eski `k` düzeni yeni modül editöründe ilk açık düzenlemeye kadar dönüştürülmez. Mutfak dışındaki ürünlerde `k` reddedilir. CMS koleksiyonu veya veritabanı şeması değişmez, migration gerekmez. Var olan izinli tasarım storage anahtarı kullanılır.

Doğrulama:

```sh
pnpm typecheck
pnpm lint
pnpm test:int
pnpm exec playwright test tests/e2e/kitchen.e2e.spec.ts --workers=1
pnpm build
```

Tarayıcı testleri CMS içeriği oluşturmaz; kısa bağlantı API'sini çevrimdışı yanıtla taklit eder. `kitchen-review.e2e.spec.ts` referans oda, ölçü revizyonu, geçmiş, paylaşım, canvas kimliği, klavye odağı ve mobil incelemeyi kapsar. Eski düz tasarım senaryoları açık bir v2 bağlantısıyla başlar. Görseller `.tools/kitchen-qa/` ve `.tools/kitchen-review/` altında Git dışında tutulur. `kitchenReference.int.spec.ts` başlangıcın çakışma/oda sınırlarını, kapı/pencere açıklıklarını ve revizyonların bağlantıya/teklife taşınmasını kontrol eder.
