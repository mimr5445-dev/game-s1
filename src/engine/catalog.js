// Everything that ships with the studio. Files live in public/assets; licences are in public/assets/CREDITS.md.
export const BASE = import.meta.env.BASE_URL + 'assets/';

const C = (id, name, sex, tags, role) => ({ id, name, sex, tags, role, url: `${BASE}characters/${id}.glb`, thumb: `${BASE}thumbs/${id}.webp`, source: 'Microsoft Rocketbox · MIT' });
export const CHARACTERS = [
  C('Male_Adult_19', 'سالم', 'm', ['عربي', 'رجال'], 'ثوب وشماغ'),
  C('Male_Adult_21', 'ناصر', 'm', ['عربي', 'رجال'], 'ثوب وغترة'),
  C('Male_Adult_15', 'يوسف', 'm', ['عربي', 'رجال'], 'قميص طويل وطاقية'),
  C('Female_Adult_10', 'مريم', 'f', ['عربي', 'نساء'], 'عباءة سوداء'),
  C('Female_Adult_06', 'هدى', 'f', ['عربي', 'نساء'], 'حجاب أبيض'),
  C('Female_Child_02', 'سلمى', 'f', ['عربي', 'أطفال'], 'طفلة محجبة'),
  C('Male_Adult_01', 'آدم', 'm', ['رجال'], 'ملابس يومية'),
  C('Male_Adult_04', 'كريم', 'm', ['رجال'], 'ملابس يومية'),
  C('Male_Adult_08', 'عمر', 'm', ['رجال'], 'ملابس يومية'),
  C('Male_Adult_18', 'زياد', 'm', ['رجال'], 'سترة بقلنسوة'),
  C('Female_Adult_01', 'ليلى', 'f', ['نساء'], 'ملابس يومية'),
  C('Female_Adult_05', 'نور', 'f', ['نساء'], 'ملابس يومية'),
  C('Female_Party_02', 'رنا', 'f', ['نساء'], 'فستان سهرة'),
  C('Male_Child_01', 'سامي', 'm', ['أطفال'], 'طفل'),
  C('Business_Male_01', 'المدير', 'm', ['مهن', 'رجال'], 'بدلة رسمية'),
  C('Business_Female_01', 'المحامية', 'f', ['مهن', 'نساء'], 'زي رسمي'),
  C('Medical_Male_03', 'الطبيب', 'm', ['مهن', 'رجال'], 'طاقم طبي'),
  C('Medical_Female_02', 'الطبيبة', 'f', ['مهن', 'نساء'], 'طاقم طبي'),
  C('Police_Male_02', 'الشرطي', 'm', ['مهن', 'رجال'], 'زي الشرطة'),
  C('Police_Male_03', 'الضابط', 'm', ['مهن', 'رجال'], 'زي الشرطة'),
  C('Fire_Male_03', 'رجل الإطفاء', 'm', ['مهن', 'رجال'], 'زي الإطفاء'),
  C('Military_Male_02', 'الجندي', 'm', ['مهن', 'رجال'], 'زي عسكري'),
  { id: 'Cartoon_Soldier_01', name: 'بوريس', sex: 'm', tags: ['كرتون', 'رجال'], role: 'جندي كرتوني بقبعة روسية وشارب كثيف', url: `${BASE}characters/Cartoon_Soldier_01.glb`, thumb: `${BASE}thumbs/Cartoon_Soldier_01.webp`, source: 'شخصية أصلية مبنية للاستوديو' },
];

export const CLIP_CATEGORIES = [
  ['idle', 'وقوف'], ['walk', 'مشي وجري'], ['talk', 'حوار'], ['gesture', 'إيماءات'], ['sit', 'جلوس'], ['action', 'أفعال يومية'],
  ['fight', 'قتال'], ['weapon', 'أسلحة'], ['fall', 'إصابة وسقوط'], ['jump', 'قفز وتسلق'], ['work', 'عمل'], ['creature', 'مخلوقات'], ['mine', 'مستوردة'],
];

