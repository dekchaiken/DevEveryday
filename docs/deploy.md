# ตั้งค่า Vercel ตั้งแต่ศูนย์ (บัญชีใหม่ + โดเมน dev-everyday.space)

ทำตามลำดับนี้ได้เลย ข้ามข้อไม่ได้เพราะบางข้อต้องใช้ค่าจากข้อก่อนหน้า
ทั้งหมดใช้เวลาประมาณ 30–40 นาที

> **กฎเหล็กสองข้อ**
> 1. ค่าลับทุกตัวใส่ที่ Vercel → Settings → Environment Variables เท่านั้น ห้ามใส่ในโค้ด ห้าม commit ห้ามส่งให้ใครในแชท
> 2. ทุกครั้งที่เพิ่มหรือแก้ตัวแปร **ต้อง Redeploy หนึ่งครั้ง** ค่าถึงจะมีผล (Deployments → จุดสามจุดของอันล่าสุด → Redeploy)

---

## สรุปก่อน: ทั้งหมดมีกี่ตัว

| # | ตัวแปร | จำเป็น | ได้มาจาก |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_SITE_URL` | ต้องมี | พิมพ์เอง |
| 2 | `ADMIN_PASSWORD` | ต้องมี | ตั้งเอง |
| 3 | `ADMIN_SESSION_SECRET` | ต้องมี | สุ่มด้วยคำสั่ง |
| 4 | `UPSTASH_REDIS_REST_URL` | ต้องมี | Upstash |
| 5 | `UPSTASH_REDIS_REST_TOKEN` | ต้องมี | Upstash |
| 6 | `STRIPE_SECRET_KEY` | ถ้ารับเงิน | Stripe |
| 7 | `STRIPE_WEBHOOK_SECRET` | ถ้ารับเงิน | Stripe |
| 8 | `XMAS_ALERT_WEBHOOK_URL` | ควรมี | Discord |
| 9 | `GITHUB_TOKEN` | ถ้าใช้หลังบ้านเว็บเอเจนซี | GitHub |
| 10 | `GITHUB_REPO` | คู่กับข้อ 9 | พิมพ์เอง |
| 11 | `GITHUB_BRANCH` | คู่กับข้อ 9 | พิมพ์เอง |

