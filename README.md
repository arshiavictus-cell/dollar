# قیمت لحظه‌ای دلار | USD Tracker

یک سایت کامل برای نمایش لحظه‌ای قیمت دلار به تومان با تمام جزئیات، نمودار، و محاسبات خودکار.

## ویژگی‌ها

- **لحظه‌ای**: به‌روزرسانی خودکار هر ۳۰ ثانیه از چندین منبع معتبر
- **چند منبع**: جمع‌آوری قیمت از ۵ منبع مختلف (Open Exchange, Frankfurter, Currency API, TGJU, ExchangeRate API)
- **نمودار**: نمودار قیمت در بازه‌های زمانی مختلف (۱ ساعت، ۶ ساعت، ۲۴ ساعت، ۷ روز، ۳۰ روز)
- **دقت بالا**: نمایش قیمت با ۴ رقم اعشار
- **آمار ۲۴ ساعته**: بالاترین، پایین‌ترین، شروع، درصد تغییر
- **محاسبه‌گر**: تبدیل دلار به تومان، ریال، و سایر ارزها
- **تاریخچه**: جدول کامل تاریخچه قیمت‌ها
- **فارسی RTL**: رابط کاربری کاملاً فارسی با چیدمان راست‌چین
- **طراحی مدرن**: تم تیره با افکت‌های شیشه‌ای و انیمیشن‌های نرم

## نصب محلی

```bash
npm install
npm start
```

سپس مرورگر را روی `http://localhost:3000` باز کنید.

## دیپلوی در Railway

### روش ۱: از طریق GitHub (توصیه‌شده)

۱. این پروژه را در یک repository در GitHub آپلود کنید
۲. به [railway.app](https://railway.app) بروید و وارد شوید
۳. روی **"New Project"** کلیک کنید
۴. **"Deploy from GitHub repo"** را انتخاب کنید
۵. repository خود را انتخاب کنید
۶. Railway به طور خودکار پروژه را build و deploy می‌کند
۷. پس از دیپلوی، روی کارت سرویس کلیک کنید و **"Generate Domain"** را بزنید تا URL عمومی دریافت کنید

### روش ۲: از طریق Railway CLI

```bash
# نصب Railway CLI
npm install -g @railway/cli

# لاگین
railway login

# در دایرکتوری پروژه
cd usd-tracker
railway init
railway up
```

### تنظیمات Railway

اگر Railway به طور خودکار نتوانست پروژه را تشخیص دهد:
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Node Version**: 18 یا بالاتر

Railway به طور خودکار پورت را از متغیر `PORT` محیطی می‌خواند.

### متغیرهای محیطی اختیاری

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `PORT` | `3000` | پورت سرور (Railway خودکار تنظیم می‌کند) |
| `POLL_INTERVAL` | `30000` | فاصله زمانی به‌روزرسانی (میلی‌ثانیه) |

## API Endpoints

- `GET /` - رابط کاربری اصلی
- `GET /api/state` - وضعیت فعلی (JSON)
- `GET /api/stream` - جریان لحظه‌ای با Server-Sent Events
- `GET /api/health` - بررسی سلامت سرور

## منابع قیمت

سایت به طور خودکار از این منابع قیمت می‌گیرد:

1. **Open Exchange Rates** - `open.er-api.com`
2. **Frankfurter** (نرخ ECB) - `frankfurter.app`
3. **Currency API** - `currency-api` (fawazahmed0)
4. **TGJU** (بازار آزاد ایران) - `tgju.org`
5. **ExchangeRate API** - `exchangerate-api.com`

اگر یک منبع در دسترس نباشد، سایت از منابع دیگر استفاده می‌کند.

## تکنولوژی‌ها

- **Backend**: Node.js + Express
- **Real-time**: Server-Sent Events (SSE)
- **Frontend**: Vanilla JS + Chart.js
- **فونت**: Vazirmatn (فارسی) + JetBrains Mono (اعداد)

## لایسنس

MIT