// name | Arabic | category | flags: L loop, M locomotion, U upper-body friendly
const rb = `idle|وقوف طبيعي|idle|L
idle_breathe|تنفس هادئ|idle|L
idle_look_around|يتلفت حوله|idle|L
idle_nervous|توتر وترقب|idle|L
idle_angry|غضب مكتوم|idle|L
idle_waiting|انتظار طويل|idle|L
idle_drunk|ترنح|idle|L
scratch_head|يحك رأسه|gesture|U
stretch|يتمطى|gesture|
cough|يسعل|gesture|U
yawn|يتثاءب|gesture|U
crouch_idle|جاثم|idle|L
walk|مشي عادي|walk|LM
stroll|تمشٍّ|walk|LM
walk_slow|مشي بطيء|walk|LM
walk_fast|مشي سريع|walk|LM
walk_cool|مشي واثق|walk|LM
walk_bruised|مشي مصاب|walk|LM
walk_drunk|مشي مترنح|walk|LM
walk_start|بداية المشي|walk|
walk_stop|توقف عن المشي|walk|
run|جري|walk|LM
run_fast|جري سريع|walk|LM
run_slow|هرولة|walk|LM
run_injured|جري مصاب|walk|LM
turn_left_90|التفاف يسار ٩٠|walk|
turn_right_90|التفاف يمين ٩٠|walk|
turn_left_180|التفاف ١٨٠|walk|
sit_down_chair|يجلس على كرسي|sit|
sit_chair_idle|جالس|sit|L
sit_thoughtful|جالس يفكر|sit|L
stand_up_chair|ينهض من الكرسي|sit|
talk|يتحدث|talk|LU
talk_2|يتحدث بيديه|talk|LU
talk_excited|حديث متحمس|talk|LU
talk_nervous|حديث متوتر|talk|LU
talk_sad|حديث حزين|talk|LU
talk_relaxed|حديث هادئ|talk|LU
talk_angry|حديث غاضب|talk|LU
present|يشرح ويعرض|talk|LU
listen|يستمع|talk|LU
listen_accept|يومئ موافقاً|talk|LU
listen_deny|يهز رأسه رافضاً|talk|LU
listen_angry|يستمع غاضباً|talk|LU
listen_sad|يستمع حزيناً|talk|LU
thoughtful|يفكر|talk|LU
wave|يلوّح|gesture|U
cheer|يهتف|gesture|
clap|يصفق|gesture|LU
shrug|لا أدري|gesture|U
laugh|يضحك|gesture|LU
invite|تفضّل|gesture|U
dance_cool|رقص هادئ|gesture|L
dance|رقص|gesture|L
phone_talk|مكالمة هاتف|action|LU
phone_text|يكتب على الهاتف|action|LU
drink|يشرب|action|LU
newspaper|يقرأ جريدة|action|LU
knock_door|يطرق الباب|action|U
listen_door|ينصت عند الباب|action|
try_door|يحاول فتح الباب|action|
take_picture|يصوّر|action|U
work_table|يعمل على الطاولة|action|L
umbrella|يمسك مظلة|action|LU`;
const mm = `fighting-idle|استعداد للقتال|fight|L
punch-jab|لكمة خاطفة|fight|
punch-cross|لكمة قوية|fight|
melee-hook|لكمة خطافية|fight|
kick-front|ركلة أمامية|fight|
kick-side|ركلة جانبية|fight|
kick-roundhouse|ركلة دائرية|fight|
kick-spin|ركلة لولبية|fight|
kick-breach|يركل الباب|fight|
dodge-back|تفادٍ للخلف|fight|
dodge-left|تفادٍ لليسار|fight|
dodge-right|تفادٍ لليمين|fight|
hit-chest|ضربة في الصدر|fight|
hit-head|ضربة في الرأس|fight|
hit-knockback|يندفع من الضربة|fight|
defend|يحتمي|fight|
dagger-stab|طعنة|fight|
idle-sword|وقفة السيف|weapon|L
sword-attack|ضربة سيف|weapon|
sword-regular-combo|سلسلة ضربات سيف|weapon|
sword-block|صدّ بالسيف|weapon|
one-hand-slash-combo|ضربات متتالية|weapon|
two-handed-overhead-slam|ضربة علوية بيدين|weapon|
idle-shield|وقفة الدرع|weapon|L
bow|رماية بالقوس|weapon|
spear-thrust|طعنة رمح|weapon|
pistol-idle|وقفة المسدس|weapon|L
pistol-aim-neutral|تصويب المسدس|weapon|L
pistol-shoot|إطلاق المسدس|weapon|
pistol-reload|تلقيم المسدس|weapon|U
pistol-walk|مشي بالمسدس|weapon|LM
rifle-idle|وقفة البندقية|weapon|L
rifle-fire|إطلاق البندقية|weapon|L
rifle-walk|مشي بالبندقية|weapon|LM
rifle-run|جري بالبندقية|weapon|LM
rifle-reload|تلقيم البندقية|weapon|U
grenade-throw|رمي قنبلة|weapon|
knife-throw|رمي سكين|weapon|
death-a|سقوط بطيء|fall|
death-b|سقوط للخلف|fall|
death-c|سقوط جانبي|fall|
death-d|سقوط مفاجئ|fall|
freefall|سقوط حر|fall|L
laytoidle|ينهض من الأرض|fall|
tired-kneeling|راكع من التعب|fall|L
tired-hunched|منحنٍ يلهث|fall|L
idle-hurt|وقوف مصاب|fall|L
dizzy|دوار|fall|L
jog|هرولة رياضية|walk|LM
sprint|عدو سريع|walk|LM
crouch-walk|مشي منخفض|walk|LM
crawl|زحف|walk|LM
walk-backwards|مشي للخلف|walk|LM
walk-stealth|تسلل|walk|LM
walk-injured|عرج|walk|LM
walk-carry|يحمل صندوقاً ويمشي|walk|LM
walk-cautious|مشي حذر|walk|LM
strafe-left|خطوات جانبية يسار|walk|LM
strafe-right|خطوات جانبية يمين|walk|LM
run-stealth|جري متخفٍّ|walk|LM
swim-fwd|سباحة|walk|LM
swim-idle|طفو في الماء|idle|L
jump-start|انطلاق القفز|jump|
jump-air|في الهواء|jump|L
jump-land|هبوط القفز|jump|
jump-running|قفزة أثناء الجري|jump|
jump-2|قفزة كاملة|jump|
roll|تدحرج|jump|
slide|انزلاق|jump|
backflip|شقلبة خلفية|jump|
land-three-point|هبوط بطولي|jump|
climbup-1m-rm|يتسلق حافة متر|jump|
climb-ladder|يصعد سلماً|jump|L
climb-wall|يتسلق جداراً|jump|L
ledge-hang|يتدلى من حافة|jump|L
ledge-climb-up|يصعد من الحافة|jump|
rope-hang|معلق بحبل|jump|L
wall-run|جري على الجدار|jump|L
sleeping|نائم|action|L
driving|يقود سيارة|action|L
open-door|يفتح الباب|action|
pick-up|يلتقط من الأرض|action|
pickup-table|يأخذ من الطاولة|action|
push|يدفع|action|L
interact|يضغط زراً|action|
kneel|يركع|gesture|
pray|يدعو|gesture|L
salute|تحية عسكرية|gesture|U
sitting-enter|يجلس (٢)|sit|
sitting-idle|جالس (٢)|sit|L
sitting-talking|جالس يتحدث|sit|L
sitting-writing|جالس يكتب|sit|L
sit-ground-idle|جالس على الأرض|sit|L
sit-ground-crying|يبكي على الأرض|sit|L
sitting-exit|ينهض (٢)|sit|
hammering|يطرق بالمطرقة|work|L
fixing-kneeling|يصلح راكعاً|work|L
farm-harvest|يحصد|work|L
shovel-dig|يحفر|work|L
mining|تعدين|work|L
chop-tree|يقطع شجرة|work|L
fishing-cast|يرمي الصنارة|work|
rope-pull|يسحب حبلاً|work|L
throw-ball|يرمي كرة|action|
texting-walk|يمشي ويراسل|walk|LM
guitar-playing|يعزف العود|action|L
singing|يغني|gesture|L
drumming|يقرع الطبل|action|L
pushup|تمرين ضغط|action|L
jumping-jacks|تمرين قفز|action|L
meditate|تأمل|sit|L
help-two-arms|يطلب النجدة|gesture|L
idle-foldarms|يكتف ذراعيه|idle|L
idle-listening|ينصت باهتمام|idle|L
idle-torch|يحمل مشعلاً|idle|L
mount-idle|على ظهر الخيل|sit|L
shiver|يرتجف برداً|idle|L
zombie-idle|زومبي واقف|creature|L
zombie-walk|مشي زومبي|creature|LM
zombie-run|جري زومبي|creature|LM
zombie-scratch|هجوم زومبي|creature|
zombie-rise|نهوض زومبي|creature|
zombie-yell|صراخ زومبي|creature|`;
const parse = (txt, pack) => txt.split('\n').map((l) => { const [id, name, cat, f] = l.split('|'); return { id, name, cat, loop: f.includes('L'), move: f.includes('M'), upper: f.includes('U'), pack }; });
export const CLIPS = [...parse(rb, 'rocketbox'), ...parse(mm, 'motion')];
export const CLIP = Object.fromEntries(CLIPS.map((c) => [c.id, c]));

