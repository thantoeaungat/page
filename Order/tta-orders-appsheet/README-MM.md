# TTA Order Management + AppSheet API Integration

ဒီ package က ပေးထားတဲ့ HTML Order Management Website ကို မူလ UI/feature များ (Admin login, Add/Edit/Delete, search, status filter, dashboard counters, pagination, voucher upload, desktop table/mobile cards) မပျက်စေဘဲ Apps Script middleware ကတစ်ဆင့် AppSheet REST API သို့ ချိတ်ဆက်ရန် ဖြစ်သည်။

## အရေးကြီးသော License သတ်မှတ်ချက်

Google ရဲ့ လက်ရှိ AppSheet REST API documentation အရ cloud service မှ AppSheet API ကို invoke လုပ်ခြင်းသည် **AppSheet Enterprise plans only** ဖြစ်သည်။ AppSheet API ကို အသုံးပြုနိုင်သော plan မရှိပါက ဤ AppSheet-API integration သည် မအလုပ်လုပ်နိုင်ပါ။ Official docs: https://support.google.com/appsheet/answer/10105398

## 1. AppSheet ပြင်ဆင်ခြင်း

1. AppSheet တွင် Google Sheets ရှိ `Orders` table ကို data source အဖြစ်ထည့်ပါ။
2. Column များကို အောက်ပါအတိုင်း တိတိကျကျ သတ်မှတ်ပါ။
3. `rowId` ကို **Key** column လုပ်ပါ။ Type = Text, Required = ON, Editable = ON.
4. `date` = Date (သို့) Text, `name`/`phone`/`address`/`username`/`status`/`courier` = Text, `voucherLink` = URL (သို့) Text.
5. AppSheet Editor > Settings > Integrations > IN: from cloud services to your app မှ API Enable လုပ်ပြီး Application Access Key ဖန်တီးပါ။ Save လုပ်ပါ။
6. AppSheet API က Enterprise plan လိုအပ်သည်။

### Required Sheet headers

`rowId | date | name | phone | address | username | status | courier | voucherLink`

Header အမည်တွေက case-sensitive အနေဖြင့် ကိုက်ညီရပါမည်။ လက်ရှိ Website source က အသုံးပြုနေသော field name များကိုပဲ သုံးထားသည်။

## 2. Apps Script Backend တပ်ဆင်ခြင်း

1. https://script.google.com/ သို့ဝင်ပြီး New project ဖွင့်ပါ။
2. `Code.gs` ထဲက code ကို ကူးထည့်ပါ။
3. Project Settings > Script Properties တွင် အောက်ပါ properties ထည့်ပါ။

| Property | Value |
|---|---|
| `APPSHEET_APP_ID` | AppSheet app ID |
| `APPSHEET_ACCESS_KEY` | Application Access Key |
| `APPSHEET_TABLE_NAME` | `Orders` (သို့) AppSheet Data > Tables ထဲက အမှန်တကယ် Table name |
| `ADMIN_USERNAME` | သင်ရွေးချယ်မည့် Admin username |
| `ADMIN_PASSWORD_HASH` | အောက်ပါနည်းအတိုင်း SHA-256 hash |
| `VOUCHER_FOLDER_ID` | (Optional) Google Drive voucher folder ID |

### Admin password hash ထုတ်ရန်

အောက်ပါ ယာယီ function ကို `Code.gs` အဆုံးတွင် ထည့်ပြီး `makeMyPasswordHash` ကို Run လုပ်ပါ။ Execution log ထဲက hash ကို `ADMIN_PASSWORD_HASH` Script Property ထဲထည့်ပါ။ Password အစစ်ကို HTML ထဲ မထည့်ပါနှင့်။

ဥပမာ ယာယီ Run function:

```javascript
function makeMyPasswordHash() {
  hashPasswordForSetup('REPLACE_WITH_A_STRONG_PASSWORD');
}
```

Hash ထုတ်ပြီးလျှင် ဒီ ယာယီ function ကို ဖျက်ပါ။

