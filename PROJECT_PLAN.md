# FraudX --- Intelligent Transaction Monitoring System

**Proje türü:** Bireysel portföy projesi \| Data Engineering · Data Analytics · Machine Learning · Full Stack

**Plan tarihi:** 8 Aralık 2026\
**Durum:** Planlama --- geliştirme ve veri indirme henüz başlamadı.

## 1. Proje amacı

Finansal işlemlerde dolandırıcılık riskini tahmin eden, işlem verilerini ETL süreçleriyle veri ambarına taşıyan ve analiz sonuçlarını interaktif bir dashboard üzerinden sunan uçtan uca bir karar destek sistemi geliştirmek. Proje, bankacılık veri analitiği ve DW & Data Insights deneyimini destekleyen bir GitHub portföy çalışması olacaktır. Gerçek banka sistemlerine bağlanmayacak; yalnızca yarışma verisi ve gerektiğinde açıkça etiketlenmiş sentetik demo verisi kullanılacaktır.

Hedef roller: Data Engineer, Data Analyst, Data Designer, ML/AI Engineer.

## 2. Veri seti: IEEE-CIS Fraud Detection

Kaynak: [Kaggle --- IEEE-CIS Fraud Detection](https://www.kaggle.com/competitions/ieee-fraud-detection/data). Yarışma kurallarını kabul ederek indirilecek. Ham veriler ve erişim anahtarları GitHub'a yüklenmeyecek; türetilmiş verilerin ve model dosyalarının paylaşımı da yarışma koşullarına göre değerlendirilecek.

  Dosya                     Satır sayısı (beklenen) Kullanım
  ----------------------- ------------------------- ----------------------------------
  train_transaction.csv                     590.540 Etiketli işlemler
  train_identity.csv                        144.233 Cihaz ve kimlik özellikleri
  test_transaction.csv                      506.691 Etiketsiz tahmin verisi
  test_identity.csv                         141.907 Test cihaz ve kimlik özellikleri
  sample_submission.csv                     506.691 Kaggle çıktı şablonu

Yaklaşık %3,5 fraud oranı beklenmektedir; sayılar indirme sonrası doğrulanacaktır. Dosyaların toplam boyutu yaklaşık 1,35 GB.

-   `TransactionID`: birleştirme anahtarı, model girdisi değil.
-   `isFraud`: ikili hedef (0/1).
-   `TransactionDT`: referans anına göre geçen süre; gerçek takvim tarihi değildir.
-   `TransactionAmt`, `ProductCD`: işlem tutarı ve ürün kodu.
-   `card1–card6`, `addr1–addr2`, `P_emaildomain`, `R_emaildomain`: kart, adres ve e-posta özellikleri.
-   `DeviceType`, `DeviceInfo`, `id_*`: cihaz ve kimlik sinyalleri.
-   `C*`, `D*`, `M*`, `V*`: çeşitli kodlanmış özellikler; belgelenmemiş anlamlar uydurulmayacak.

Transaction tablosu identity tablosuyla LEFT JOIN kullanılarak birleştirilecek. Kimlik kaydı olmayan işlemler korunacak. Test identity kolonlarındaki adlandırma farklılıkları şema doğrulaması sırasında normalize edilecek. Para birimi ve gerçek müşteri kimliği varsayılmayacak.

## 3. Teknoloji yığını

  Katman             Teknoloji
  ------------------ ---------------------------------------------
  Veri işleme        Python 3.11, Pandas, NumPy, PyArrow/Parquet
  Veritabanı         PostgreSQL, SQL, DBeaver, SQLAlchemy
  ETL                Python, SQL; ileride Airflow opsiyonel
  EDA                Jupyter, Matplotlib, Seaborn
  ML                 Scikit-learn, XGBoost, LightGBM
  Açıklanabilirlik   SHAP
  Backend            FastAPI, Pydantic, Uvicorn
  Frontend           React, TypeScript, Vite, Recharts
  Test               pytest, frontend testleri
  Deployment         Docker Compose, GitHub Actions

## 4. Mimari

``` mermaid
flowchart TD
    A[Kaggle CSV] --> B[Raw staging]
    B --> C[ETL: validation and transformation]
    C --> D[PostgreSQL Data Warehouse]
    C --> E[Parquet feature dataset]
    E --> F[Temporal training and evaluation]
    F --> G[Versioned model and threshold]
    G --> H[Batch scoring / FastAPI]
    H --> I[Risk score and alert tables]
    I --> D
    D --> J[FastAPI analytics endpoints]
    H --> K[React dashboard]
    J --> K
```

İlk sürüm batch scoring yapacak. Canlı akış daha sonra simüle edilebilir; gerçek zamanlı banka entegrasyonu kapsam dışıdır.

## 5. Data Engineering ve veri ambarı

Grain: fact_transaction tablosunda her TransactionID için tek satır. Önerilen star schema:

  -----------------------------------------------------------------------------------------------------------------
  Tablo                               İçerik
  ----------------------------------- -----------------------------------------------------------------------------
  stg_transaction / stg_identity      Kaynak kayıtları ve yükleme bilgileri

  fact_transaction                    İşlem anahtarı, tutar, göreli zaman, boyut anahtarları, varsa gerçek etiket

  dim_relative_time                   Göreli gün/saat dilimi; gerçek tarih değil

  dim_product                         ProductCD

  dim_card_profile                    Kodlanmış kart özellikleri; müşteri kimliği değil

  dim_device                          DeviceType, DeviceInfo, unknown kaydı

  dim_email_domain                    Gönderen/alıcı domain rolleri

  fact_risk_score                     TransactionID + model_version başına skor, eşik, tahmin

  fact_alert                          İnceleme kuyruğu, durum, açıklama ve demo analist notu

  etl_run_log                         Yükleme zamanı, satır sayıları, hata ve kalite sonuçları
  -----------------------------------------------------------------------------------------------------------------

Geniş anonim özellikler Parquet katmanında saklanabilir; dashboard için gerekli kolonlar ambar tablolarına taşınır. Boyut kardinaliteleri EDA sonrasında gözden geçirilecek.

ETL: CSV okuma → şema ve tip kontrolü → benzersiz anahtar kontrolü → LEFT JOIN → null analizi → tip optimizasyonu → Parquet → PostgreSQL yükleme → kalite raporu. Büyük dosyalarda seçili kolonlar, chunking ve downcasting kullanılacak; hassasiyet kaybı kontrol edilecek. Yüklemeler tekrarlanabilir ve idempotent olacak. Kaynak/çıktı satır sayıları, orphan kayıtlar, duplicate ID, hedef dağılımı ve join coverage kaydedilecek.

SQL portföy sorguları: işlem hacmi, fraud oranı (yalnızca etiketli işlemler), ürün ve cihaz bazlı risk, tutar dağılımı, göreli zaman trendi, window functions ile geçmiş işlem istatistikleri, risk segmentleri, alert kuyruğu, model sürümü karşılaştırması. CTE, JOIN, CASE, GROUP BY, window functions, index ve EXPLAIN ANALYZE örnekleri eklenecek.

## 6. EDA ve feature engineering

-   Veri boyutu, tipler, eksiklik haritası, sınıf dağılımı, uç değerler, tutar ve göreli zaman analizi.
-   Fraud/non-fraud karşılaştırmaları, ürün/cihaz/domain segmentleri, identity eşleşme oranı.
-   `has_identity`, `log1p(TransactionAmt)` (geçerli tutarlarda), eksiklik göstergeleri, göreli saat/gün ve geçmişe dayalı işlem sıklığı gibi özellikler.
-   Kategorik encoding ve imputasyon yalnızca eğitim verisinde fit edilecek; yüksek kardinalite kontrol edilecek.
-   Geçmiş agregasyonları sadece skorlanan işlemden önceki kayıtlarla hesaplanacak. Aynı zamanlı işlemlerde geleceğe bilgi sızdırılmayacak.
-   Anonim kolonlara gerçek dünyada doğrulanmamış anlamlar atanmayacak.

## 7. Machine Learning planı

1.  Etiketli veriyi TransactionDT ile sırala; yaklaşık %70 train, %15 validation, %15 local holdout. Aynı zaman değerlerini bölmemeye çalış; sınırları ve sınıf oranlarını raporla.
2.  Dummy baseline, Logistic Regression, XGBoost ve LightGBM karşılaştır. Random Forest opsiyonel.
3.  Dengesiz sınıflar için class weight / scale_pos_weight dene. SMOTE varsayılan değil; denenirse sadece eğitim fold'unda ve kategorik özellikler gözetilerek uygulanacak.
4.  Zaman sıralı validation ve sınırlı hyperparameter tuning; model ve eşik seçimi holdout'a bakmadan yapılacak.
5.  Metrikler: Average Precision (PR-AUC özeti), ROC-AUC (Kaggle metriği), precision, recall, F1, confusion matrix, precision@K, recall@K. Accuracy tek başına başarı ölçütü olmayacak.
6.  Validation üzerinde eşik seçimi: yanlış alarm yükü ve kaçırılan fraud arasındaki denge. Varsayımsal maliyet senaryoları açıkça etiketlenecek.
7.  Kalibrasyon gerekirse ayrı validation bölümü veya zaman uyumlu out-of-fold tahminlerle yapılacak; Brier score ve calibration curve raporlanacak.
8.  Kilitlenen model local holdout üzerinde bir kez değerlendirilecek. Kaggle testinde etiket olmadığı için yerel performans metriği hesaplanmayacak; isteğe bağlı submission üretilecek.
9.  SHAP global feature importance ve işlem bazlı katkılar; katkılar nedensellik olarak yorumlanmayacak.
10. Model, preprocessing, feature schema, threshold, seed, veri sürümü ve metrikler sürümlenecek.

### Risk scoring

Risk skoru = 100 × modelin fraud olasılığı tahmini (kalibrasyon yapılmışsa kalibre tahmin). Başlangıçta 0--100 arası skor; düşük/orta/yüksek risk sınırları validation sonuçlarına göre belirlenecek. Skor gerçek banka risk derecesi değildir. Yüksek risk, inceleme önerisidir; otomatik işlem reddi yapılmayacak.

## 8. Backend API

  Metot   Endpoint                  Amaç
  ------- ------------------------- ----------------------------------------
  GET     /health                   Servis durumu
  GET     /api/overview             KPI özetleri
  GET     /api/transactions         Sayfalı, filtreli işlem listesi
  GET     /api/transactions/{id}    İşlem detayı ve skor
  GET     /api/analytics/trends     Göreli zaman trendleri
  GET     /api/analytics/segments   Ürün/cihaz risk dağılımı
  GET     /api/models/metrics       Model metrikleri ve sürüm
  POST    /api/predict              Doğrulanmış feature girdisinden tahmin
  GET     /api/alerts               İnceleme kuyruğu
  PATCH   /api/alerts/{id}          Demo inceleme durumunu güncelle

Pydantic şema kontrolü, parametrik SQL, pagination, hata yönetimi, model yükleme kontrolü ve Swagger dokümantasyonu. Tahmin girdileri eğitim şemasıyla uyumlu olacak; eksik alanlar için eğitimde kullanılan kurallar uygulanacak. Public demo için erişim sınırları, sentetik kayıtlar ve secrets yönetimi sağlanacak.

## 9. Frontend ve dashboard

Tasarım: profesyonel fintech görünümü, lacivert/nötr palet, okunaklı tipografi, risk seviyeleri için metin ve renk birlikte. Responsive, erişilebilir ve sade arayüz.

  -------------------------------------------------------------------------------------------------------------------------
  Sayfa                               İçerik
  ----------------------------------- -------------------------------------------------------------------------------------
  Overview                            Toplam işlem, etiketli fraud oranı, yüksek riskli işlem, alert sayısı, tutar trendi

  Transactions                        Arama, filtre, sıralama, sayfalama, işlem detay paneli

  Fraud Analytics                     Ürün, cihaz, domain ve göreli zaman analizleri

  Risk & Alerts                       Risk dağılımı, inceleme kuyruğu, demo durum güncellemesi

  Model Performance                   PR/ROC eğrileri, confusion matrix, model karşılaştırması, SHAP

  Data Insights                       ETL kalite metrikleri, eksiklik ve identity coverage
  -------------------------------------------------------------------------------------------------------------------------

Gerçek etiket, model tahmini ve demo inceleme durumu görsel olarak ayrılacak. Etiketsiz işlemler gerçek fraud sayısına dahil edilmeyecek. Loading, empty ve error state tasarlanacak. Gerçek tarih ve doğrulanmamış para birimi gösterilmeyecek.

## 10. Repo yapısı

``` text
FraudX/
├── README.md
├── PROJECT_PLAN.md
├── .gitignore
├── .env.example
├── requirements.txt
├── docker-compose.yml
├── configs/
├── data/{raw,interim,processed}/
├── notebooks/
│   ├── 01_data_understanding.ipynb
│   ├── 02_eda.ipynb
│   ├── 03_feature_engineering.ipynb
│   └── 04_model_evaluation.ipynb
├── src/{etl,features,models,scoring}/
├── sql/{ddl,etl,analytics}/
├── backend/app/
├── frontend/
├── artifacts/
├── reports/{data_quality,metrics,figures}/
├── tests/
├── docs/
└── .github/workflows/
```

Ham veri, yerel işlenmiş veri, model binary dosyaları, `.env`, `kaggle.json`, `.venv`, `node_modules` ve cache Git dışında tutulacak. Klasörler gerektiğinde `.gitkeep` ile temsil edilebilir. Paylaşılabilir toplu metrikler ve sentetik demo verileri ayrıca tutulacak.

## 11. Yol haritası ve görev listesi

Süreler öneridir; okul, staj ve diğer projelere göre ayarlanabilir. Takvimde değişiklik yapılmamıştır.

### Aşama 1 --- Kurulum (1--2 oturum)

-   [ ] GitHub repo oluştur, yerel ortamı kur, PROJECT_PLAN.md ekle.
-   [ ] Kaggle kurallarını kabul et, dosyaları indir ve doğrula.
-   [ ] .gitignore, bağımlılıklar, klasör yapısı ve ilk commit.
-   [ ] Küçük veriyle smoke test.

### Aşama 2 --- Data Engineering (3--5 oturum)

-   [ ] EDA ve data dictionary.
-   [ ] Join, tip optimizasyonu, null/duplicate kontrolleri.
-   [ ] Star schema, PostgreSQL ve DBeaver kurulumu.
-   [ ] ETL pipeline, kalite raporu, SQL analizleri ve testler.

### Aşama 3 --- ML (4--6 oturum)

-   [ ] Temporal split ve leakage kontrolü.
-   [ ] Baseline ve feature engineering.
-   [ ] XGBoost/LightGBM karşılaştırması, tuning.
-   [ ] Eşik, kalibrasyon, holdout değerlendirmesi.
-   [ ] SHAP, risk skoru, batch scoring ve model metadata.

### Aşama 4 --- Uygulama (4--6 oturum)

-   [ ] FastAPI ve veri ambarı entegrasyonu.
-   [ ] React dashboard, filtreler ve detay ekranları.
-   [ ] Alert kuyruğu, model ve data quality sayfaları.
-   [ ] API/frontend entegrasyon testleri.

### Aşama 5 --- Portföy (2--3 oturum)

-   [ ] Docker Compose, CI, temiz kurulum testi.
-   [ ] İngilizce README, mimari, ERD, metrikler ve ekran görüntüleri.
-   [ ] Sentetik demo, kısa video, CV maddesi ve GitHub yayını.

## 12. İlk oturum: Windows / PowerShell

``` powershell
$desktop = [Environment]::GetFolderPath('Desktop')
Set-Location $desktop
New-Item -ItemType Directory -Path FraudX
Set-Location FraudX
git init
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install pandas numpy pyarrow jupyter matplotlib seaborn scikit-learn kaggle
New-Item -ItemType Directory -Force -Path data/raw, data/interim, data/processed, notebooks, src, sql, reports, configs, tests, docs, artifacts
code .
```

Kaggle hesabında yarışma koşullarını kabul ettikten sonra dosyaları tarayıcıdan indir veya Kaggle CLI kimlik doğrulamasını resmi yönergeye göre yap:

``` powershell
kaggle competitions download -c ieee-fraud-detection -p data/raw
Expand-Archive -Path data/raw/ieee-fraud-detection.zip -DestinationPath data/raw
```

Kimlik doğrulama bilgilerini paylaşma. Aktivasyon engellenirse sistem güvenlik ayarlarını değiştirmek yerine `.venv\Scripts\python.exe` ile komutları çalıştırabilirsin. Kurulumdan sonra bağımlılık sürümlerini kaydet. İlk notebook yalnızca dosya/şema kontrolü, satır sayıları, hedef dağılımı ve LEFT JOIN doğrulamasını yapacak.

Önerilen `.gitignore`:

``` gitignore
.venv/
.env
kaggle.json
__pycache__/
.ipynb_checkpoints/
node_modules/
dist/
data/raw/*
data/interim/*
data/processed/*
artifacts/*
*.joblib
*.pkl
!**/.gitkeep
```

## 13. MVP kabul kriterleri

-   Tekrarlanabilir ETL ve doğrulanmış join; kaynak işlemler kaybolmuyor.
-   PostgreSQL star schema ve en az 8 anlamlı SQL analizi.
-   Zamana dayalı split, baseline karşılaştırması ve raporlanmış holdout metrikleri.
-   Eğitim/tahmin feature parity testi ve skorların 0--100 aralığında olması.
-   API ve dashboard entegrasyonu; filtreli işlem listesi ve model performans sayfası çalışıyor.
-   README ile yeniden kurulum mümkün; gizli bilgiler ve kısıtlı veriler repo dışında.
-   Model başarısı için henüz sayısal hedef veya sonuç iddia edilmiyor; baseline sonrası gerçekçi hedef konacak.

## 14. İleri hedefler

Airflow orchestration, dbt dönüşümleri, MLflow deney takibi, veri/model drift izleme, zaman sıralı işlem replay simülasyonu, Kafka, incremental ETL, rol tabanlı erişim ve cloud deployment. Bunlar MVP tamamlandıktan sonra değerlendirilecek.

## 15. Kaynaklar ve karar notları

-   Resmi veri açıklaması: https://www.kaggle.com/competitions/ieee-fraud-detection/data
-   Yarışma koşulları: https://www.kaggle.com/competitions/ieee-fraud-detection/rules
-   Beklenen veri boyutları için ikincil referans: https://github.com/irhamuba/ieee-fraud-detection
-   Kullanıcı kararı: IEEE-CIS Fraud Detection veri seti.
-   Öneri niteliğindeki kararlar: FraudX adı, teknoloji yığını, şema, %70/15/15 bölme, MVP kapsamı ve oturum süreleri. Veri incelendikçe revize edilebilir.
-   Henüz veri indirilmedi, kod çalıştırılmadı, model eğitilmedi, repo oluşturulmadı. Bu belge uygulama planıdır; tamamlanmış çalışma raporu değildir.