// Panoramic places: the photograph is projected on the ground, so feet and shadows sit on it.
// h: camera height of the photograph, r: how far the ground reaches before it becomes wall/sky.
const H = (id, name, kind, o) => ({ id, name, kind, type: 'pano', hdri: id, thumb: `${BASE}thumbs/${id}.webp`, source: 'Poly Haven · CC0', ...o });
export const PLACES = [
  { id: 'bistro-day', name: 'شارع المدينة — نهار', kind: 'مدن', type: 'model', url: `${BASE}places/bistro.glb`, hdri: 'kloofendal_43d_clear_puresky', sun: { i: 7, dir: [0.36, 0.69, 0.62], color: '#ffe9cc' }, env: 0.75, bg: 1.1, exposure: 1.55, spawn: [-20, 9.2, 0.2], thumb: `${BASE}thumbs/bistro-day.webp`, source: 'Amazon Lumberyard Bistro · CC BY 4.0' },
  { id: 'bistro-sunset', name: 'شارع المدينة — غروب', kind: 'مدن', type: 'model', url: `${BASE}places/bistro.glb`, hdri: 'qwantani_sunset_puresky', sun: { i: 6, dir: [0.42, 0.5, 0.75], color: '#ffa866' }, env: 0.55, bg: 0.9, exposure: 1.6, lamps: 0.6, spawn: [-20, 9.2, 0.2], thumb: `${BASE}thumbs/bistro-sunset.webp`, source: 'Amazon Lumberyard Bistro · CC BY 4.0' },
  { id: 'bistro-night', name: 'شارع المدينة — ليل', kind: 'مدن', type: 'model', url: `${BASE}places/bistro.glb`, hdri: 'qwantani_night_puresky', sun: { i: 0.35, dir: [0.4, 0.8, -0.3], color: '#9db8ff' }, env: 0.06, bg: 0.025, exposure: 1.15, lamps: 1, spawn: [-20, 9.2, 0.2], thumb: `${BASE}thumbs/bistro-night.webp`, source: 'Amazon Lumberyard Bistro · CC BY 4.0' },
  H('wide-street', 'شارع واسع', 'مدن', { hdri: 'wide-street', h: 1.7, r: 60, sun: { i: 4, dir: [0.7597, 0.3484, 0.5491], color: '#ffd9b0' }, env: 1, source: 'Poly Haven · CC0' }),
  H('open-sky', 'سماء مفتوحة', 'طبيعة', { hdri: 'kloofendal_43d_clear_puresky', h: 1.7, r: 60, sun: { i: 3.5, dir: [0.5, 0.72, 0.45], color: '#fff2dd' }, env: 1 }),
  H('open-sunset', 'غروب مفتوح', 'طبيعة', { hdri: 'qwantani_sunset_puresky', h: 1.7, r: 60, sun: { i: 2.6, dir: [0.65, 0.3, 0.55], color: '#ffb877' }, env: 0.7 }),
  H('open-night', 'ليل مفتوح', 'طبيعة', { hdri: 'qwantani_night_puresky', h: 1.7, r: 60, sun: { i: 0.5, dir: [0.4, 0.8, -0.3], color: '#9db8ff' }, env: 0.15 }),
  H('amphitheatre_zanzibar_fort', 'حصن زنجبار', 'مدن', { h: 1.7, r: 22, sun: { i: 1.6, dir: [0.67, 0.75, 0.4], color: '#fffaf2' }, env: 1 }),
  H('hamburg_hbf', 'محطة القطار', 'مدن', { h: 1.7, r: 30, sun: { i: 1.2, dir: [-0.6877, 0.7, -0.6547], color: '#ffeccc' }, env: 1 }),
  H('narrow_moonlit_road', 'طريق ريفي', 'طبيعة', { h: 1.6, r: 30, sun: { i: 2.6, dir: [0.2942, 0.933, 0.2072], color: '#f3f6ff' }, env: 1 }),
  H('goegap_road', 'طريق صحراوي', 'طبيعة', { h: 1.6, r: 90, sun: { i: 3.6, dir: [0.8114, 0.16, 0.5715], color: '#ffb877' }, env: 1 }),
  H('dry_cracked_lake', 'أرض متشققة', 'طبيعة', { h: 1.6, r: 90, sun: { i: 3.6, dir: [0.534, 0.7572, 0.3761], color: '#ffedd2' }, env: 1 }),
  H('phalzer_forest_01', 'غابة صخرية', 'طبيعة', { h: 1.6, r: 14, sun: { i: 1, dir: [0.8, 0.6, 0.41], color: '#fff4e0' }, env: 1 }),
  H('comfy_cafe', 'مقهى', 'داخلي', { h: 1.5, r: 7, sun: { i: 0.8, dir: [0.3, 0.95, 0.2], color: '#fff6e6' }, env: 1 }),
  H('empty-room', 'صالة حديثة', 'داخلي', { h: 1.5, r: 6, sun: { i: 0.9, dir: [-0.3, 0.95, -0.2], color: '#ffffff' }, env: 1, source: 'Poly Haven · CC0' }),
  H('hospital_room', 'غرفة عمليات', 'داخلي', { h: 1.5, r: 5, sun: { i: 0.8, dir: [0.2, 0.96, 0.15], color: '#f2fff6' }, env: 1 }),
  H('large_corridor', 'بهو تاريخي', 'داخلي', { h: 1.5, r: 8, sun: { i: 0.9, dir: [0.5, 0.8, 0.3], color: '#eef6ff' }, env: 1 }),
  { id: 'set-living', name: 'ديكور: غرفة معيشة', kind: 'ديكور', type: 'set', hdri: 'studio_small_09', env: 0.42, sun: { i: 3.2, dir: [0.55, 0.62, 0.55], color: '#ffe3bd' }, exposure: 1.05, room: { w: 7, d: 6, h: 2.9, floor: 'herringbone_parquet', wall: 'beige_wall_001', window: true }, dress: [['sofa_03', 0, 0, -2.35, 0], ['CoffeeTable_01', 0, 0, -1.05, 0], ['mid_century_lounge_chair', -2.3, 0, -0.9, 1.1], ['Shelf_01', 2.4, 0, -2.95, 0], ['potted_plant_01', -2.9, 0, -2.4, 0.5], ['fancy_picture_frame_01', 0, 1.7, -2.985, 0, 1.6], ['modern_wooden_cabinet', 2.95, 0, 0.6, -Math.PI / 2], ['Television_01', 2.95, 0.68, 0.6, -Math.PI / 2], ['Chandelier_03', 0, 2.9, -0.6, 0]], thumb: `${BASE}thumbs/set-living.webp`, source: 'Poly Haven · CC0' },
  { id: 'set-office', name: 'ديكور: مكتب تحقيق', kind: 'ديكور', type: 'set', hdri: 'studio_small_09', env: 0.16, sun: { i: 1.4, dir: [0.6, 0.55, 0.5], color: '#a9c4ff' }, exposure: 1.1, spot: true, room: { w: 6, d: 5, h: 2.8, floor: 'concrete_floor_worn_001', wall: 'blue_plaster_weathered', window: true }, dress: [['metal_office_desk', 0, 0, 0, 0], ['modern_arm_chair_01', 0, 0, -1.05, 0], ['plastic_monobloc_chair_01', 0.1, 0, 1.0, Math.PI], ['desk_lamp_arm_01', -0.75, 0.79, -0.15, 0.6], ['classic_laptop', 0.35, 0.79, 0.05, Math.PI], ['Shelf_01', -2, 0, -2.45, 0], ['metal_trash_can', 1.9, 0, -2, 0.2], ['modern_ceiling_lamp_01', 0, 1.65, 0, 0]], thumb: `${BASE}thumbs/set-office.webp`, source: 'Poly Haven · CC0' },
  { id: 'set-warehouse', name: 'ديكور: مستودع', kind: 'ديكور', type: 'set', hdri: 'studio_small_09', env: 0.5, sun: { i: 4.5, dir: [0.75, 0.45, 0.3], color: '#ffcf95' }, exposure: 1.3, room: { w: 14, d: 12, h: 5, floor: 'concrete_floor_worn_001', wall: 'red_brick_03', window: true }, dress: [['wooden_crate_01', -4.5, 0, -4.6, 0.2, 1.7], ['wooden_crate_01', -2.9, 0, -4.8, -0.1, 1.7], ['Barrel_01', -1.2, 0, -5, 0], ['Barrel_01', -0.6, 0, -4.8, 1], ['Barrel_01', 4.9, 0, -3.9, 2], ['concrete_road_barrier', 4.2, 0, 1.6, 1.4], ['cardboard_box_01', -5.4, 0, -1.8, 0.5, 1.4], ['cardboard_box_01', -5.6, 0, -1, 0.9, 1.2], ['covered_car', 3.6, 0, -2, -0.5]], thumb: `${BASE}thumbs/set-warehouse.webp`, source: 'Poly Haven · CC0' },
  { id: 'studio', name: 'استوديو تصوير', kind: 'استوديو', type: 'studio', hdri: 'studio_small_09', env: 0.8, sun: { i: 1.6, dir: [0.5, 0.75, 0.55], color: '#fff7ee' }, exposure: 1, floor: '#8d9294', thumb: `${BASE}thumbs/studio.webp`, source: 'Poly Haven · CC0' },
];
export const PLACE = Object.fromEntries(PLACES.map((p) => [p.id, p]));

