# PayMesh — Proje Planı

Amazon + Banka sistemi karışımı. Senior backend kavramlarını gerçek bir sistemde öğrenmek için tasarlandı.

---

## Hedef Kavramlar

| Kategori | Konu |
|---|---|
| Domain | Wallet, Ledger (double-entry), Payment, Order, Inventory |
| API Design | REST conventions, Pagination, Filtering, Sorting, Versioning |
| Database | Normalization, Indexes, Constraints, Migration, Partitioning |
| Security | JWT rotation, Password hashing, CORS, SQL injection, OWASP Top 10 |
| Reliability | Idempotency, Optimistic Locking, Circuit Breaker, Retry |
| Patterns | Saga (Choreography + Orchestration), Outbox + Polling Publisher, CQRS (opsiyonel) |
| Messaging | Apache Kafka (event stream), RabbitMQ (task queue), At-least-once, Exactly-once |
| Cache | Redis — Cache Aside, Write Through, TTL, Invalidation |
| Observability | OpenTelemetry, Jaeger, Prometheus (RED/USE), Grafana, Loki (structured logs) |
| Distributed | CAP theorem, Eventual consistency, Clock skew, Split brain |
| Testing | Unit (Jest), Integration (Testcontainers), E2E, Load (k6) |
| DevOps | Docker, Kubernetes, Blue-Green, Canary, GitHub Actions CI/CD |

---

## Tech Stack

| Katman | Teknoloji |
|---|---|
| Backend | Node.js + TypeScript |
| Frontend | React + TypeScript (minimal UI) |
| Ana Veritabanı | PostgreSQL |
| Cache / Idempotency | Redis |
| Event Streaming | Apache Kafka |
| Task Queue | RabbitMQ |
| Tracing | OpenTelemetry + Jaeger |
| Metrics | Prometheus + Grafana |
| Logging | Loki + Grafana |
| Container | Docker + Kubernetes |

---

## Servisler

```
api-gateway          → Auth (JWT), rate limit, routing, tracing başlangıcı
user-service         → Kayıt, login, JWT + refresh token
wallet-service       → Bakiye, double-entry ledger, optimistic locking
payment-service      → Ödeme simülasyonu, idempotency, outbox pattern
order-service        → Saga orchestrator, sipariş lifecycle yönetimi
inventory-service    → Stok rezerve/serbest bırak (compensating transaction)
notification-service → RabbitMQ consumer, email/push simülasyonu
```

---

## Mimari Özeti

```
Client
  └── API Gateway (JWT doğrula, route et)
        ├── user-service
        ├── wallet-service
        ├── order-service (Saga Orchestrator) ──── Kafka ──── inventory-service
        └── payment-service
              └── outbox → polling publisher → Kafka
                                                    └── notification-service (RabbitMQ)
```

**Saga akışı (Order → Payment):**
```
1. Kullanıcı sipariş verir         → order-service
2. order-service orchestrate eder:
   a. inventory-service → stok rezerve et
   b. payment-service   → ödemeyi işle (idempotency key ile)
   c. wallet-service    → bakiye düş (ledger kaydı, optimistic lock)
3. Hepsi başarılı:
   → order.completed event → Kafka (key: user_id)
   → RabbitMQ → notification-service → kullanıcıya bildirim

Başarısız olursa (compensating transaction):
   c. wallet.deduct başarısız → geri al
   b. payment.failed → rollback
   a. inventory.release → stok geri bırak
   → order.failed event → Kafka
```

**Outbox Pattern (tam akış):**
```
DB Transaction içinde:
  1. Ana kayıt yaz (order, payment vb.)
  2. outbox tablosuna event yaz

Ayrı process (Polling Publisher):
  3. outbox tablosunu periyodik tara
  4. İşlenmemiş eventleri Kafka'ya publish et
  5. Başarılı olanları "published" olarak işaretle
```

