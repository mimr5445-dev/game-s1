// فيلم قصير من ثلاثة مشاهد: موعد في الشارع، ومواجهة في مستودع، وختام عند الغروب.
const film = Film('الحقيبة', { aspect: '16:9', bars: '2.39', look: 'teal' });
film.music('tension', { vol: 0.22, from: 1, to: 2 });

// ---------- المشهد الأول ----------
{
  const s = film.scene('الموعد', { place: 'bistro-sunset', fadeIn: 1.2 });
  s.ambience('city-far', { vol: 0.35 });
  const omar = s.actor('عمر', 'Male_Adult_08', { at: [-0.9, 0], face: 90 });
  const layla = s.actor('ليلى', 'Female_Adult_01', { at: [6, 3] });
  const bag = s.prop('الحقيبة', 'vintage_suitcase', { at: [-1.35, -0.35], rot: 20 });

  s.title(0.8, 'الحقيبة', { dur: 3 });
  omar.play(0.5, 'idle_look_around', 3);
  const here = layla.walk(0.5, [0.35, 0.1], { gait: 'walk_fast', face: omar });
  omar.look(3, layla, here);

  let t = omar.say(here + 0.3, 'هل تبعك أحد؟', { to: layla, feel: 'afraid', strength: 0.5 });
  t = layla.say(t + 0.4, 'لا أظن. أين الحقيبة؟', { to: omar });
  t = omar.say(t + 0.3, 'خلفي. خذيها واخرجي من المدينة الليلة.', { to: layla });
  layla.feel(t, 'afraid', 3, 0.7);
  s.sound(t + 0.2, 'siren', { vol: 0.25, pan: 0.7 });
  layla.look(t + 0.4, [8, 1.5, 4], 2);
  omar.look(t + 0.5, [8, 1.5, 4], 2);

  s.shot(0, 'wide', omar, { move: 'creep' });
  s.shot(here - 1.8, 'full', layla);
  s.shot(here, 'two', omar, { with: layla, move: 'push' });
  s.shot(here + 1.9, 'mcu', layla, { angle: -8 });
  s.shot(here + 4, 'ots', omar, { with: layla });
  s.shot(t, 'closeup', layla, { move: 'push' });
  s.dur = t + 2.6;
}

// ---------- المشهد الثاني ----------
{
  const s = film.scene('المستودع', { place: 'set-warehouse', look: 'thriller', shutter: 180 });
  s.ambience('hum', { vol: 0.3 });
  const omar = s.actor('عمر', 'Male_Adult_08', { at: [-1.2, 1], face: 90, idle: 'fighting-idle' });
  const thug = s.actor('الخصم', 'Business_Male_01', { at: [2.6, 1.2], face: omar, idle: 'fighting-idle' });

  let t = thug.say(0.6, 'أين هي؟', { to: omar, feel: 'angry', gesture: false });
  const miss = thug.strike(t + 0.2, omar, { clip: 'punch-cross', miss: true });
  const hit = omar.strike(miss + 0.9, thug, { clip: 'punch-cross' });
  const ko = omar.strike(hit + 0.9, thug, { clip: 'kick-roundhouse', ko: true });
  s.slow(ko - 0.25, 0.9, 0.22);
  s.sound(ko, 'boom', { vol: 0.5 });
  omar.play(ko + 1.6, 'tired-hunched', 3);

  s.shot(0, 'two', omar, { with: thug });
  s.shot(0.5, 'closeup', thug);
  s.shot(miss - 0.9, 'two', omar, { with: thug, rig: 'hand' });
  s.shot(hit - 0.5, 'medium', thug, { rig: 'hand' });
  s.shot(ko - 0.8, 'two', omar, { with: thug, tight: 0.72, move: 'orbit', lens: 'anam' });
  s.shot(ko + 1.7, 'low', omar, { move: 'push' });
  s.dur = ko + 4.4;
}

// ---------- المشهد الثالث ----------
{
  const s = film.scene('الطريق', { place: 'goegap_road', look: 'desert', fadeOut: 2 });
  s.ambience('desert', { vol: 0.5 });
  s.music('hope', { vol: 0.35 });
  const layla = s.actor('ليلى', 'Female_Adult_01', { at: [0, 0], face: 180 });
  const bag = s.prop('الحقيبة', 'vintage_suitcase').hold(layla, { hand: 'R' });
  const end = layla.walk(0, [0, -16], 'walk');

  s.shot(0, 'medium', layla, { mount: 'lead' });
  s.shot(4.2, 'back', layla, { mount: 'behind', transition: 'dissolve' });
  s.shot(8, 'wide', layla, { move: 'droneout', transition: 'dissolve' });
  s.title(9.4, 'النهاية', { dur: 3.4, size: 0.8 });
  s.dur = Math.min(end, 13.5);
}