const P = (id, name, kind, o = {}) => ({ id, name, kind, url: `${BASE}props/${id}.glb`, thumb: `${BASE}thumbs/${id}.webp`, source: 'Poly Haven · CC0', ...o });
export const PROPS = [
  P('Sofa_01', 'أريكة كلاسيكية', 'أثاث', { seat: 0.45 }), P('sofa_03', 'أريكة كبيرة', 'أثاث', { seat: 0.45 }), P('ArmChair_01', 'كرسي بذراعين', 'أثاث'), P('modern_arm_chair_01', 'كرسي مكتب', 'أثاث'), P('mid_century_lounge_chair', 'كرسي استرخاء', 'أثاث'), P('WoodenChair_01', 'كرسي ملكي', 'أثاث', { scale: 0.74 }), P('plastic_monobloc_chair_01', 'كرسي بلاستيك', 'أثاث'), P('painted_wooden_bench', 'مقعد خشبي', 'أثاث'), P('CoffeeTable_01', 'طاولة قهوة', 'أثاث'), P('WoodenTable_01', 'طاولة خشبية', 'أثاث'), P('metal_office_desk', 'مكتب معدني', 'أثاث'), P('Shelf_01', 'رف', 'أثاث'), P('modern_wooden_cabinet', 'خزانة', 'أثاث'), P('ClassicNightstand_01', 'طاولة سرير', 'أثاث'),
  P('covered_car', 'سيارة مغطاة', 'شارع', { mass: 900 }), P('street_lamp_01', 'عمود إنارة', 'شارع'), P('concrete_road_barrier', 'حاجز خرساني', 'شارع', { mass: 700 }), P('fire_hydrant', 'صنبور إطفاء', 'شارع'), P('metal_trash_can', 'سلة معدنية', 'شارع', { mass: 9 }),
  P('desk_lamp_arm_01', 'مصباح مكتب', 'إضاءة'), P('Chandelier_03', 'ثريا', 'إضاءة'), P('modern_ceiling_lamp_01', 'مصباح سقف', 'إضاءة'),
  P('cardboard_box_01', 'صندوق كرتون', 'أغراض', { mass: 3 }), P('Barrel_01', 'برميل', 'أغراض', { mass: 25 }), P('wooden_crate_01', 'صندوق خشبي', 'أغراض', { mass: 14 }), P('vintage_suitcase', 'حقيبة سفر', 'أغراض', { mass: 7 }), P('classic_laptop', 'حاسوب محمول', 'أغراض', { mass: 3, scale: 0.6 }), P('Television_01', 'تلفاز قديم', 'أغراض', { mass: 14 }), P('Camera_01', 'كاميرا', 'أغراض', { mass: 1, hand: 1 }), P('fancy_picture_frame_01', 'لوحة مزخرفة', 'أغراض', { mass: 2 }), P('hanging_picture_frame_01', 'إطار صورة', 'أغراض', { mass: 2 }), P('ceramic_vase_01', 'مزهرية', 'أغراض', { mass: 2 }), P('football', 'كرة قدم', 'أغراض', { mass: 0.45, ball: 1 }), P('wheelchair_01', 'كرسي متحرك', 'أغراض', { mass: 18 }),
  P('potted_plant_01', 'نبتة كبيرة', 'نبات', { mass: 12 }), P('potted_plant_02', 'نبتة متوسطة', 'نبات', { mass: 8 }), P('potted_plant_04', 'نبتة صغيرة', 'نبات', { mass: 2 }),
];
export const PROP = Object.fromEntries(PROPS.map((p) => [p.id, p]));