**Standart Error Response:**
```json
{
  "code": "INSUFFICIENT_BALANCE",
  "message": "Yetersiz bakiye",
  "requestId": "x-request-id değeri",
  "timestamp": "2026-05-05T10:00:00Z"
}
```
`code` → machine-readable, sabittir (frontend buna göre branch açar)
`requestId` → log'larda arama için, support süreçlerinde kritik
`trace_id` → ayrıca OpenTelemetry header'da taşınır (Jaeger için)

**Standart Log Formatı:**
```json
{
  "level": "info",
  "timestamp": "2026-05-05T10:00:00Z",
  "service": "wallet-service",
  "requestId": "x-request-id değeri",
  "userId": "uuid",
  "method": "POST",
  "url": "/api/v1/wallets/deduct",
  "latency": 42,
  "status": 200,
  "errorCode": null
}
```
Her servis bu formatta log üretir → Loki'de tek standart, Grafana'da aranabilir.

**Kafka Partition Stratejisi:**
```
key = user_id → aynı kullanıcının eventleri aynı partition'a gider
             → ordering guarantee per user
```

---

## Locking Stratejisi (Wallet)

```
Öncelik sırası (basit → karmaşık):

1. Atomic DB operation
   UPDATE wallets SET balance = balance - 100
   WHERE id = $1 AND balance >= 100

2. Optimistic locking (version column)
   UPDATE wallets SET balance = $1, version = version + 1
   WHERE id = $2 AND version = $3
   → conflict olursa retry

3. SELECT FOR UPDATE (pessimistic, tek servis içi)

4. Redis distributed lock (cross-service gerektiğinde, son çare)
```

---

## Aşamalar

> **Sıralama ilkeleri**
> - **Altyapı ihtiyaç anında eklenir:** Kafka, RabbitMQ ve gözlem araçları, onları kullanacak kod yazılırken kurulur.
> - **Teori konuları (API design, DB design) pratiğe dağıtılır:** ilk ihtiyaç duyulduğu aşamada öğrenilir.
> - **Test sona bırakılmaz:** her aşama kendi testleriyle biter.
>
> Parantez içindeki etiketler (ör. `P3`), maddenin eski plandaki phase numarasıdır.

### Aşama 1 — Temel: Çalışan İskelet
- [x] Monorepo klasör yapısı oluştur
- [x] Docker Compose: **sadece PostgreSQL + Redis**
- [ ] Shared kütüphane: logger, error types, standart error response
- [ ] **Log standardı**: requestId, userId, service, method, url, latency, status, errorCode alanları — baştan sabitle
- [ ] **Config yönetimi**: typed config, .env validation (zod), dev/staging/prod ayrımı
- [ ] Correlation ID middleware (x-request-id, tüm servislerde taşınır)
- [ ] API versioning: tüm endpoint'ler `/api/v1/` prefix ile
- [ ] 3 servis boilerplate: api-gateway, user-service, wallet-service
- [ ] Her servis ayağa kalkar ve birbirine ulaşır

### Aşama 2 — Kimlik ve Güvenlik
**Auth & User** (`P1`)
- [ ] user-service: kayıt, login endpoint
- [ ] JWT access token + refresh token
- [ ] **Refresh Token Rotation**: her refresh'te yeni token üret, eskiyi geçersiz kıl
- [ ] **Password hashing**: bcrypt, salt rounds
- [ ] api-gateway: JWT middleware
- [ ] Rate limiting (Redis + sliding window)
- [ ] Unit testler

**İlk şema** (`P3`)
- [ ] **UUID vs BIGINT**: primary key seçimi, tradeoff'ları
- [ ] **Unique Constraint**: idempotency key, email unique
- [ ] **Migration Strategy**: up/down migration, zero-downtime migration teknikleri

**İlk endpoint'ler** (`P2`)
- [ ] **Resource naming**: noun-based URL'ler (`/orders` değil `/createOrder`)
- [ ] **HTTP status codes**: 200/201/204/400/401/403/404/409/422/500 — ne zaman hangisi
- [ ] Her endpoint için OpenAPI (Swagger) doc yaz (bundan sonraki her aşamada devam)

