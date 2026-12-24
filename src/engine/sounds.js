// Sounds that ship with the studio: id | Arabic name | group | seconds | loops. Files: public/assets/sounds/<id>.ogg. All CC0; sources in CREDITS.txt.
const T = `city|شارع المدينة|amb|20.0|L
city-far|مدينة من بعيد|amb|18.0|L
street|حركة شارع قريبة|amb|16.0|L
crowd|حشد يصيح|amb|18.0|L
murmur|همهمة ناس في مقهى|amb|10.0|L
birds|عصافير|amb|18.0|L
forest|غابة|amb|20.0|L
night|ليل وصراصير|amb|20.0|L
desert|ريح الصحراء|amb|16.0|L
wind|ريح|amb|20.0|L
eerie-wind|ريح موحشة|amb|20.0|L
rain|مطر|amb|5.46|L
water|ماء جارٍ|amb|5.61|L
drips|قطرات ماء|amb|10.0|L
sea|موج البحر|amb|6.93|L
fire|نار مشتعلة|amb|8.0|L
room|هدوء غرفة|amb|15.31|L
hum|طنين مصابيح|amb|8.0|L
clock|دقات ساعة|amb|3.99|L
ominous|تهديد خفي|amb|20.0|L
eerie|مكان مهجور|amb|20.0|L
war|معركة بعيدة|amb|16.0|L
step-stone-1|خطوة على حجر ١|step|0.34|
step-stone-2|خطوة على حجر ٢|step|0.33|
step-stone-3|خطوة على حجر ٣|step|0.3|
step-stone-4|خطوة على حجر ٤|step|0.29|
step-sand-1|خطوة على رمل ١|step|0.41|
step-sand-2|خطوة على رمل ٢|step|0.38|
step-sand-3|خطوة على رمل ٣|step|0.3|
step-sand-4|خطوة على رمل ٤|step|0.31|
step-wood-1|خطوة على خشب ١|step|0.25|
step-wood-2|خطوة على خشب ٢|step|0.25|
step-wood-3|خطوة على خشب ٣|step|0.25|
step-wood-4|خطوة على خشب ٤|step|0.25|
step-concrete-1|خطوة على إسمنت ١|step|0.1|
step-concrete-2|خطوة على إسمنت ٢|step|0.1|
step-concrete-3|خطوة على إسمنت ٣|step|0.11|
step-concrete-4|خطوة على إسمنت ٤|step|0.11|
step-grass-1|خطوة على عشب ١|step|0.12|
step-grass-2|خطوة على عشب ٢|step|0.13|
step-grass-3|خطوة على عشب ٣|step|0.14|
step-grass-4|خطوة على عشب ٤|step|0.11|
step-carpet-1|خطوة على سجاد ١|step|0.13|
step-carpet-2|خطوة على سجاد ٢|step|0.14|
step-carpet-3|خطوة على سجاد ٣|step|0.07|
door-open|باب يُفتح|fx|0.31|
door-close|باب يُغلق|fx|0.55|
door-slam|باب يُصفق|fx|0.65|
door-creak|صرير باب|fx|0.47|
knock|طرق على الباب|fx|0.51|
glass|زجاج ينكسر|fx|0.75|
wood-break|خشب ينكسر|fx|0.18|
metal|ارتطام معدن|fx|0.27|
crash|سقوط معدن|fx|0.74|
box-fall|سقوط صندوق|fx|0.56|
rocks|تساقط صخور|fx|0.61|
cloth|حفيف قماش|fx|1.55|
paper|قلب ورقة|fx|0.67|
sip|رشفة شراب|fx|2.2|
splash|رذاذ ماء|fx|0.53|
switch|نقرة زر|fx|0.14|
typing|كتابة على لوحة المفاتيح|fx|3.8|
phone-ring|رنين هاتف|fx|2.87|
phone-msg|رسالة هاتف|fx|1.07|
shutter|لقطة كاميرا|fx|0.16|
bell|جرس|fx|1.34|
siren|صفارة إنذار|fx|8.0|
alarm|إنذار متكرر|fx|3.87|
car-start|تشغيل سيارة|fx|1.76|
car-go|سيارة تنطلق|fx|4.19|
horse|خبب حصان|fx|6.0|
dog|كلب ينبح|fx|4.38|
thunder|رعد|fx|3.77|
punch-1|لكمة ١|hit|0.44|
punch-2|لكمة ٢|hit|0.39|
punch-3|لكمة ٣|hit|0.35|
kick|ركلة|hit|0.36|
body-fall|سقوط جسم|hit|0.36|
whoosh-1|هواء ضربة ١|hit|0.28|
whoosh-2|هواء ضربة ٢|hit|0.58|
sword|سيف|hit|0.25|
sword-hit|سيف على معدن|hit|0.59|
gunshot|طلقة مسدس|hit|2.5|
rifle|طلقة بندقية|hit|3.0|
silencer|مسدس بكاتم|hit|0.14|
reload|تلقيم سلاح|hit|0.3|
explosion|انفجار|hit|4.2|
heartbeat|نبض قلب بطيء|human|1.8|L
heartbeat-fast|نبض قلب سريع|human|1.13|L
breath-tired|لهاث تعب|human|3.17|
breath-scared|تنفس خائف|human|8.0|
gasp|شهقة امرأة|human|0.27|
sigh|تنهيدة امرأة|human|0.73|
laugh-f|ضحكة امرأة|human|0.92|
laugh-m|ضحكة|human|0.99|
scream|صرخة|human|1.67|
yell-m|صيحة رجل|human|0.4|
grunt-1|أنين ضربة ١|human|0.65|
grunt-2|أنين ضربة ٢|human|0.41|
cough|سعال|human|0.84|
yawn|تثاؤب|human|1.4|
shh|هس|human|0.34|
sniff|شهيق أنف|human|0.66|
whistle|صفير|human|0.55|
applause|تصفيق جمهور|human|5.83|
clap|تصفيق مجموعة|human|4.61|
boom|ضربة سينمائية|cine|3.74|
boom-deep|دويّ عميق|cine|4.22|
sub-drop|هبوط منخفض|cine|3.87|
rumble|هدير متصاعد|cine|4.51|
riser|تصاعد توتر|cine|5.03|
riser-2|تصاعد قصير|cine|1.94|
rewind|إرجاع الزمن|cine|4.0|
glitch|تشويش شريط|cine|3.0|
whoosh-cut|انتقال سريع|cine|0.42|
sting|لمسة فيبرافون|cine|2.22|
sad-piano|بيانو حزين|music|66.0|L
lonely-piano|بيانو وحدة وغموض|music|53.3|L
emotional|أوركسترا عاطفية|music|66.0|L
hope|أمل بعد العاصفة|music|68.0|L
epic|ملحمي|music|50.41|L
legend|صعود البطل|music|66.0|L
tragic|رثاء ومأساة|music|50.58|L
chase|مطاردة|music|66.0|L
fight|قتال محتدم|music|64.0|L
desert-epic|شرقي صحراوي|music|55.18|L
oriental|تأمل شرقي|music|64.0|L
horror|رعب بطيء|music|46.18|L
night-fear|خوف في شوارع الليل|music|64.0|L
tension|توتر|music|51.0|L
mystery|لغز|music|37.87|L
detective|تحقيق ومكر|music|64.0|L
jazz|جاز ساكسفون|music|60.0|L
comedy|كوميدي|music|60.0|L
happy|مرح أوكوليلي|music|60.0|L
warm-guitar|جيتار دافئ|music|64.0|L`;
export const SOUND_GROUPS = {"amb": "أجواء مكان", "music": "موسيقى", "step": "خطوات", "fx": "أشياء وأبواب", "hit": "قتال وارتطام", "human": "أصوات بشر", "cine": "لمسات سينمائية"};
export const SOUNDS = T.split('\n').map((l) => { const [id, name, cat, dur, f] = l.split('|'); return { id, name, cat, dur: +dur, loop: f === 'L', url: `${import.meta.env.BASE_URL}assets/sounds/${id}.ogg` }; });
export const SOUND = Object.fromEntries(SOUNDS.map((s) => [s.id, s]));