const both = (s, w) => ({ [`${s}left`]: w, [`${s}right`]: w });
export const EXPRESSIONS = {
  neutral: { name: 'محايد', w: {} },
  happy: { name: 'سعيد', w: { ...both('mouthsmile', 1), ...both('mouthdimple', 0.6), ...both('mouthupperup', 0.3), ...both('mouthlowerdown', 0.25), jawopen: 0.08, ...both('eyesquint', 0.9), ...both('cheeksquint', 1), browinnerup: 0.15, ...both('browouterup', 0.35) } },
  smile: { name: 'ابتسامة خفيفة', w: { ...both('mouthsmile', 0.5), ...both('mouthdimple', 0.3), ...both('eyesquint', 0.35), ...both('cheeksquint', 0.4) } },
  sad: { name: 'حزين', w: { browinnerup: 1, ...both('browdown', 0.3), ...both('mouthfrown', 0.9), mouthshruglower: 0.5, ...both('eyesquint', 0.5) } },
  angry: { name: 'غاضب', w: { ...both('browdown', 1), ...both('eyewide', 0.3), ...both('nosesneer', 0.6), ...both('mouthpress', 1), ...both('mouthfrown', 1), mouthshruglower: 0.5 } },
  surprised: { name: 'مندهش', w: { browinnerup: 1, ...both('browouterup', 1), ...both('eyewide', 1), jawopen: 0.5, mouthfunnel: 0.2 } },
  afraid: { name: 'خائف', w: { browinnerup: 1, ...both('browdown', 0.25), ...both('browouterup', 0.5), ...both('eyewide', 1), ...both('mouthstretch', 1), ...both('mouthlowerdown', 0.4), jawopen: 0.15 } },
  disgusted: { name: 'مشمئز', w: { nosesneerleft: 1, nosesneerright: 0.6, mouthupperupleft: 0.9, mouthupperupright: 0.4, mouthshrugupper: 0.3, ...both('mouthfrown', 0.5), ...both('browdown', 0.4), ...both('eyesquint', 0.6) } },
  pain: { name: 'متألم', w: { ...both('browdown', 0.8), browinnerup: 0.4, ...both('eyesquint', 1), ...both('eyeblink', 0.55), ...both('nosesneer', 0.7), ...both('mouthstretch', 0.8), ...both('mouthupperup', 0.4), jawopen: 0.18 } },
  closed: { name: 'عينان مغمضتان', w: { ...both('eyeblink', 1) } },
  worried: { name: 'قلق', w: { browinnerup: 1, ...both('browouterup', 0.75), ...both('eyewide', 0.55), ...both('mouthfrown', 0.7), mouthshruglower: 0.8, ...both('mouthlowerdown', 0.5) } },
  suspicious: { name: 'شك وريبة', w: { browdownleft: 0.85, browdownright: 0.25, ...both('eyesquint', 0.55), eyewideleft: 0.25, ...both('mouthpress', 0.8) } },
  smug: { name: 'مغرور', w: { eyesquintleft: 0.85, eyesquintright: 0.35, ...both('mouthpress', 0.55), ...both('browouterup', 0.3), mouthsmileleft: 0.3 } },
  shouting: { name: 'يصرخ', w: { ...both('browdown', 1), ...both('eyewide', 0.7), jawopen: 0.55, ...both('mouthstretch', 0.7), ...both('mouthfrown', 0.35) } },
  laugh: { name: 'يضحك بصوت', w: { ...both('mouthsmile', 1), ...both('eyesquint', 1), ...both('cheeksquint', 1), jawopen: 0.3, ...both('browouterup', 0.4) } },
};