**Güvenlik çekirdeği** (`P1.5`)
- [ ] **Helmet**: HTTP security headers (XSS, clickjacking, MIME sniff)
- [ ] **CORS**: origin whitelist, credentialed requests
- [ ] **SQL Injection**: parameterized queries zorunlu, ORM raw query audit
- [ ] **Secrets Management**: env var'lar container secret olarak mount, kod içinde hardcode yok

### Aşama 3 — Cüzdan ve Ledger
**Wallet & Ledger** (`P4`)
- [ ] wallet-service: bakiye tablosu + version kolonu
- [ ] Double-entry ledger: her işlem debit + credit kaydı
- [ ] Atomic update ile bakiye düş (balance >= amount kontrolü)
- [ ] Optimistic locking (version çakışırsa retry)
- [ ] Integration testler (Testcontainers)
- [ ] Load test (k6): wallet concurrent update testi (`P12`)

**Database Design** (`P3`)
- [ ] **Normalization**: 1NF/2NF/3NF — hangi tablo neden ayrıldı
- [ ] **Indexes**: B-tree, hangi kolonlara index, neden
- [ ] **Composite Index**: `(user_id, created_at)` gibi çok kolonlu index stratejisi
- [ ] **Partial Index**: `WHERE status = 'pending'` gibi filtered index
- [ ] **Foreign Key**: referential integrity, cascade davranışları
- [ ] **Check Constraint**: `balance >= 0`, `amount > 0`
- [ ] **Soft Delete**: `deleted_at` kolonu — gerçek silme yerine
- [ ] **Partitioning** (teorik): range/list/hash partition ne zaman kullanılır

**API Design: işlem geçmişi endpoint'i** (`P2`)
- [ ] **Idempotent HTTP methods**: GET/PUT/DELETE idempotent, POST değil — buna göre tasarla
- [ ] **Pagination**: offset-based (`?page=1&limit=20`) — basit liste endpoint'leri için
- [ ] **Cursor pagination**: (`?cursor=xxx&limit=20`) — büyük dataset, feed tarzı endpoint'ler için
- [ ] **Filtering**: `?status=active&currency=TRY` — query param stratejisi
- [ ] **Sorting**: `?sort=createdAt&order=desc`
- [ ] **Versioning**: `/api/v1/` → `/api/v2/` geçişi nasıl yönetilir, breaking change stratejisi

**Caching** (`P5`)
- [ ] **Cache Aside**: önce cache bak, miss ise DB'den çek, cache'e yaz
- [ ] **Write Through**: yazarken aynı anda cache'i de güncelle
- [ ] **Write Behind**: önce cache'e yaz, async olarak DB'ye flush
- [ ] **TTL stratejisi**: hangi veri ne kadar cache'lenir (wallet balance vs user profile)
- [ ] **Cache Invalidation**: event tetiklemeli invalidation vs TTL expiry
- [ ] **Hot Keys**: tek key'e çok istek giderse ne olur, local cache + Redis kombinasyonu
- [ ] wallet balance read path → Cache Aside ile optimize et

