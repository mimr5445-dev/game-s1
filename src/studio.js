import './studio.css';

const BASE_SCENE = {
  id: 'bedroom-parachute', title: 'مظلة منديليّة', description: 'قفزة صغيرة من حافة سرير عملاق، وهبوط هادئ بمظلة منديل.', category: 'غرفة النوم', status: 'ready', cover: '/bedroom-cover.svg', updated: '20 ديسمبر 2026', frames: 300, fps: 24,
};
const STORAGE_KEY = 'three-scene-studio-catalog-v1';
const FILES = [
  { name: 'src/main.js', type: 'JavaScript', kind: 'js', url: '/src/main.js', description: 'هندسة المشهد والكاميرات والحركة والتصدير' },
  { name: 'src/style.css', type: 'CSS', kind: 'css', url: '/src/style.css', description: 'واجهة الاستوديو والمحرر' },
  { name: 'src/studio.js', type: 'JavaScript', kind: 'js', url: '/src/studio.js', description: 'مكتبة المشاريع وملفاتها' },
  { name: 'index.html', type: 'HTML', kind: 'html', url: '/index.html', description: 'هيكل واجهة التطبيق' },
  { name: 'package.json', type: 'JSON', kind: 'json', url: '/package.json', description: 'اعتماديات Three.js وأوامر البناء' },
  { name: 'README.md', type: 'Markdown', kind: 'md', url: '/README.md', description: 'تعليمات تشغيل المشروع' },
];
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
let catalog = readCatalog();
let filter = 'all';
let query = '';
let editingId = null;
let activeId = BASE_SCENE.id;
let dbPromise;
let videoUrl = null;
let videoBlobCache = new Map();