**ไม่ต้องใส่แล้ว** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PAYNOI_API_KEY`,
`PAYNOI_ACCOUNT`, `XMAS_PROMPTPAY_ID`

> **สำคัญที่สุดในหน้านี้** ถ้าจะใช้ Upstash **ห้ามใส่ Supabase เด็ดขาด**
> เพราะ `lib/redis.ts` เช็ก Supabase ก่อน ถ้าเจอจะใช้ Supabase ทันที
> แม้จะตั้ง Upstash ไว้ด้วยก็ตาม ข้อมูลจะไปอยู่คนละที่โดยไม่มีใครเตือน

---

## ขั้นที่ 0 — เชื่อมโปรเจกต์กับ GitHub เดิม

1. เข้า vercel.com ด้วยบัญชีใหม่ → **Add New** → **Project**
2. กด **Import Git Repository** แล้วเลือก `dekchaiken/DevEveryday`
   ถ้าไม่เห็น repo ให้กด **Adjust GitHub App Permissions** แล้วให้สิทธิ์ repo นี้กับบัญชีใหม่
3. Framework Preset จะขึ้น **Next.js** เอง ไม่ต้องแก้อะไร
4. **ยังไม่ต้องกด Deploy** ใส่ตัวแปรให้ครบก่อนตามขั้นถัดไป (กด Deploy ไปเลยก็ได้ เดี๋ยวค่อย Redeploy)

---

## ขั้นที่ 1 — `NEXT_PUBLIC_SITE_URL`

ใช้ประกอบลิงก์แชร์ รูปพรีวิวตอนแชร์ และแผนผังเว็บ

```
NEXT_PUBLIC_SITE_URL = https://dev-everyday.space
```

ห้ามมี `/` ปิดท้าย · เลือก Environment เป็น **All Environments**

**ผูกโดเมนด้วย** Vercel → Settings → **Domains** → Add → พิมพ์ `dev-everyday.space`
แล้วทำตามที่ Vercel บอกที่หน้าจัดการโดเมนของผู้ให้บริการที่ซื้อมา (ปกติคือชี้ A record
มาที่ IP ของ Vercel หรือ CNAME มาที่ `cname.vercel-dns.com`) รอ DNS ประมาณ 5–60 นาที

---

## ขั้นที่ 2 — `ADMIN_PASSWORD` และ `ADMIN_SESSION_SECRET`

สองตัวนี้คือกุญแจหลังบ้าน ใครได้ไปเข้าหลังบ้านได้ทันที

**`ADMIN_PASSWORD`** ตั้งเอง ยาวอย่างน้อย 16 ตัว ผสมตัวเลขและสัญลักษณ์
อย่าใช้รหัสเดียวกับที่ใช้ที่อื่น

**`ADMIN_SESSION_SECRET`** ใช้เซ็นคุกกี้เซสชัน ต้องสุ่ม ห้ามตั้งเอง
เปิด Terminal แล้วรัน

```bash
openssl rand -base64 32
```

ได้ข้อความยาว ๆ มา คัดลอกทั้งบรรทัดไปใส่

> ถ้าเปลี่ยนค่านี้ทีหลัง คนที่ล็อกอินค้างไว้จะหลุดทันทีทุกเครื่อง ซึ่งเป็นเรื่องดีเวลารหัสหลุด

---

## ขั้นที่ 3 — Upstash (ฐานข้อมูล) ⭐ ขาดไม่ได้

ถ้าไม่ตั้ง เว็บยังเปิดได้แต่ข้อมูลจะอยู่แค่ในหน่วยความจำ **หายทุกครั้งที่เซิร์ฟเวอร์รีสตาร์ต**
คำอวยพร ตุ๊กตา การ์ด คำสั่งซื้อ หายหมด

### วิธีที่ 1 — ผ่าน Vercel (ง่ายกว่า ตัวแปรใส่ให้เอง)

1. ในโปรเจกต์ Vercel → แท็บ **Storage** → **Create Database** → เลือก **Upstash for Redis**
2. ตั้งชื่อ เลือก region **Singapore (ap-southeast-1)** เพราะผู้เล่นอยู่ไทย
   (region เปลี่ยนทีหลังไม่ได้)
3. กด Create แล้วเลือก **Connect to Project** → ติ๊ก Production (และ Preview ถ้าต้องการ)
4. Vercel จะใส่ตัวแปรให้เองชื่อ `UPSTASH_REDIS_KV_REST_API_URL` และ `UPSTASH_REDIS_KV_REST_API_TOKEN`
   **โค้ดเรารับชื่อนี้อยู่แล้ว ไม่ต้องเปลี่ยนชื่อ**

### วิธีที่ 2 — สมัคร Upstash เองแล้วคัดลอกค่ามาใส่

1. สมัครที่ [console.upstash.com](https://console.upstash.com) (ฟรี)
2. **Create Database** → ตั้งชื่อ → Type เลือก **Regional** → Region เลือก **Singapore**
3. เข้าไปในฐานข้อมูลที่สร้าง เลื่อนหาส่วน **Connect** แล้วเลือกแท็บ **REST**
4. จะเห็นสองค่า กดปุ่มคัดลอกทีละอัน

   | ในหน้า Upstash | เอาไปใส่ที่ Vercel ชื่อ |
   |---|---|
   | `UPSTASH_REDIS_REST_URL` | `UPSTASH_REDIS_REST_URL` |
   | `UPSTASH_REDIS_REST_TOKEN` | `UPSTASH_REDIS_REST_TOKEN` |

   URL หน้าตาประมาณ `https://xxxx-xxxxx-12345.upstash.io`
   Token เป็นข้อความยาวมาก