export const LOOKS = {
  natural: { name: 'طبيعي', con: 1, sat: 1, temp: 0, tint: [1, 1, 1], lift: 0 },
  cinema: { name: 'سينمائي', con: 1.12, sat: 0.94, temp: 0.04, tint: [1.02, 1, 0.97], shadow: [0.96, 1.01, 1.06], lift: 0.004 },
  warm: { name: 'دافئ', con: 1.05, sat: 1.06, temp: 0.16, tint: [1, 1, 1], lift: 0 },
  cold: { name: 'بارد', con: 1.08, sat: 0.85, temp: -0.16, tint: [1, 1, 1], lift: 0 },
  noir: { name: 'أبيض وأسود', con: 1.25, sat: 0, temp: 0, tint: [1, 1, 1], lift: 0 },
  faded: { name: 'فيلم قديم', con: 0.92, sat: 0.7, temp: 0.1, tint: [1.02, 1, 0.94], lift: 0.03 },
  thriller: { name: 'إثارة', con: 1.2, sat: 0.75, temp: -0.08, tint: [0.96, 1.02, 1], shadow: [0.9, 1.03, 1.05], lift: 0 },
  teal: { name: 'فيروزي وبرتقالي (أكشن)', con: 1.15, sat: 1.12, temp: 0.05, tint: [1.02, 1, 0.98], shadow: [0.72, 1.02, 1.12], hi: [1.06, 1, 0.9], lift: 0 },
  bleach: { name: 'تبييض الفضة (حرب)', con: 1.32, sat: 0.38, temp: 0.01, tint: [1, 1, 0.98], shadow: [0.96, 1, 1.02], lift: -0.01 },
  desert: { name: 'صحراء ملتهبة', con: 1.12, sat: 1.08, temp: 0.26, tint: [1.05, 1, 0.9], shadow: [1.08, 0.98, 0.82], hi: [1.03, 1, 0.9], lift: 0.01 },
  night: { name: 'ليل أمريكي (نهار كأنه ليل)', con: 1.16, sat: 0.5, temp: -0.34, tint: [0.34, 0.38, 0.46], shadow: [0.8, 0.94, 1.15], lift: 0 },
  neon: { name: 'مدينة نيون', con: 1.18, sat: 1.28, temp: -0.1, tint: [1.02, 0.96, 1.08], shadow: [0.92, 0.88, 1.25], hi: [1.06, 0.95, 1.04], lift: 0.006 },
  techni: { name: 'تكنيكولور الخمسينيات', con: 1.14, sat: 1.45, temp: 0.05, tint: [1.04, 1, 0.98], lift: 0 },
  pastel: { name: 'باستيل حالم', con: 0.86, sat: 0.86, temp: 0.05, tint: [1.05, 1.01, 1.02], shadow: [1.05, 1, 1.1], lift: 0.05 },
  matrix: { name: 'أخضر رقمي', con: 1.18, sat: 0.72, temp: -0.02, tint: [0.92, 1.05, 0.9], shadow: [0.78, 1.12, 0.84], lift: 0 },
  sepia: { name: 'ذكرى بنية', con: 1.02, sat: 0.22, temp: 0.12, tint: [1.08, 1, 0.84], shadow: [1.12, 1, 0.8], hi: [1.03, 1, 0.88], lift: 0.02 },
};
export const SURFACES = [['herringbone_parquet', 'باركيه'], ['laminate_floor_02', 'أرضية خشب'], ['wood_floor_deck', 'ألواح خشب'], ['concrete_floor_worn_001', 'خرسانة'], ['stone_tiles_02', 'بلاط حجري'], ['dirty_carpet', 'سجاد'], ['white_plaster_02', 'جبس أبيض'], ['beige_wall_001', 'جدار بيج'], ['blue_plaster_weathered', 'جبس أزرق قديم'], ['red_brick_03', 'طوب أحمر']];
// Lamp positions of the Bistro street, from the original scene: x, y, z, colour, strength.
export const BISTRO_LAMPS = [[-39.6,3.3,-5.0,"#ffffff",300],[-37.8,3.3,-9.3,"#ffffff",300],[-36.6,8.6,-1.0,"#ffffff",190],[-35.7,4.0,0.0,"#ffffff",300],[-32.8,8.6,3.3,"#ffffff",190],[-31.8,4.4,-6.2,"#ffffff",300],[-31.2,4.0,4.8,"#ffffff",300],[-29.4,8.6,6.2,"#ffffff",190],[-28.7,4.0,-2.9,"#ffffff",300],[-28.3,4.0,8.2,"#ffffff",300],[-27.1,8.6,10.0,"#ffffff",190],[-24.4,4.0,13.3,"#ffffff",300],[-23.4,8.6,14.4,"#ffffff",190],[-22.9,4.0,2.4,"#ffffff",300],[-21.6,3.9,12.6,"#00ff3e",86],[-20.8,3.9,12.3,"#ff2727",65],[-20.6,4.4,14.1,"#ffffff",300],[-20.0,3.7,12.1,"#f7ff14",91],[-19.4,4.0,0.6,"#ffffff",300],[-18.4,4.2,3.9,"#ff2727",65],[-17.5,3.9,17.2,"#00ff3e",86],[-17.2,4.0,4.4,"#00ff3e",86],[-16.9,3.9,16.8,"#ff2727",65],[-16.9,4.6,1.2,"#00ff3e",86],[-16.5,4.1,4.7,"#ff3b00",66],[-16.3,3.7,16.4,"#f7ff14",91],[-15.3,4.4,2.3,"#f7ff14",91],[-15.3,4.4,7.9,"#ffffff",300],[-15.3,3.6,10.7,"#ff3b00",66],[-14.7,3.9,5.6,"#00b0ff",56],[-14.6,4.0,20.2,"#ff2727",65],[-14.3,4.3,3.0,"#00b0ff",56],[-14.2,4.8,-2.8,"#f7ff14",91],[-13.8,3.9,19.0,"#00ff3e",86],[-13.8,4.3,3.4,"#ff2727",40],[-13.8,3.7,10.2,"#00b0ff",56],[-13.3,4.1,18.4,"#ff3b00",66],[-13.2,4.4,-2.0,"#00ff3e",86],[-13.1,4.2,-6.3,"#ffffff",300],[-13.1,4.4,16.7,"#ffffff",300],[-12.8,3.6,14.0,"#ff3b00",66],[-12.7,4.5,-1.6,"#00b0ff",56],[-12.7,4.4,22.1,"#ffffff",300],[-12.7,4.7,-1.6,"#ff2727",40],[-12.3,4.1,-1.2,"#ff3b00",66],[-12.2,4.0,6.8,"#f7ff14",91],[-12.2,4.2,4.5,"#fb60ff",65],[-12.1,3.8,16.7,"#00b0ff",56],[-11.9,2.8,7.3,"#ffe5c9",69],[-11.9,2.5,9.2,"#ffcd93",164],[-11.7,3.7,13.2,"#00b0ff",56],[-10.7,3.9,23.6,"#00ff3e",86],[-10.6,2.8,4.9,"#ffe5c9",69],[-10.6,2.5,12.6,"#ffcd93",164],[-10.5,2.5,6.5,"#ffcd93",164],[-10.4,4.0,14.4,"#f7ff14",91],[-9.8,3.9,21.5,"#f7ff14",91],[-9.4,2.8,14.1,"#ffe5c9",69],[-9.1,3.8,20.2,"#00b0ff",56],[-9.1,2.5,4.0,"#ffcd93",164],[-8.8,3.9,19.4,"#ff2727",40],[-8.0,3.4,9.1,"#ffffff",190],[-7.8,3.9,17.4,"#fb60ff",65],[-7.6,2.5,14.0,"#ffcd93",164],[-7.6,3.9,11.1,"#ffffff",47],[-7.2,4.4,-9.2,"#ffffff",300],[-6.7,3.6,7.1,"#ffffd8",94],[-6.5,2.8,15.2,"#ffe5c9",69],[-6.0,5.4,24.8,"#f7ff14",91],[-6.0,3.6,11.6,"#ffffd8",94],[-5.5,5.0,23.3,"#00ff3e",86],[-5.2,5.1,22.6,"#00b0ff",56],[-5.2,5.4,22.5,"#ff2727",40],[-4.9,4.6,21.8,"#ff3b00",66],[-4.9,3.5,3.6,"#ffffd8",94],[-4.8,2.5,15.1,"#ffcd93",164],[-4.6,3.9,12.9,"#ffffff",47],[-3.7,2.8,16.3,"#ffe5c9",69],[-3.2,2.5,7.4,"#ffffff",30],[-3.1,4.4,20.7,"#ffffff",300],[-3.0,3.6,13.1,"#ffffd8",94],[-2.5,2.9,9.4,"#ffeba3",78],[-2.0,4.5,-8.0,"#ffffff",300],[-1.1,3.4,-8.9,"#ffffff",190],[1.4,3.4,-13.1,"#ffffff",190],[6.7,4.4,-22.3,"#ffffff",300],[7.1,4.4,-29.5,"#ffffff",300],[9.9,4.0,24.8,"#ffffff",300],[10.6,4.4,30.9,"#ffffff",300],[13.8,4.5,35.3,"#ffffff",300],[18.9,4.0,25.8,"#ffffff",300],[22.3,4.4,36.1,"#ffffff",300],[24.1,4.4,30.4,"#ffffff",300],[27.8,4.4,46.0,"#ffffff",300],[38.3,4.4,46.4,"#ffffff",300],[-15.6,3.0,8.9,"#ffe974",1000]];