### Aşama 4 — Ödeme, Idempotency, Outbox
- [ ] Docker Compose'a **Kafka** ekle (`P0B`)
- [ ] payment-service boilerplate (`P0B`)
- [ ] Idempotency key middleware (Redis'te sakla, TTL ile)
- [ ] payment-service: ödeme simülasyonu (mock 3rd party, %10 fail rate)
- [ ] Kafka producer kurulumu (key = user_id) — consumer tarafı Aşama 6'da (`P7`)
- [ ] Outbox tablosu + Polling Publisher (background job)
- [ ] Retry + exponential backoff + jitter (`P6`, `P9`)

### Aşama 5 — Görünürlük
- [ ] Docker Compose'a **Jaeger + Prometheus + Grafana + Loki** ekle (`P0B`)
- [ ] Shared tracing kütüphanesi (OpenTelemetry) (`P0B`)
- [ ] Health check endpoint'leri (/health, /ready) (`P9`)

**Observability** (`P11`)
- [ ] OpenTelemetry SDK her servise ekle
- [ ] Distributed tracing: trace_id tüm servisler boyunca akıyor
- [ ] **RED metodolojisi**: Rate (RPS), Errors (error %), Duration (latency) — her servis için
- [ ] **USE metodolojisi**: Utilization, Saturation, Errors — infra (CPU, memory, DB conn)
- [ ] **Latency p95 / p99**: histogram_quantile ile Prometheus'ta hesapla
- [ ] Prometheus metrics: request count, latency histogram, error rate
- [ ] Grafana dashboard: RED paneli (consumer lag ve saga panelleri Aşama 6'da eklenir)
- [ ] Loki structured logging — standart format (Aşama 1'de tanımlanan)
- [ ] Alert kuralları: error rate > %1, p99 > 500ms, consumer lag > 1000

### Aşama 6 — Sipariş, Stok ve Saga
- [ ] Docker Compose'a **RabbitMQ** ekle (`P0B`)
- [ ] Kalan servis boilerplate'leri: order, inventory, notification (`P0B`)

**Order & Inventory + Message Queue Semantics** (`P7`)
- [ ] order-service: sipariş oluştur
- [ ] inventory-service: stok yönetimi
- [ ] Kafka consumer kurulumu
- [ ] order.created → inventory rezervasyon akışı
- [ ] Consumer group yapılandırması
- [ ] **At-least-once delivery**: consumer idempotent olmalı, aynı mesaj 2 kez gelebilir
- [ ] **Exactly-once**: Kafka transactions + idempotent producer
- [ ] **Ordering guarantee**: aynı key → aynı partition → sıra korunur
- [ ] **Poison Message**: parse edilemeyen mesaj consumer'ı durdurur — nasıl handle edilir
- [ ] **Retry Topic**: başarısız mesaj → retry.topic.1 → retry.topic.2 → DLQ
- [ ] **Dead Letter Topic**: tüm retry'lar başarısız → DLT'ye düşer, alert tetiklenir
- [ ] **Consumer Lag monitoring**: Grafana'da consumer lag dashboard'u

**Saga Pattern** (`P8`)
- [ ] Choreography saga: event chain ile akış
- [ ] Orchestration saga: order-service merkezi koordinatör
- [ ] Compensating transaction: her adımın geri alımı
- [ ] Saga state tablosu (DB'de adım takibi)
- [ ] Dead Letter Queue (başarısız saga adımları)
- [ ] Grafana: saga başarı/başarısızlık oranı paneli (`P11`)

**Reliability** (`P9`)
- [ ] Circuit Breaker (inter-service HTTP calls)
- [ ] Graceful shutdown (SIGTERM handler)

**Distributed Systems — Teori** (`P10`)
- [ ] **CAP theorem**: Consistency, Availability, Partition Tolerance — ikisi seçilir
- [ ] **CP vs AP**: PostgreSQL CP, Kafka AP — projede nerede hangi model
- [ ] **Eventual consistency**: wallet balance nihai tutarlılığa ne zaman ulaşır
- [ ] **Clock skew**: distributed sistemde timestamp'e neden güvenilmez
- [ ] **Split brain**: leader election, Redis Sentinel, hangi node doğru kabul edilir
- [ ] Her servisin CAP konumunu dokümante et — bilinçli tercih

**Test** (`P12`)
- [ ] E2E: tam sipariş akışı (başarılı + başarısız senaryolar)
- [ ] **Chaos test**: dependency'yi öldür, circuit breaker devreye giriyor mu

### Aşama 7 — Production'a Çıkış
**DevOps** (`P13`)
- [ ] Her servis için Dockerfile (multi-stage build)
- [ ] Kubernetes manifests: Deployment, Service, ConfigMap, Secret
- [ ] Ingress (api-gateway)
- [ ] GitHub Actions: lint → test → build → push
- [ ] Horizontal Pod Autoscaler (HPA)
- [ ] **Rolling Update**: sıfır downtime ile yeni version deploy
- [ ] **Blue-Green Deployment**: iki environment, traffic switch ile geçiş
- [ ] **Canary Deployment**: %10 trafiği yeni versiona yönlendir, metrik izle
- [ ] **Rollback**: canary kötüye giderse otomatik geri al
- [ ] **Readiness Probe**: pod hazır değilse traffic gönderme
- [ ] **Liveness Probe**: pod donmuşsa restart et

**Güvenlik denetimi** (`P1.5`)
- [ ] **XSS**: input sanitization, output encoding
- [ ] **CSRF**: double-submit cookie veya CSRF token (stateful endpoint'ler için)
- [ ] **OWASP Top 10** checklist: her madde için projede karşılığı nedir gözden geçir
- [ ] Security test: OWASP ZAP ile basit tarama

**(Opsiyonel) İleri Konular** (`P14`)
- [ ] CQRS: read/write model ayrımı
- [ ] Event Sourcing: state yerine event'lerden rebuild
- [ ] gRPC (HTTP yerine inter-service)
- [ ] Service Mesh (Istio)

### Her Aşamada (Sürekli)
- Unit: business logic (Jest, mock'suz mümkün olduğunca) (`P12`)
- Integration: gerçek DB + Redis (Testcontainers), Aşama 3'ten itibaren (`P12`)
- Yeni endpoint'lerin OpenAPI dokümanı
- Aşama sonunda sistemi ayağa kaldırıp uçtan uca dene

---

## Klasör Yapısı (Hedef)

```
paymesh/
├── PLAN.md
├── docker-compose.yml
├── k8s/
│   ├── api-gateway/
│   ├── user-service/
│   └── ...
├── services/
│   ├── api-gateway/
│   ├── user-service/
│   ├── wallet-service/
│   ├── payment-service/
│   ├── order-service/
│   ├── inventory-service/
│   └── notification-service/
├── packages/
│   ├── shared-types/       ← ortak TypeScript tipleri + standart error format
│   ├── logger/             ← structured logging (JSON), standart log formatı
│   ├── config/             ← typed config, .env validation (zod), env ayrımı
│   ├── tracing/            ← OpenTelemetry setup
│   └── http-middleware/    ← correlation ID, error handler, versioning
└── infra/
    ├── grafana/
    ├── prometheus/
    └── loki/
```

---

## Öğrenme Sırası (Öncelik)

1. **PostgreSQL schema tasarımı** — ledger, wallet, order tabloları + index + constraint
2. **JWT auth + güvenlik** — access/refresh token döngüsü, rotation, OWASP
3. **REST API design** — pagination, filtering, resource naming, status codes
4. **Double-entry ledger** — fintech'in temeli
5. **Optimistic locking** — race condition neden olur, version column nasıl çalışır
6. **Caching patterns** — Cache Aside, TTL, invalidation
7. **Idempotency** — aynı istek 2 kez gelirse ne olur
8. **Outbox + Polling Publisher** — event kaybolmaması garantisi
9. **Kafka semantics** — at-least-once, exactly-once, poison message, DLQ
10. **Saga pattern** — dağıtık transaction nasıl yönetilir, compensating tx
11. **CAP theorem** — teorik temel, distributed sistemde nerede duruyoruz
12. **RED/USE + p99** — neyi ölçeceğini bilmek kadar kritik
13. **OpenTelemetry** — distributed tracing neden kritik
14. **Kubernetes + deployment stratejileri** — rolling, blue-green, canary

---

## Notlar

- Aşama 1 bitince çalışan bir sistem olmalı (3 servis ayakta, birbirine ulaşıyor)
- Aşama 1'de log formatı ve config yapısı kesinleşmeli — sonradan değiştirmek maliyetli
- Altyapı ihtiyaç anında eklenir: Kafka (Aşama 4), Jaeger/Prometheus/Grafana/Loki (Aşama 5), RabbitMQ (Aşama 6)
- Her aşama sonunda sistemi ayağa kaldırıp test et
- Redis lock: cross-service senaryolar için rezerve, wallet'ta kullanma
- CQRS, Event Sourcing, gRPC: Aşama 7'de opsiyonel, önce temeli sağlam kur
- Gerçek para işlemi yok, simülasyon
- Distributed Systems teorisi (Aşama 6) kod içermez — mimari kararları bilinçli almak için

---

*Şu an: Aşama 1 — ortak HTTP katmanı (http-middleware) + servislerin birbirine ulaşması*
