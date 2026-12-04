# StarMeet — Custom Jitsi Meet Installer & CLI

نصب‌کننده خودکار و قابل سفارشی‌سازی **Jitsi Meet** برای ریپازیتوری [`github.com/arimakomi/starmeet`](https://github.com/arimakomi/starmeet).

در مراحل نصب، اسکریپت به صورت تعاملی **نام میت**، **آدرس یا فایل لوگو**، **رنگ اصلی برند**، **دامنه/IP** و **پورت‌های دلخواه** را دریافت می‌کند، ابعاد لوگو را به صورت خودکار در ۶ سایز استاندارد Jitsi اصلاح می‌کند و دستور مدیریتی `starmeet` را روی سیستم نصب می‌کند.

---

## نصب سریع با یک دستور (Quick Install)

```bash
curl -fsSL https://raw.githubusercontent.com/arimakomi/starmeet/main/install.sh | sudo bash
```

یا کلون مستقیم ریپازیتوری:

```bash
git clone https://github.com/arimakomi/starmeet.git
cd starmeet
sudo bash install.sh
```

---

## تنظیمات فعلی این نسخه

| پارامتر | مقدار پیش‌فرض |
| :--- | :--- |
| **نام سرویس (Meet Name)** | `StarMeet` |
| **رنگ اصلی (Primary Color)** | `#2563EB` (dark mode) |
| **دامنه / آدرس سرور** | `meet.example.com` |
| **پورت HTTP** | `8080` |
| **پورت HTTPS** | `8443` |
| **پورت مدیا JVB (UDP)** | `10000` |
| **احراز هویت میزبان (Prosody Auth)** | فعال |
| **اتاق انتظار (Lobby)** | فعال |
| **فایروال خودکار UFW** | فعال |

---

## دستورات مدیریت سرویس (`starmeet` CLI)

پس از نصب، از هر مسیر در سرور می‌توانید سرویس را کنترل کنید:

| دستور | عملکرد |
| :--- | :--- |
| `starmeet start` | روشن کردن تمام کانتینرهای Jitsi Meet |
| `starmeet stop` | خاموش کردن امن سرویس‌ها |
| `starmeet restart` | راه‌اندازی مجدد سرویس‌ها |
| `starmeet status` | نمایش وضعیت کانتینرها، آدرس و پورت‌های فعال |
| `starmeet logs [service]` | نمایش لاگ زنده (`web`, `prosody`, `jicofo`, `jvb`) |
| `starmeet rebrand` | تغییر نام میت، لوگو (با ریسایز خودکار) و رنگ اصلی بدون نصب مجدد |
| `starmeet port <http> <https> [udp]` | تغییر پورت‌های اجرا و به‌روزرسانی فایروال |
| `starmeet user add <name>` | ساخت کاربر میزبان (Moderator) برای ساخت اتاق |
| `starmeet user del <name>` | حذف کاربر میزبان |
| `starmeet user list` | مشاهده لیست کاربران میزبان |
| `starmeet backup` | تهیه نسخه پشتیبان فشرده از تنظیمات و برندینگ |
| `starmeet restore <file>` | بازیابی نسخه پشتیبان |
| `starmeet ssl` | صدور یا تمدید گواهی SSL |
| `starmeet doctor` | عیب‌یابی خودکار Docker، پورت‌ها، دیسک و فایل‌ها |
| `starmeet update` | به‌روزرسانی ایمیج‌های Jitsi و ریپازیتوری |
| `starmeet uninstall` | حذف کامل سرویس همراه با امکان بکاپ نهایی |

---

## تنظیم خودکار ابعاد لوگو (`scripts/resize-logo.sh`)

اسکریپت `resize-logo.sh` هر تصویر PNG، SVG، JPG یا WebP را از لینک اینترنتی یا فایل محلی دریافت، حاشیه‌های اضافی را برش (Trim) و با حفظ نسبت تصویر به خروجی‌های زیر تبدیل می‌کند:

- `watermark.png` — `240×80` (شفاف برای داخل جلسه)
- `favicon.ico` — چندسایزه `16×16 / 32×32 / 48×48`
- `apple-touch-icon.png` — `180×180`
- `logo-192.png` و `logo-512.png` — آیکون‌های PWA
- `og-preview.png` — `1200×630` (پیش‌نمایش لینک اشتراک‌گذاری)

---

## انتشار روی گیت‌هاب (`github.com/arimakomi/starmeet`)

```bash
git init
git branch -M main
git add .
git commit -m "Initial release of StarMeet Jitsi Meet installer"
git remote add origin https://github.com/arimakomi/starmeet.git
git push -u origin main
```
