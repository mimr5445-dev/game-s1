# ستوديو ٠٤

استوديو أفلام ثلاثي الأبعاد يعمل في المتصفح، بواجهة عربية. تختار المكان والممثلين، وتوجّه الحركة والكاميرا والإضاءة والحوار على خط زمني، ثم تصدّر فيديو إطاراً بإطار.

## التشغيل

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # ينتج dist/
npm run preview    # يعرض نسخة الإنتاج
```

يحتاج إلى WebGL 2. تصدير الفيديو يحتاج إلى متصفح يدعم WebCodecs: Chrome أو Edge أو Safari حديث.

## تطبيق أندرويد

`node android/build.mjs` ينتج `release/studio04.apk`: التطبيق كاملاً بكل الشخصيات والحركات والأماكن داخله. لا يطلب إذن الإنترنت. يحتاج إلى أندرويد 8 أو أحدث، وإلى Android System WebView محدّث (107 فما فوق).

- يحتاج البناء إلى Java وPython 3 وحزمة Android SDK (`ANDROID_HOME`) وملفات مصرّف Kotlin (`KOTLIN_CP`). تفاصيل المتغيرات في أول `android/build.mjs`.
- أول بناء ينشئ مفتاح التوقيع `android/studio.keystore` وكلمة مروره `android/studio.keystore.pass`. **احتفظ بنسخة منهما**: لا يقبل الهاتف تحديث التطبيق إلا بالمفتاح نفسه، وGit يتجاهلهما عمداً.
- ارفع `version` في `package.json` قبل كل إصدار.
- `android/src/` غلاف التطبيق: عرض الملفات من داخل APK، والحفظ في المعرض والتنزيلات، والمشاركة، والميكروفون، وزر الرجوع. يقابله في الواجهة `src/device.js`.

## التحميل المسبق

`src/preload.js` يجهّز الحركات والمظلِّلات وأول الشخصيات في الذاكرة أثناء عرض الصفحة الأولى. في المتصفح يحفظ أيضاً ملفات الشخصيات والحركات والأغراض على الجهاز (`public/sw.js`)، ويعيد تنزيل ما تغيّر فقط. عدد الشخصيات الجاهزة وحجم صورها يتبعان ذاكرة الجهاز (`tier` في `src/device.js`)، ودقة المعاينة تنخفض أثناء التشغيل إذا لم يلحق الهاتف وتعود كاملة عند التوقف. التصدير لا يتأثر بذلك.

## المحتوى

| | العدد | المصدر |
|---|---|---|
| شخصيات بشرية بهيكل كامل وأصابع وتعبيرات وجه | 22 | Microsoft Rocketbox (MIT) |
| حركات | 187 | Rocketbox (MIT) وMesh2Motion (CC0) |
| مدينة ثلاثية الأبعاد: نهار، غروب، ليل | 1 | Amazon Lumberyard Bistro (CC BY 4.0) |
| مواقع مصوّرة 360 وديكورات داخلية واستوديو | 15 | Poly Haven (CC0) |
| أثاث وأغراض | 37 | Poly Haven (CC0) |

التفاصيل والرخص في `public/assets/CREDITS.txt`. رخصة المدينة تشترط ذكر المصدر عند النشر.

## ما الذي يمكنك فعله

- **الممثل:** مسار مشي بنقاط على الأرض، حركات متتابعة ومتداخلة، حركة للجزء العلوي فقط، نظرة إلى شخص أو كاميرا، مدّ اليد إلى هدف، تعبير وجه، وحوار بتحريك شفاه (من النص أو من تسجيل صوتي).
- **العظام:** انقر أي مفصل ودوّره، أو اسحب اليد والقدم فيتبعها الذراع والساق. تُحفظ الوضعية كمفتاح زمني فوق الحركة.
- **الفيزياء:** ضربة على جزء محدد من الجسم فيسقط بمفاصل محدودة وأوزان، وأغراض تسقط وتُرمى وتصطدم. تُحسب مرة واحدة، فالنتيجة ثابتة في كل إعادة وفي التصدير.
- **الكاميرا:** بعد بؤري وفتحة وتركيز بمقاييس حقيقية، مفاتيح حركة، تتبع، اهتزاز يد، ولقطات جاهزة تُبنى حول الممثلين.
- **الصورة:** شمس وإضاءة مضافة، تصحيح ألوان، أشرطة سينمائية، عناوين وترجمة.
- **مختبر الشخصيات:** جرّب كل حركة على أي شخصية، أظهر العظام، ادفع الجسم، واختبر الوجه.

## استيراد ملفاتك

| النوع | الصيغ |
|---|---|
| شخصية بهيكل عظمي | GLB، FBX، VRM (تُعرف أسماء Mixamo وUnreal وBiped وVRM وRigify تلقائياً، ويمكن ربط غيرها يدوياً) |
| حركة | FBX، GLB، BVH، وتُنقل إلى أي شخصية |
| مكان | GLB، FBX، OBJ، أو بانوراما 360 بصيغة HDR/JPG |
| غرض | GLB، FBX، OBJ |
| صوت | أي صيغة يشغّلها المتصفح |

الأفلام والملفات المستوردة محفوظة في المتصفح نفسه (IndexedDB). زر «احفظ ملف المشروع» ينتج ملف `.film` واحداً يضم المشاهد وما استوردته لنقله إلى جهاز آخر.

## بنية الكود

- `src/engine/`: المحرك. `scene.js` يشغّل وثيقة المشهد عند أي لحظة، `rig.js` يتعرّف على العظام، `clips.js` ينقل الحركات، `actor.js` يحرّك الممثل، `physics.js`، `post.js`، `exporter.js`، و`catalog.js` فهرس المحتوى.
- `src/ui/`: الواجهة. `editor.js` المحرر، `lab.js` المختبر، `templates.js` المشاهد الجاهزة.
- `src/store.js`: الحفظ والتراجع.

لإضافة شخصية دائمة إلى المكتبة: ضع ملف GLB في `public/assets/characters` وأضف سطراً إلى `CHARACTERS` في `catalog.js`، وصورة مربعة في `public/assets/thumbs`.

الاستوديو القديم باقٍ في `/classic.html`.

## Versions and small updates

The installed app keeps its characters and places. A new version is a small package (about 0.4 MB) that Android adds to the installed app as a split; its files are read before the app's own.

1. Raise `version` in `package.json` and describe it in `updates/notes.json`.
2. Run `node android/update.mjs` (same tools and the same signing key as `android/build.mjs`). It writes
   - `updates/<version>.apk`: only the files that differ from the full app (`android/base.json`),
   - `updates/index.json`: the list of versions,
   - `release/studio04-<version>.apk`: the updater app with that version inside.
3. Push. The updater on the phone lists the new version by itself, and can go back to an older one or to the original.

`android/build.mjs` builds the full app and is needed only for a new base, for example when `MainActivity.kt` or `Phone.kt` changes. It also resets `android/base.json`, so older updates no longer fit that app.
