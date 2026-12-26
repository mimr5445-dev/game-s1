// مشهد حوار جالس في غرفة المعيشة: جلوس ونهوض، وهاتف يرن، ومونتاج يصوّر الحوار وحده.
const film = Film('المكالمة', { look: 'warm' });
const s = film.scene('غرفة المعيشة', { place: 'set-living', fadeIn: 0.8, fadeOut: 1 });
s.ambience('clock', { vol: 0.15 });
s.music('lonely-piano', { vol: 0.18 });

const huda = s.actor('هدى', 'Female_Adult_06', { seated: 'sofaLeft' });
const salem = s.actor('سالم', 'Male_Adult_19', { at: [2.2, 1.4], face: huda });

let t = salem.sit(0.6, 'sofaRight');
t = huda.say(t + 0.3, 'لماذا لم تتصل بي أمس؟', { to: salem, feel: 'sad' });
t = salem.say(t + 0.5, 'كنت في الطريق طوال الليل. لم يكن معي هاتف.', { to: huda });
t = huda.say(t + 0.4, 'ظننت أنك لن تعود.', { to: salem, feel: 'sad' });

const ring = t + 0.6;
s.sound(ring, 'phone-ring', { vol: 0.6 });
huda.feel(ring, 'surprised', 1.5);
salem.look(ring, 'camera', 1.5);
t = salem.say(ring + 1.4, 'لا تجيبي.', { to: huda, feel: 'afraid' });
const up = huda.stand(t + 0.4);
huda.walk(up, [-1.5, -0.3], { face: -60 });

s.shot(0, 'wide', salem, { move: 'creep' });
s.cover('intimate');
s.shot(t + 0.5, 'full', huda, { move: 'push' });
s.shot(up + 1.2, 'closeup', salem, { move: 'push' });
s.dur = up + 4;