4. Apps Script > Deploy > New deployment > Web app.
5. Execute as: **Me**.
6. Who has access: **Anyone** (Website endpoint ကို public URL ကနေ ခေါ်ရန်လိုသည်။ Admin token validation က data operations ကိုကာကွယ်သည်။ Organization policy အရ Anyone မရပါက deployment access ကို သင့်လိုအပ်ချက်အလိုက် ပြင်ဆင်ပါ။)
7. Deploy လုပ်ပြီး Web App URL ကို copy ယူပါ။
8. Google Drive / AppSheet ကို ပိုင်ဆိုင်သည့် account နဲ့ပဲ Apps Script ကို deploy လုပ်ပါ။

## 3. Website ပြင်ဆင်ခြင်း

`index.html` ထဲမှာ ဒီလိုင်းကိုရှာပါ။

```javascript
const API_URL = "PASTE_DEPLOYED_APPS_SCRIPT_WEB_APP_URL_HERE";
```

Deploy လုပ်ထားသော Web App URL နဲ့ အစားထိုးပါ။ ဥပမာ `https://script.google.com/macros/s/.../exec`.

ပြီးရင် လက်ရှိ Website ကို မူလ hosting မှာ ပြန်တင်ပါ။

## 4. API လုပ်ဆောင်ချက်များ

- Login: Apps Script က Admin credentials စစ်ပြီး 6-hour session token ထုတ်ပေးသည်။
- List: AppSheet `Find`.
- Create: AppSheet `Add`.
- Update: AppSheet `Edit`.
- Delete: AppSheet `Delete`.
- Voucher: Apps Script က base64 image ကို Google Drive ထဲသိမ်းပြီး `voucherLink` ကို AppSheet row ထဲရေးသည်။

AppSheet API key ကို browser HTML/JavaScript ထဲ မပို့ပါ။ Apps Script Script Properties ထဲတွင်သာ သိမ်းပါ။

## 5. စမ်းသပ်ရန်

1. Apps Script မှ `testAppSheetConnection()` ကို Run လုပ်ပါ။ Authorization ပေးပြီး Execution log စစ်ပါ။
2. Website မှ Admin Login ဝင်ပါ။
3. Order အသစ်တစ်ခုထည့်ပြီး AppSheet app နှင့် Website နှစ်ဖက်စလုံးတွင် record ပေါ်/မပေါ် စစ်ပါ။
4. Edit, Delete, Voucher upload တို့ကို test record နဲ့ စမ်းပါ။
5. AppSheet app ကိုအသုံးပြုသူများက Google Sheets datasource ကို အခြေခံပြီး sync လုပ်နိုင်သည်။ Website မှ API write ပြီးနောက် AppSheet client တွင် Sync လုပ်ပါ။

## လုံခြုံရေး မှတ်ချက်

- ဒီ build က Admin-only website အတွက် server-side login token ထည့်ထားသည်။ Session သည် 6 နာရီအတွင်း သက်တမ်းကုန်သည်။
- `Anyone` Web App deployment သည် endpoint ကို အများမြင်နိုင်စေသည်။ AppSheet API key ကိုတော့ server-side တွင်ပဲ ထားပြီး token မရှိဘဲ data action မလုပ်နိုင်အောင် ကာကွယ်ထားသည်။
- Voucher files ကို default အနေဖြင့် public မလုပ်ပါ။ Admin/AppSheet အသုံးပြုမည့် Google account များတွင် Drive access ရှိရန်လိုသည်။
- `rowId` ကို AppSheet Key အဖြစ်သတ်မှတ်ပါ။ ရှိပြီးသား Sheet records တွင် `rowId` မရှိပါက unique value များ ဖြည့်ပြီးမှ AppSheet API စမ်းပါ။
- Website ထဲရှိ `API_URL` ကို deploy URL ဖြင့် အစားထိုးပြီးမှ အသုံးပြုနိုင်သည်။ App ID, access key, table name, admin credentials များမရသေးသဖြင့် package ကို အသုံးပြုသူ၏ AppSheet account ပေါ်တွင် live ချိတ်ဆက်ပြီးသားဟု မယူဆပါနှင့်။
