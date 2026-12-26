// The physics & bones guide: copy it into any AI model, or download it, and the model can
// write enhancement packs (or reason about the engine's physics) precisely.
import { h, put, btn, modal, save, toast } from './dom.js';

export const GUIDE_TEXT = `# دليل تحسين فيزياء الحركة والعظام — الاستوديو
هذا الدليل مكتوب ليُعطى لنموذج ذكاء اصطناعي (أو مطوّر) فيكتب «حزمة فيزياء»:
ملف JavaScript يُستورَد في الاستوديو فيحسّن فيزياء الحركة والعظام والارتطام بلا تعديل كود التطبيق.
كل ما تحتاجه موجود هنا: صيغة الحزمة، الخطافات، واجهة الممثل، ثوابت المحرك الداخلية، وأمثلة كاملة.

## 1) كيف تُستعمَل الحزمة
- يُستورد ملف .js (أو .mjs) من قسم «حزم الفيزياء» في المكتبة (سحب وإفلات أو زر استيراد).
- تُفعَّل/تُعطَّل بلا إعادة تشغيل، وتُحفَظ حالتها على الجهاز. يمكن تفعيل عدة حزم معاً (تُدمَج).
- عند حفظ ملف مشروع (.film) تُضمَّن الحزم المفعّلة داخله، فتبقى النتيجة كما هي على أي جهاز.
- خطأ في الحزمة يوقفها وحدها (لا يكسر المشهد) وتظهر رسالته في وحدة التحكم.

## 2) صيغة الحزمة
الملف يستدعي StudioPhysics.register({...}) مرة واحدة. كل الحقول اختيارية عدا وجود خطاف واحد على الأقل.
\`\`\`js
StudioPhysics.register({
  name: 'حزمتي',              // اسم يظهر في المكتبة
  tunables(actor) { ... },     // ضبط جسم فيزيائي (صلابة/كتلة/نغمة عضلات/حدود مفاصل) — لا تولّد حركة
  pose(actor, t, ctx) { ... }, // طبقة حركة إجرائية بعد المقاطع والنظر والوجه، كل إطار
  contact(info) { ... },       // ملاحظة التصادمات أثناء الحل (لا تعدّل الحركة مباشرة)
  strike(info) { ... },        // تعديل قوة الضربة عند لحظة التلامس الحقيقية
});
\`\`\`
قواعد مهمة: الدوال يجب أن تكون نقية (تقرأ وتكتب في الممثل الممرر فقط)، بلا DOM ولا timers،
وتُستدعى آلاف المرات أثناء الخَبز (bake) فتجنّب الحساب الثقيل. لا تعتمد على ترتيب الاستدعاءات.

## 3) كائن الممثل (الممرر للخطافات)
- actor.doc      وثيقة الممثل (marks, clips, phys, hardness, mass, scale, grabs, strikes...)
- actor.id / actor.name / actor.asset   (asset = معرّف ملف الشخصية)
- actor.roles    أسماء الأدوار العظمية الموجودة في هيكله (انظر القسم 5)
- actor.has(role) / actor.bone(role) / actor.boneName(role)
- actor.world(role)       موضع العظمة عالمياً (Vector3 جديد) — roles|Vector3 اختياري كإخراج
- actor.restPos(role)     موضع العظمة في وضع الراحة
- actor.pos() / actor.yaw()  موضع واتجاه جذر الممثل
- actor.walk()            { speed, weight, moving } حالة المشي الآن (speed بالمتر/ث، 0 عند الوقوف)
- actor.turn(role, axis, angle, w=1)  تدوير عظمة في الفراغ العالمي؛ axis: 'x'|'y'|'z' أو [x,y,z]
- actor.turnQ(role, quat, w=1)
- actor.ik(a, b, c, target, w=1, pole)  IK ثنائي العظمة؛ target: Vector3 أو [x,y,z] أو {x,y,z}
- actor.morph(name, value)  تعيين شكل وجه (morph) بالاسم المُطبَّع مثل 'jawopen'
- actor.ground(x, z, y)   ارتفاع الأرض تحت نقطة
- actor.note(msg)         طباعة في وحدة التحكم بادئة باسم الحزمة
- يُتاح أيضاً THREE كاملة كمعامل ثانٍ لملف الحزمة (THREE.Vector3...).
سياق الخطافات: pose(actor, t, ctx) حيث ctx = { t, dt: 1/60, ground, env }.

## 4) tunables — ضبط الجسم الفيزيائي (تُستدعى مرة لكل ممثل لكل خبز)
تُعيد كائناً بأيّ من المفاتيح التالية (قيم غير موجودة = 1 أو 0):
- hardnessOffset  يُضاف لصلابة الممثل (0..1) قبل منحنى الصلابة: موجب أصلب (ارتداد أعلى واحتكاك أقل)
- massScale       مضاعف الكتلة الكلي (0.1..6)
- toneScale       مضاعف نغمة العضلات (0..3): أقل = سقوط أرخى وأبطأ استرجاع، أعلى = دهشة مشدودة
- jointScale      مضاعف حدود فتح المفاصل (0.2..3): أعلى = مرونة أكبر (مناسب للكرتون)
- radiusScale     مضاعف أنصاف أقطار كبسولات الجسم والتصادم (0.5..2.2)
- frictionScale   مضاعف احتكاك الجسم (0.1..4)
- restitutionScale مضاعف الارتداد (0..5)
مثال: شخصية كرتونية مرنة: { toneScale: 0.55, jointScale: 1.3, hardnessOffset: 0.3, restitutionScale: 1.6 }

## 5) الأدوار العظمية (roles)
الحركات والفيزياء تعمل بالأدوار لا بأسماء العظام الأصلية:
hips, spine, chest, upperChest, neck, head, jaw, shoulderL/R, upperArmL/R, foreArmL/R, handL/R,
thighL/R, calfL/R, footL/R, toeL/R, eyeL/R,
thumb1..3L/R, index1..3L/R, middle1..3L/R, ring1..3L/R, pinky1..3L/R.
تُشتق من أي تسمية (Mixamo، Unreal، Biped، VRM، Rigify...) ويمكن ربطها يدوياً في المختبر.

## 6) contact و strike
- contact(info): تُستدعى أثناء حل التصادم لكل اقتراب بين جسمين (المسافة ≤ مجموع نصفي القطر + 12سم)؛ touch=true عندما يصبح الاقتراب ≤ +2سم (ملامسة فعلية).
  info = { t, a:{id,name,asset}, b:{...}, segA, segB, partA, partB, dist, touch }
  seg/part قيم مثل 'thighR' أو 'head' (part: رجل/ذراع/صدر...). للملاحظة والعدّ والتسجيل فقط.
- strike(info): عند لمس اللكمة/الركلة فعلياً لجسم الضحية أثناء الخبز.
  info = { t, by:{id,name,asset}, to:{...}, part, force, speed }
  أعد { forceScale: رقم } لتضخيم/تخفيف دفعة السقوط (تُدمج بين الحزم بالضرب، المدى 0..4).
  مثال: ضربات الرأس أثقل: return info.part === 'head' ? { forceScale: 1.35 } : null;

## 7) pose — طبقة الحركة الإجرائية (أقوى خطاف)
يعمل بعد المقاطع الأساسية (وقوف/مشي/حركات) وبعد تثبيت القدمين والنظر والإمساك والوجه،
وقبل حفظ الإطار فيزيائياً، فيؤثر في العرض وفي الخبز معاً. استخدمه للحركة الثانوية:
اهتزاز رأس/بطن متأخر، ميلان عند المشي، ارتجاف، توازن كرتوني... بقيم صغيرة ومتزامنة مع walk().
مثال حركة ثانوية:
\`\`\`js
pose(actor, t) {
  const w = actor.walk();
  if (w.speed < 0.2) return;
  const k = Math.min(1, w.speed / 2);
  actor.turn('head', 'x', Math.sin(t * 11) * 0.045 * k);
  actor.turn('chest', 'z', Math.sin(t * 5.5) * 0.05 * k);
}
\`\`\`

## 8) داخل المحرك (لمن يريد تعديل الكود نفسه)
- src/engine/physics.js: الخبز عند 120Hz والتسجيل 60Hz. الجسم المفصلي: كبسولات لكل عظمة
  (جدول PARTS) بمفاصل كروية وحدود فتح، وعضلات PD بنغمة tone تتلاشى أسّياً بعد الضربة.
  الصلابة HARD(h): rest=0.02+h²·0.4 ،fric=0.95−h·0.55 ،mass=0.7+h·0.6.
  حل التصادم solveContacts: مقاطع جسم (SEGS) تُدفع بالعكس خارج الأجسام/الأثاث/الأرض (لا اختراق أبداً)،
  وCCD على كل جسم. الضربات تُحسم عند التلامس الفعلي (resolveStrikes) وتعيد توقيت رد الفعل.
- src/engine/actor.js: تقييم الممثل في أي t: مسار > مقاطع > وضع يدوي > كتابة العظام >
  أصابع > زرع قدمين > نظر > إمساك/وصول > وجه > خطافات الحزم > فيزياء.
- src/engine/clips.js: نقل الحركة retarget بين أي هيكلين بالأدوار مع إعادة حل القدمين.
- src/engine/rig.js: اكتشاف الأدوار من أسماء العظام (roleOf) والأطر التشريحية (canon).
- src/engine/scene.js: مفتاح الكاش يتضمن توقيع الحزم المفعّلة فتُخبز الفيزياء من جديد عند تغييرها.

## 9) استيراد هيكل عظمي وتطبيقه على شخصيات
من قسم «هياكل عظمية» في المكتبة: استورد أي ملف GLB/FBX/VRM فيه هيكل بشري (بمجسّم أو بدونه)،
ثم «تطبيق على شخصية» ← تُنشأ شخصية جديدة في مكتبتك مجسّماتها معاد ربطها بهيكل المستورد:
- مطابقة العظام بالأدوار، ونسب الهيكل تُلائَم أبعادَ الشخصية (المجسّم لا يتغير شكله).
- عظام إضافية (فك jaw، عيون، تويست...) تُحمل كما هي؛ وإن وُجد فك في الهيكل المستورد
  ولم يوجد في الأصل، يأخذ حصّة ناعمة من أوزان الرأس حول موضعه فيتحرك الفم معه.
- العظام الزائدة بلا مقابل في الأصل تبقى بلا أوزان (تظهر في المختبر وتقبل الوضعيات) —
  انقل أوزانها يدوياً لاحقاً في برنامجك ثلاثي الأبعاد إن أردت.
- تُصدَّر النتيجة GLB مستقلة تعمل مع كل الحركات والفيزياء والتعبيرات كأي شخصية مستوردة.

## 10) نصائح جودة
- ابدأ من مختبر الشخصيات (تبويب الفيزياء) لاختبار الضربة/الدفعة، ثم جرّب في مشهد قصير قبل فيلم كامل.
- قيّم بقيم صغيرة: زوايا pose غالباً أقل من 0.1 راديان، وforceScale بين 0.7 و1.6.
- الحزمة الجيدة تعرف ممثليها بـ actor.asset (مثل 'Cartoon_Soldier_01') فلا تغيّر الجميع بالخطأ.
- عند الشك اسأل: هل أحتاج strike أم contact أم pose؟ strike لقوة الدفع، contact للملاحظة، pose للحركة.
`;