function readCatalog() {
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}
function persistCatalog() { localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog)); updateCounts(); renderCards(); }
function getScene(id) { return id === BASE_SCENE.id ? { ...BASE_SCENE, ...(catalog.find(item => item.id === id) || {}) } : catalog.find(item => item.id === id); }
function allScenes() { return [{ ...BASE_SCENE, ...(catalog.find(item => item.id === BASE_SCENE.id) || {}) }, ...catalog.filter(item => item.id !== BASE_SCENE.id)]; }
function updateCounts() {
  const scenes = allScenes();
  $('#projectCount').textContent = `${String(scenes.length).padStart(2, '0')} ${scenes.length === 1 ? 'مشهد' : 'مشاهد'}`;
  $('#libraryCount').textContent = String(scenes.length).padStart(2, '0');
  $('#allCount').textContent = String(scenes.length).padStart(2, '0');
  $('.filter-chip[data-filter="ready"]').textContent = `جاهز للمعاينة ${scenes.filter(x => x.status === 'ready').length}`;
  $('.filter-chip[data-filter="draft"]').textContent = `مسودات ${scenes.filter(x => x.status === 'draft').length}`;
}
function cardHtml(scene, videoAvailable) {
  const isBase = scene.id === BASE_SCENE.id;
  const statusText = scene.status === 'ready' ? 'جاهز للمعاينة' : 'مسودة';
  const cover = isBase ? `<img src="${BASE_SCENE.cover}" alt="رسم مصغّر لغرفة النوم والقفزة"/><div class="cover-shade"></div>` : '<div class="draft-graphic">3D</div>';
  const actions = isBase
    ? `<div class="card-actions"><button class="card-primary" data-action="open" data-id="${esc(scene.id)}">فتح الاستوديو&nbsp; ↗</button><button class="card-secondary" data-action="preview" data-id="${esc(scene.id)}">${videoAvailable ? 'معاينة الفيديو' : 'معاينة الحركة'}</button></div><span class="video-badge ${videoAvailable ? '' : 'empty'}"><i>${videoAvailable ? '●' : '◌'}</i>${videoAvailable ? 'WEBM محفوظ' : 'لم يُصدّر بعد'}</span>`
    : `<div class="card-actions"><button class="card-primary" data-action="files" data-id="${esc(scene.id)}">ملفات المشروع&nbsp; ↗</button><button class="card-secondary" data-action="edit" data-id="${esc(scene.id)}">تعديل التفاصيل</button></div><span class="video-badge empty"><i>◌</i> بانتظار ملفات المشهد</span>`;
  return `<article class="scene-card ${isBase ? '' : 'draft-card'}" data-scene="${esc(scene.id)}"><div class="scene-cover">${cover}<div class="cover-top"><span class="status-pill ${scene.status === 'draft' ? 'draft' : ''}"><i></i>${statusText}</span><button class="card-menu" data-action="edit" data-id="${esc(scene.id)}" aria-label="تحرير بيانات المشهد">···</button></div><div class="cover-bottom"><span>${isBase ? '300 FRAMES · 24 FPS' : 'PROJECT · DRAFT'}</span><span>${isBase ? '400 × 500 × 280 سم' : 'ملفات وملاحظات'}</span></div></div><div class="card-body"><div class="card-meta"><span class="category"><i></i>${esc(scene.category || (isBase ? 'غرفة النوم' : 'مشروع جديد'))}</span><span>${esc(scene.updated || 'مسودة جديدة')}</span></div><div class="card-title-line"><h3 class="card-title">${esc(scene.title)}</h3><button class="card-edit" data-action="edit" data-id="${esc(scene.id)}">تحرير الاسم</button></div><p class="card-description">${esc(scene.description || 'أضف وصفاً وملاحظات لفكرة هذا المشهد.')}</p><div class="card-stats"><span>◷ ${isBase ? '12.5' : '—'} <small>${isBase ? 's' : ''}</small></span><span>◇ ${isBase ? 'THREE.JS' : 'SCENE FILES'}</span></div><div class="card-footer">${actions}</div></div></article>`;
}
async function renderCards() {
  const grid = $('#sceneGrid');
  const scenes = allScenes();
  const filtered = scenes.filter(scene => {
    const matchesFilter = filter === 'all' || scene.status === filter;
    const matchesQuery = !query || `${scene.title} ${scene.description} ${scene.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesFilter && matchesQuery;
  });
  const hasVideo = await getVideo(BASE_SCENE.id).then(Boolean).catch(() => false);
  if (!filtered.length) grid.innerHTML = '<div class="empty-search">لا توجد مشاهد تطابق البحث. جرّب كلمة مختلفة.</div>';
  else grid.innerHTML = filtered.map(scene => cardHtml(scene, scene.id === BASE_SCENE.id && hasVideo)).join('');
  const addCard = document.createElement('button'); addCard.type = 'button'; addCard.className = 'add-card'; addCard.id = 'addCard';
  addCard.innerHTML = '<span class="add-circle">＋</span><b>ابدأ مشهداً جديداً</b><small>أنشئ بطاقة مشروع وأضف إليها الملفات</small>';
  grid.append(addCard);
  addCard.addEventListener('click', () => openSceneModal());
  grid.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', event => {
    event.stopPropagation(); const id = button.dataset.id; const action = button.dataset.action;
    if (action === 'open') openEditor(id);
    if (action === 'preview') hasVideo ? openVideo(id) : openEditor(id);
    if (action === 'edit') openSceneModal(id);
    if (action === 'files') { activeId = id; openFiles(); }
  }));
}
function showEditorHeader(scene) {
  $('#projectLabel').textContent = scene.title;
  $('#editorTitle').textContent = scene.title;
  $('#backToLibrary').classList.remove('hidden'); $('#filesButton').classList.remove('hidden'); $('#exportBtn').classList.remove('hidden');
  $('#saveStatus').textContent = 'تم الحفظ محلياً';
}
function openEditor(id = BASE_SCENE.id) {
  const scene = getScene(id);
  if (!scene || scene.status !== 'ready') { openSceneModal(id); return; }
  activeId = id;
  $('#libraryView').classList.add('hidden'); $('#editorView').classList.remove('hidden');
  showEditorHeader(scene);
  window.dispatchEvent(new CustomEvent('studio:open-scene', { detail: { id } }));
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function openLibrary() {
  $('#editorView').classList.add('hidden'); $('#libraryView').classList.remove('hidden');
  $('#backToLibrary').classList.add('hidden'); $('#filesButton').classList.add('hidden'); $('#exportBtn').classList.add('hidden');
  $('#projectLabel').textContent = 'استوديو المشاهد التفاعلية'; $('#saveStatus').textContent = 'جاهز';
  window.dispatchEvent(new Event('studio:close-scene'));
  renderCards(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openSceneModal(id = null) {
  editingId = id;
  const scene = id ? getScene(id) : null;
  $('#sceneModalTitle').textContent = scene ? 'تحرير بيانات المشهد' : 'مشهد جديد';
  $('#sceneModalHint').textContent = scene ? (scene.status === 'ready' ? 'حدّث عنوان المشروع ووصفه في المكتبة.' : 'عدّل بيانات المسودة أو افتح ملفاتها لإضافة الشيفرة والأصول.') : 'أنشئ بطاقة مشروع مستقلة. أضف ملفات Three.js والأصول من لوحة المشروع.';
  $('#sceneNameInput').value = scene?.title || '';
  $('#sceneDescriptionInput').value = scene?.description || '';
  $('#saveSceneBtn').textContent = scene ? 'حفظ التعديلات' : 'إنشاء المشروع';
  $('#modalFilesBtn').classList.toggle('hidden', !scene || scene.status !== 'draft');
  $('#sceneModal').classList.remove('hidden'); $('#sceneNameInput').focus();
}
function saveScene() {
  const title = $('#sceneNameInput').value.trim();
  const description = $('#sceneDescriptionInput').value.trim();
  if (!title) { $('#sceneNameInput').focus(); $('#sceneNameInput').setCustomValidity('أدخل عنوان المشهد'); $('#sceneNameInput').reportValidity(); $('#sceneNameInput').setCustomValidity(''); return; }
  if (editingId) {
    if (editingId === BASE_SCENE.id) {
      const old = catalog.findIndex(item => item.id === editingId);
      const updated = { ...BASE_SCENE, ...(old >= 0 ? catalog[old] : {}), title, description, updated: new Date().toLocaleDateString('ar', { day: 'numeric', month: 'short' }) };
      if (old >= 0) catalog[old] = updated; else catalog.push(updated);
      $('#editorTitle').textContent = title; $('#projectLabel').textContent = title;
    } else {
      catalog = catalog.map(item => item.id === editingId ? { ...item, title, description, updated: new Date().toLocaleDateString('ar', { day: 'numeric', month: 'short' }) } : item);
    }
  } else {
    const id = `scene-${Date.now().toString(36)}`;
    catalog.push({ id, title, description, category: 'مشروع جديد', status: 'draft', updated: 'الآن', created: Date.now() });
    editingId = id; activeId = id;
  }
  persistCatalog(); closeModal('sceneModal');
  if (editingId && getScene(editingId)?.status === 'draft') { activeId = editingId; openFiles(); }
}
function closeModal(id) { $(`#${id}`)?.classList.add('hidden'); }
function db() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB unavailable'));
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open('interactive-scene-studio', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('videos')) database.createObjectStore('videos', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('assets')) database.createObjectStore('assets', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  return dbPromise;
}
async function idbRequest(storeName, mode, action) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
async function saveVideo(id, blob) {
  videoBlobCache.set(id, blob);
  try { await idbRequest('videos', 'readwrite', store => store.put({ id, blob, savedAt: Date.now(), type: blob.type })); } catch (error) { console.warn('Could not persist video in this browser', error); }
  renderCards();
  openVideo(id, blob);
}
async function getVideo(id) {
  if (videoBlobCache.has(id)) return videoBlobCache.get(id);
  try { const record = await idbRequest('videos', 'readonly', store => store.get(id)); if (record?.blob) { videoBlobCache.set(id, record.blob); return record.blob; } }
  catch { return null; }
  return null;
}
async function openVideo(id, providedBlob = null) {
  const scene = getScene(id); const blob = providedBlob || await getVideo(id);
  if (!blob) { window.dispatchEvent(new CustomEvent('studio:toast', { detail: 'افتح المشهد وصدّر الفيديو أولاً لمعاينته هنا.' })); return; }
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(blob);
  $('#videoTitle').textContent = `${scene?.title || 'المشهد'} · WebM`;
  $('#exportedVideo').src = videoUrl; $('#exportedVideo').load();
  $('#downloadVideo').href = videoUrl; $('#downloadVideo').download = `${slug(scene?.title || 'scene')}.webm`;
  $('#videoMeta').textContent = `${(blob.size / 1048576).toFixed(1)} MB · 1280 × 720 · 24 FPS`;
  $('#videoModal').classList.remove('hidden');
}
function slug(text) { return String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'scene'; }

async function renderFileList() {
  const scene = getScene(activeId) || BASE_SCENE;
  const customAssets = await idbRequest('assets', 'readonly', store => store.getAll()).catch(() => []);
  const projectAssets = customAssets.filter(asset => asset.sceneId === activeId);
  const defaults = scene.status === 'draft' ? [
    { name: 'README.md', type: 'Markdown', kind: 'md', description: 'وصف المشروع وملاحظات المشهد' },
    { name: 'scene.config.json', type: 'JSON', kind: 'json', description: 'بيانات إعدادات المشهد' },
  ] : FILES;
  const rows = [...defaults.map(file => ({ ...file, source: true })), ...projectAssets.map(asset => ({ ...asset, uploaded: true, kind: asset.name.split('.').pop() || 'file' }))];
  $('#fileList').innerHTML = rows.length ? rows.map((file, index) => `<div class="file-row"><span class="file-icon">${esc(file.kind || 'file')}</span><span class="file-name"><b>${esc(file.name)}</b><small>${esc(file.description || file.type || 'ملف مرفوع')}</small></span><span class="file-actions">${file.source ? `<button data-file-view="${index}">عرض</button><a href="${file.url}" download>تنزيل</a>` : `<button data-asset-view="${esc(file.key)}">عرض</button><button data-asset-download="${esc(file.key)}">تنزيل</button>`}</span></div>`).join('') : '<div class="empty-search">لا توجد ملفات بعد.</div>';
  $('#fileList').querySelectorAll('[data-file-view]').forEach(button => button.addEventListener('click', () => viewSource(rows[Number(button.dataset.fileView)])));
  $('#fileList').querySelectorAll('[data-asset-view]').forEach(button => button.addEventListener('click', () => viewAsset(button.dataset.assetView)));
  $('#fileList').querySelectorAll('[data-asset-download]').forEach(button => button.addEventListener('click', () => downloadAsset(button.dataset.assetDownload)));
}
async function viewSource(file) {
  $('#previewFileName').textContent = file.name; $('#previewFileContent').textContent = 'جارٍ تحميل الملف…'; $('#filePreview').classList.remove('hidden');
  try { const response = await fetch(file.url); if (!response.ok) throw new Error('فشل تحميل المصدر'); $('#previewFileContent').textContent = await response.text(); }
  catch { $('#previewFileContent').textContent = 'تعذّر جلب الملف من الخادم. يمكنك تنزيله من زر التنزيل.'; }
}
async function viewAsset(key) {
  const asset = await idbRequest('assets', 'readonly', store => store.get(key)); if (!asset) return;
  $('#previewFileName').textContent = asset.name; $('#filePreview').classList.remove('hidden');
  if (asset.type.startsWith('text/') || /\.(js|mjs|ts|css|html|json|md|glsl|vert|frag)$/i.test(asset.name)) $('#previewFileContent').textContent = await asset.blob.text();
  else $('#previewFileContent').textContent = `ملف ثنائي (${(asset.blob.size / 1024).toFixed(1)} KB). استخدم زر التنزيل لفتحه في التطبيق المناسب.`;
}
async function downloadAsset(key) {
  const asset = await idbRequest('assets', 'readonly', store => store.get(key)); if (!asset) return;
  const url = URL.createObjectURL(asset.blob); const link = document.createElement('a'); link.href = url; link.download = asset.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openFiles() { $('#sceneModal').classList.add('hidden'); $('#drawerScrim').classList.remove('hidden'); $('#filesDrawer').classList.remove('hidden'); renderFileList(); }
function closeFiles() { $('#filesDrawer').classList.add('hidden'); $('#drawerScrim').classList.add('hidden'); $('#filePreview').classList.add('hidden'); }
async function uploadFiles(files) {
  for (const file of files) {
    if (file.size > 80 * 1024 * 1024) { window.dispatchEvent(new CustomEvent('studio:toast', { detail: `${file.name} أكبر من 80 MB؛ تم تخطيه.` })); continue; }
    const id = `${activeId}:${Date.now().toString(36)}:${file.name}`;
    try { await idbRequest('assets', 'readwrite', store => store.put({ key: id, sceneId: activeId, name: file.name, type: file.type || 'application/octet-stream', blob: file, addedAt: Date.now() })); }
    catch { window.dispatchEvent(new CustomEvent('studio:toast', { detail: 'تعذّر حفظ الملف. تأكد من توفر مساحة تخزين في المتصفح.' })); }
  }
  renderFileList();
}

export function initStudio({ openEditor: openSceneCallback }) {
  updateCounts(); renderCards();
  $('#newSceneBtn').addEventListener('click', () => openSceneModal());
  $('#sceneGrid').addEventListener('click', event => { if (event.target.closest('.add-card')) return; if (event.target.closest('.scene-card') && !event.target.closest('[data-action]')) { const card = event.target.closest('.scene-card'); const scene = getScene(card.dataset.scene); if (scene?.status === 'ready') openSceneCallback(scene.id); else openSceneModal(scene?.id); } });
  $('#sceneSearch').addEventListener('input', event => { query = event.target.value.trim(); renderCards(); });
  document.querySelectorAll('.filter-chip').forEach(button => button.addEventListener('click', () => { filter = button.dataset.filter; document.querySelectorAll('.filter-chip').forEach(chip => chip.classList.toggle('active', chip === button)); renderCards(); }));
  $('#backToLibrary').addEventListener('click', openLibrary);
  $('#brandHome').addEventListener('click', event => { event.preventDefault(); openLibrary(); });
  $('#filesButton').addEventListener('click', () => { activeId = BASE_SCENE.id; openFiles(); });
  $('#saveSceneBtn').addEventListener('click', saveScene);
  $('#sceneNameInput').addEventListener('keydown', event => { if (event.key === 'Enter') saveScene(); });
  $('#modalFilesBtn').addEventListener('click', openFiles);
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
  document.querySelectorAll('.modal-backdrop').forEach(modal => modal.addEventListener('pointerdown', event => { if (event.target === modal) closeModal(modal.id); }));
  $('#closeFiles').addEventListener('click', closeFiles); $('#drawerScrim').addEventListener('click', closeFiles);
  $('#closeFilePreview').addEventListener('click', () => $('#filePreview').classList.add('hidden'));
  $('#assetUpload').addEventListener('change', event => { uploadFiles([...event.target.files]); event.target.value = ''; });
  $('#videoModal').querySelector('[data-close="videoModal"]').addEventListener('click', () => { $('#exportedVideo').pause(); closeModal('videoModal'); });
  $('#videoModal').addEventListener('pointerdown', event => { if (event.target.id === 'videoModal') { $('#exportedVideo').pause(); closeModal('videoModal'); } });
  $('#resetSettings').addEventListener('click', () => window.dispatchEvent(new Event('studio:reset-settings')));
  window.addEventListener('studio:open-scene', event => { activeId = event.detail.id; });
  window.addEventListener('studio:toast', event => { const toast = $('#toast'); toast.textContent = event.detail; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 4200); });
  window.addEventListener('studio:video-saved', event => saveVideo(event.detail.id, event.detail.blob));
  window.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#sceneSearch').focus(); }
    if (event.key === 'Escape') { closeFiles(); document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(modal => closeModal(modal.id)); }
  });
  return { openEditor, openLibrary, getVideo };
}