> **อย่าหยิบ Read-Only token** มาใส่ เพราะเขียนข้อมูลไม่ได้ ในหน้า Connect มีสวิตช์
> **Read-Only Token** อยู่ ถ้าเผลอเปิดไว้จะได้ token ผิดตัว

### เช็กว่าได้แล้ว

Redeploy → เข้า `https://dev-everyday.space/admin/christmas` → การ์ด **การเชื่อมต่อ**
ป้าย **ฐานข้อมูลถาวร** ต้องเป็นสีเขียวและขึ้นว่า "เชื่อมต่อแล้ว"

---

## ขั้นที่ 4 — Stripe (รับเงิน)

ขั้นตอนละเอียดพร้อมปุ่มคัดลอกอยู่ในหน้าแอดมินแล้ว (ตั้งค่า → การ์ด **ตั้งค่า Stripe**)
สรุปที่นี่อีกรอบ

### 4.1 สมัครและเปิดโหมดทดสอบ

1. สมัครที่ [dashboard.stripe.com/register](https://dashboard.stripe.com/register)
2. เปิดสวิตช์ **Test mode** มุมขวาบน (ตอนนี้เงินยังไม่ออกจริง)
3. ไปที่ **Settings → Payment methods** เปิดทั้ง **Card** และ **PromptPay**

### 4.2 เอาคีย์ลับมา → `STRIPE_SECRET_KEY`

**Developers → API keys** → ที่แถว **Secret key** กด **Reveal test key** → คัดลอก
ค่าขึ้นต้นด้วย `sk_test_`

### 4.3 ตั้ง webhook → `STRIPE_WEBHOOK_SECRET`

1. **Developers → Webhooks** → **Add endpoint**
2. Endpoint URL ใส่

   ```
   https://dev-everyday.space/api/christmas/webhook/stripe
   ```

3. Select events ติ๊ก 5 ตัวนี้

   ```
   checkout.session.completed
   checkout.session.async_payment_succeeded
   checkout.session.async_payment_failed
   checkout.session.expired
   charge.refunded
   ```

4. กดสร้าง แล้วในหน้า endpoint นั้นจะมี **Signing secret** กด Reveal → คัดลอก
   ค่าขึ้นต้นด้วย `whsec_`

> `whsec_` ของโหมดทดสอบกับโหมดจริงเป็นคนละค่า ตอนสลับไปรับเงินจริง
> ต้องสร้าง endpoint ใหม่ในโหมดจริงแล้วเอาค่าใหม่มาใส่

### 4.4 เปิดใช้และทดสอบ

1. Redeploy
2. หลังบ้าน → ตั้งค่า → กด **ทดสอบการเชื่อม Stripe** ต้องขึ้นว่าสำเร็จ
3. เลือก **วิธีชำระ = Stripe Checkout** → ติ๊ก **เปิดรับการสนับสนุน** → บันทึก
4. ลองจ่ายด้วยบัตรทดสอบ `4242 4242 4242 4242` วันหมดอายุอนาคต CVC อะไรก็ได้
5. รายการต้องเปลี่ยนเป็น **จ่ายแล้ว** เองในหน้าคำสั่งซื้อ

### 4.5 ก่อนเปิดรับเงินจริง

ลองให้ครบสี่ข้อนี้ในโหมดทดสอบก่อน (รันอัตโนมัติได้ด้วย `node scripts/stripe-check.mjs`)

1. เปิดลิงก์หน้าจ่ายสำเร็จเองโดยไม่จ่าย → ต้องไม่ได้ของ
2. ยิงเว็บฮุกปลอม → ต้องได้ 400
3. ส่งเหตุการณ์เดิมซ้ำ → ต้องได้ของครั้งเดียว
4. กดคืนเงินใน Dashboard → รายการต้องเป็น "คืนเงินแล้ว" และของต้องหายจากลาน

ผ่านครบแล้วค่อยปิด Test mode แล้วเอาคีย์ `sk_live_` กับ `whsec_` ของโหมดจริงมาใส่แทน

---

## ขั้นที่ 5 — Discord (แจ้งเตือน) → `XMAS_ALERT_WEBHOOK_URL`

1. เปิด Discord → คลิกขวาที่ห้องที่อยากให้แจ้งเตือน → **Edit Channel**
2. **Integrations** → **Webhooks** → **New Webhook**
3. ตั้งชื่อ (เช่น "แจ้งเตือนคริสต์มาส") → **Copy Webhook URL**
4. เอามาใส่เป็น `XMAS_ALERT_WEBHOOK_URL`
5. Redeploy แล้วหลังบ้าน → ตั้งค่า → กด **ส่งข้อความทดสอบเข้า Discord**

จะได้แจ้งเตือนเมื่อ มีคำสั่งซื้อใหม่ · จ่ายเงินสำเร็จ · มีการคืนเงิน
(ใช้กับ Slack ได้ด้วยโดยไม่ต้องแก้อะไร)

---

## ขั้นที่ 6 — GitHub (เฉพาะถ้ายังใช้หลังบ้านเว็บเอเจนซี)

สามตัวนี้ **ไม่เกี่ยวกับเว็บคริสต์มาสเลย** ใช้ให้หน้า `/admin` แก้เนื้อหาเว็บเอเจนซี
และ `/admin/shop` แก้สินค้า แล้วเซฟกลับเข้า git (ไฟล์ `content/site.json`, `content/shop.json`)

**ถ้าไม่ใช้สองหน้านั้นแล้ว ข้ามข้อนี้ไปได้เลย**

1. GitHub → รูปโปรไฟล์ → **Settings** → **Developer settings**
   → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**
2. Repository access เลือก **Only select repositories** → `dekchaiken/DevEveryday`
3. Permissions → **Repository permissions** → **Contents** ตั้งเป็น **Read and write**
   (ตัวอื่นไม่ต้องให้)
4. ตั้งวันหมดอายุ แล้วกด Generate → คัดลอกทันที (ปิดหน้าแล้วดูไม่ได้อีก)
5. ใส่สามตัว

   ```
   GITHUB_TOKEN  = ค่าที่คัดลอกมา
   GITHUB_REPO   = dekchaiken/DevEveryday
   GITHUB_BRANCH = main
   ```

---

## ขั้นที่ 7 — ตรวจทั้งหมดก่อนเปิดจริง

Redeploy แล้วเข้า `https://dev-everyday.space/admin/christmas` → การ์ด **การเชื่อมต่อ**

| ป้าย | ต้องเป็น |
|---|---|
| ฐานข้อมูลถาวร | เขียว · "เชื่อมต่อแล้ว" |
| Stripe | เขียว · บอกว่าโหมดทดสอบหรือโหมดจริง |
| แจ้งเตือน Webhook | เขียว |
| PromptPay / Omise / paynoi | แดงได้ ไม่ได้ใช้แล้ว |

แล้วลองใช้งานจริงหนึ่งรอบ: แขวนคำอวยพร → รีเฟรช → ต้องยังอยู่ (ถ้าหาย แปลว่าฐานข้อมูลยังไม่ติด)

---

## เผลอทำคีย์หลุดทำยังไง

| คีย์ | วิธีเพิกถอน |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys → **Roll key** |
| `STRIPE_WEBHOOK_SECRET` | ลบ endpoint เดิมแล้วสร้างใหม่ |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash → ฐานข้อมูล → **Reset Token** |
| `GITHUB_TOKEN` | GitHub → Settings → Developer settings → **Revoke** |
| `ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` | เปลี่ยนค่าใหม่แล้ว Redeploy คนที่ค้างอยู่หลุดทันที |

ทำแล้วอย่าลืมใส่ค่าใหม่ใน Vercel แล้ว Redeploy