export const EXAMPLE_PACKS = [
  {
    name: 'مرونة كرتونية.js',
    code: `// حزمة مثال: جسد كرتوني مرن — لكل الشخصيات الكرتونية فقط
StudioPhysics.register({
  name: 'مرونة كرتونية',
  tunables(actor) {
    if (!String(actor.asset).startsWith('Cartoon')) return null;
    return { toneScale: 0.55, jointScale: 1.3, hardnessOffset: 0.3, restitutionScale: 1.6 };
  },
  pose(actor, t) {
    const w = actor.walk();
    if (w.speed < 0.2) return;
    const k = Math.min(1, w.speed / 2);
    actor.turn('head', 'x', Math.sin(t * 11) * 0.045 * k);      // اهتزاز رأس ثانوي
    actor.turn('upperChest', 'z', Math.sin(t * 5.5) * 0.05 * k); // ميلان جذع مع الخطو
  },
  strike(info) { return info.part === 'head' ? { forceScale: 1.3 } : null; },
});
`,
  },
  {
    name: 'خطوات واثقة.js',
    code: `// حزمة مثال: حركة ثانوية لكل الممثلين — تأرجح كتفين وارتداد خطوة
StudioPhysics.register({
  name: 'خطوات واثقة',
  pose(actor, t) {
    const w = actor.walk();
    if (!w.moving) return;
    const k = Math.min(1, w.speed / 1.4);
    actor.turn('shoulderL', 'x', Math.sin(t * 6.2) * 0.10 * k);
    actor.turn('shoulderR', 'x', -Math.sin(t * 6.2) * 0.10 * k);
    actor.turn('hips', 'y', Math.sin(t * 3.1) * 0.04 * k);
  },
  tunables() { return { toneScale: 1.15, frictionScale: 1.1 }; },
});
`,
  },
  {
    name: 'ارتطام ثقيل.js',
    code: `// حزمة مثال: ارتطامات أثقل — عدّاد ملامسات يطبع في وحدة التحكم
let touches = 0;
StudioPhysics.register({
  name: 'ارتطام ثقيل',
  contact(info) {
    if (!info.touch) return;
    touches++;
    if (touches % 40 === 0) console.log('[حزمة] ملامسات:', touches, 'آخرها:', info.partA, info.partB);
  },
  strike(info) {
    if (info.part === 'head') return { forceScale: 1.4 };
    if (info.part === 'hips' || info.part === 'upperChest') return { forceScale: 1.15 };
    return null;
  },
});
`,
  },
];

const download = (name, text, type = 'text/plain') => save(new Blob([text], { type }), name);

export function physicsGuideDialog() {
  const body = h('div.physguide',
    h('p.hint', 'انسخ هذا الدليل كاملاً وألصقه في أي نموذج ذكاء اصطناعي مع طلبك (مثال: «حسّن فيزياء السقوط لتصبح أثقل وأبطأ»)، وسيكتب لك حزمة جاهزة للاستيراد. أو حمّله ملفاً.'),
    h('pre.guidetext', { dir: 'auto' }, GUIDE_TEXT),
    h('div.acts',
      btn('نسخ الدليل', 'copy', async () => { try { await navigator.clipboard.writeText(GUIDE_TEXT); toast('نُسخ الدليل — الصقه في النموذج مع طلبك', 'ok'); } catch { toast('تعذر النسخ التلقائي — حدّد النص وانسخه يدوياً', 'warn'); } }, { cls: 'btn.primary' }),
      btn('تحميل الدليل .md', 'download', () => download('دليل-تحسين-الفيزياء.md', GUIDE_TEXT, 'text/markdown')),
      ...EXAMPLE_PACKS.map((e) => btn('مثال: ' + e.name.replace(/\.js$/, ''), 'download', () => download(e.name, e.code, 'text/javascript'))),
    ));
  return modal('دليل تحسين الفيزياء والعظام للنماذج', body, { wide: true });
}
