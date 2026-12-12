// 漫画与图文复习库（学生严格锁年级阅读 + 老师双模式发布与 WebP 压缩）
import { GRADES, SUBJECTS, getGradeLabel, getGradeShort, formatTimeAgo } from './config.js';
import { getState, saveMaterial, deleteMaterial, uploadCompressedImage, resolveMediaUrl, recordMaterialRead } from './storage-adapter.js';
import { compressImageToWebP } from './image-compressor.js';

let studentSubjectFilter = 'ALL';
let teacherGradeFilter = 'ALL';
let teacherSubjectFilter = 'ALL';
let draftPages = [];
let editingMaterialId = null;
let publisherMode = 'comic'; // 'comic' | 'note'

// ==================== 学生端复习库（严格锁定本年级） ====================
export async function renderStudentLibrary(container, user, showToast) {
  const s = getState();
  const lockedGrade = user.grade;
  const list = s.materials.filter(m => m.published && m.grade === lockedGrade && (studentSubjectFilter === 'ALL' || m.subject === studentSubjectFilter));
  const readMap = s.gameStats[user.uid]?.readMaterialIds || {};

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">📖 复习大厅</div>
        <div class="locked-grade-banner">🔒 已锁定年级：${getGradeLabel(lockedGrade)}</div>
      </div>

      <div class="filter-bar" id="stuSubjFilter">
        <button class="chip ${studentSubjectFilter === 'ALL' ? 'active' : ''}" data-subj="ALL">🌟 全部科目</button>
        ${SUBJECTS.map(sb => `<button class="chip ${studentSubjectFilter === sb.id ? 'active' : ''}" data-subj="${sb.id}">${sb.icon} ${sb.label}</button>`).join('')}
      </div>

      <div class="cards-grid" id="stuMaterialGrid">
        ${list.length === 0 ? `<div style="grid-column:1/-1;text-align:center;padding:48px 16px;color:var(--text-muted);font-weight:800;">该科目暂时还没有发布复习资料，去看看其他科目吧～</div>` : ''}
      </div>
    </div>
  `;

  container.querySelectorAll('#stuSubjFilter .chip').forEach(btn => {
    btn.addEventListener('click', () => {
      studentSubjectFilter = btn.dataset.subj;
      renderStudentLibrary(container, user, showToast);
    });
  });

  const grid = container.querySelector('#stuMaterialGrid');
  for (const mat of list) {
    const coverSrc = mat.coverUrl ? await resolveMediaUrl(mat.coverUrl) : (mat.pages?.[0]?.url ? await resolveMediaUrl(mat.pages[0].url) : '');
    const isRead = !!readMap[mat.id];
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      ${coverSrc ? `<img class="material-cover" src="${coverSrc}" alt="cover" />` : `<div class="material-cover" style="display:flex;align-items:center;justify-content:center;font-size:48px;">${mat.mode === 'comic' ? '🎨' : '📝'}</div>`}
      <div class="tag-row">
        <span class="mini-tag student">${mat.subject}</span>
        <span class="mini-tag">${mat.mode === 'comic' ? `🖼️ 漫画 (${mat.pages?.length || 0}页)` : '📝 图文笔记'}</span>
        ${isRead ? `<span class="mini-tag both">✅ 已读</span>` : ''}
      </div>
      <div class="item-title">${mat.title}</div>
      <div style="font-size:12px;color:var(--text-muted);font-weight:700;">发布者：${mat.authorName || '老师'} · ${formatTimeAgo(mat.createdAt)}</div>
      <button class="btn btn-primary" style="width:100%;margin-top:auto;">📖 立即翻阅</button>
    `;
    card.querySelector('button').addEventListener('click', () => openMaterialReader(mat, user, () => {
      if (showToast) showToast('✅ 已记录本篇复习阅读！');
      renderStudentLibrary(container, user, showToast);
    }));
    grid.appendChild(card);
  }
}

export async function openMaterialReader(mat, user, onMarkedRead) {
  const overlay = document.createElement('div');
  overlay.className = 'reader-overlay';

  let bodyHtml = '';
  if (mat.mode === 'comic') {
    const resolvedPages = [];
    for (const p of (mat.pages || [])) {
      resolvedPages.push({ url: await resolveMediaUrl(p.url), caption: p.caption || '' });
    }
    bodyHtml = `
      <div class="comic-stream">
        ${resolvedPages.map((p, idx) => `
          <div class="comic-page-wrap">
            <img class="comic-page-img" src="${p.url}" alt="第 ${idx + 1} 页" title="点击放大/缩小" />
            ${p.caption ? `<div class="comic-page-caption">第 ${idx + 1} 页：${p.caption}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  } else {
    bodyHtml = `<article class="note-article">${mat.richContent || '<p>暂无正文内容</p>'}</article>`;
  }

  overlay.innerHTML = `
    <div class="reader-topbar">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-red btn-sm" id="btnCloseReader">⬅️ 返回列表</button>
        <span style="font-weight:900;font-size:16px;">${mat.title}</span>
      </div>
      <div class="tag-row">
        <span class="mini-tag student">${getGradeShort(mat.grade)}</span>
        <span class="mini-tag both">${mat.subject}</span>
        ${mat.mode === 'comic' ? `<span class="mini-tag">点击图片可放大查看</span>` : ''}
      </div>
    </div>
    <div class="reader-body">${bodyHtml}</div>
  `;

  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  overlay.querySelectorAll('.comic-page-img').forEach(img => {
    img.addEventListener('click', () => img.classList.toggle('zoomed'));
  });

  let readTimer = null;
  if (user && user.role === 'student') {
    readTimer = setTimeout(() => {
      recordMaterialRead(user.uid, mat.id);
      if (onMarkedRead) onMarkedRead();
    }, 3000);
  }

  overlay.querySelector('#btnCloseReader').addEventListener('click', () => {
    if (readTimer) clearTimeout(readTimer);
    overlay.remove();
    document.body.style.overflow = '';
  });
}

// ==================== 老师端：漫画与图文笔记发布器 ====================
export async function renderTeacherMaterialsPanel(container, user, showToast) {
  const s = getState();
  const filtered = s.materials.filter(m =>
    (teacherGradeFilter === 'ALL' || m.grade === teacherGradeFilter) &&
    (teacherSubjectFilter === 'ALL' || m.subject === teacherSubjectFilter)
  );

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">🖼️ 漫画与图文笔记发布器</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn ${publisherMode === 'comic' ? 'btn-yellow' : ''}" id="btnModeComic">🎨 漫画/图集模式</button>
          <button class="btn ${publisherMode === 'note' ? 'btn-yellow' : ''}" id="btnModeNote">📝 图文笔记模式</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:14px;">
        <div>
          <label class="field-label">资料标题</label>
          <input class="input" id="matTitle" placeholder="例如：四年级科学 · 光的反射漫画笔记" />
        </div>
        <div>
          <label class="field-label">目标年级（严格隔离给该年级）</label>
          <select class="select" id="matGrade">
            ${GRADES.map(g => `<option value="${g.id}">${g.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field-label">所属科目</label>
          <select class="select" id="matSubject">
            ${SUBJECTS.map(sb => `<option value="${sb.id}">${sb.icon} ${sb.label}</option>`).join('')}
          </select>
        </div>
      </div>

      <div id="comicEditorZone" class="${publisherMode === 'comic' ? '' : 'hidden'}">
        <div style="border:3px dashed var(--border-color);border-radius:18px;padding:18px;background:#FFFBF2;text-align:center;margin-bottom:14px;">
          <div style="font-size:15px;font-weight:900;margin-bottom:6px;">📤 批量选择多张漫画/笔记照片（自动压缩为 WebP，省流 60%+）</div>
          <input type="file" id="comicFilesInput" accept="image/*" multiple style="display:none;" />
          <button class="btn btn-green" id="btnPickComicFiles">➕ 选择图片批量上传</button>
          <div id="compressStatus" style="font-size:12.5px;color:var(--text-muted);margin-top:8px;font-weight:700;"></div>
        </div>
        <div id="draftPagesList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:14px;"></div>
      </div>

      <div id="noteEditorZone" class="${publisherMode === 'note' ? '' : 'hidden'}">
        <div class="rte-toolbar">
          <button class="btn btn-sm" data-cmd="bold"><b>B</b></button>
          <button class="btn btn-sm" data-cmd="italic"><i>I</i></button>
          <button class="btn btn-sm" data-cmd="insertUnorderedList">• 列表</button>
          <button class="btn btn-sm" data-cmd="formatBlock" data-val="h3">H3 标题</button>
          <button class="btn btn-sm btn-green" id="btnInsertNoteImg">🖼️ 插入压缩图片</button>
          <input type="file" id="noteImgInput" accept="image/*" style="display:none;" />
        </div>
        <div class="rte-editor" id="noteRichEditor" contenteditable="true" placeholder="在这里编写图文笔记..."></div>
      </div>

      <div style="display:flex;gap:10px;margin-top:16px;justify-content:flex-end;">
        <button class="btn" id="btnResetMatForm">清空重置</button>
        <button class="btn btn-primary" id="btnPublishMat">🚀 发布到学生端</button>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title" style="background:var(--accent-green);">📚 已发布资料库 (${filtered.length})</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <select class="select" id="filterTeacherGrade" style="width:auto;">
            <option value="ALL">全部年级</option>
            ${GRADES.map(g => `<option value="${g.id}" ${teacherGradeFilter === g.id ? 'selected' : ''}>${g.short}</option>`).join('')}
          </select>
          <select class="select" id="filterTeacherSubj" style="width:auto;">
            <option value="ALL">全部科目</option>
            ${SUBJECTS.map(sb => `<option value="${sb.id}" ${teacherSubjectFilter === sb.id ? 'selected' : ''}>${sb.label}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="cards-grid" id="teacherMaterialsGrid"></div>
    </div>
  `;

  // 绑定模式切换
  container.querySelector('#btnModeComic').addEventListener('click', () => { publisherMode = 'comic'; renderTeacherMaterialsPanel(container, user, showToast); });
  container.querySelector('#btnModeNote').addEventListener('click', () => { publisherMode = 'note'; renderTeacherMaterialsPanel(container, user, showToast); });

  // 渲染草稿页列表
  async function renderDraftPages() {
    const box = container.querySelector('#draftPagesList');
    if (!box) return;
    box.innerHTML = '';
    for (let i = 0; i < draftPages.length; i++) {
      const p = draftPages[i];
      const src = await resolveMediaUrl(p.url);
      const card = document.createElement('div');
      card.style.cssText = 'background:#FFFDF9;border:2.5px solid var(--border-color);border-radius:14px;padding:8px;display:flex;flex-direction:column;gap:6px;';
      card.innerHTML = `
        <img src="${src}" style="width:100%;height:120px;object-fit:cover;border-radius:10px;border:1.5px solid #DDD;" />
        <input class="input" style="padding:5px 8px;font-size:12px;" placeholder="第 ${i + 1} 页说明(可选)" value="${p.caption || ''}" />
        <div style="display:flex;gap:4px;justify-content:space-between;">
          <button class="btn btn-sm" data-act="up" ${i === 0 ? 'disabled' : ''}>⬅️</button>
          <button class="btn btn-sm" data-act="down" ${i === draftPages.length - 1 ? 'disabled' : ''}>➡️</button>
          <button class="btn btn-sm btn-red" data-act="del">🗑️</button>
        </div>
      `;
      card.querySelector('input').addEventListener('input', (e) => { draftPages[i].caption = e.target.value; });
      card.querySelector('[data-act="up"]').addEventListener('click', () => { [draftPages[i - 1], draftPages[i]] = [draftPages[i], draftPages[i - 1]]; renderDraftPages(); });
      card.querySelector('[data-act="down"]').addEventListener('click', () => { [draftPages[i + 1], draftPages[i]] = [draftPages[i], draftPages[i + 1]]; renderDraftPages(); });
      card.querySelector('[data-act="del"]').addEventListener('click', () => { draftPages.splice(i, 1); renderDraftPages(); });
      box.appendChild(card);
    }
  }
  await renderDraftPages();

  // 批量上传漫画图 + 自动 WebP 压缩
  const fileInput = container.querySelector('#comicFilesInput');
  container.querySelector('#btnPickComicFiles').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    if (!files.length) return;
    const statusEl = container.querySelector('#compressStatus');
    let savedTotal = 0;
    for (let idx = 0; idx < files.length; idx++) {
      statusEl.textContent = `正在压缩并上传第 ${idx + 1} / ${files.length} 张...`;
      const res = await compressImageToWebP(files[idx]);
      const url = await uploadCompressedImage(res);
      draftPages.push({ url, caption: '' });
      savedTotal += Math.max(0, res.originalKB - res.compressedKB);
    }
    statusEl.textContent = `✅ 已添加 ${files.length} 张 WebP 图片，累计节省体积约 ${savedTotal} KB！`;
    fileInput.value = '';
    await renderDraftPages();
  });

  // 富文本工具栏
  container.querySelectorAll('.rte-toolbar [data-cmd]').forEach(b => {
    b.addEventListener('click', () => {
      document.execCommand(b.dataset.cmd, false, b.dataset.val || null);
      container.querySelector('#noteRichEditor').focus();
    });
  });
  const noteImgInput = container.querySelector('#noteImgInput');
  container.querySelector('#btnInsertNoteImg').addEventListener('click', () => noteImgInput.click());
  noteImgInput.addEventListener('change', async () => {
    const f = noteImgInput.files?.[0];
    if (!f) return;
    const res = await compressImageToWebP(f);
    const editor = container.querySelector('#noteRichEditor');
    editor.innerHTML += `<p><img src="${res.dataUrl}" alt="插图" /></p>`;
    showToast(`✅ 图片已压缩 ${res.ratio}%（${res.originalKB}KB → ${res.compressedKB}KB）并插入正文！`);
    noteImgInput.value = '';
  });

  container.querySelector('#btnResetMatForm').addEventListener('click', () => {
    editingMaterialId = null;
    draftPages = [];
    renderTeacherMaterialsPanel(container, user, showToast);
  });

  container.querySelector('#btnPublishMat').addEventListener('click', () => {
    const title = container.querySelector('#matTitle').value.trim();
    const grade = container.querySelector('#matGrade').value;
    const subject = container.querySelector('#matSubject').value;
    if (!title) return alert('请填写资料标题！');
    if (publisherMode === 'comic' && draftPages.length === 0) return alert('请至少上传 1 张漫画/图集图片！');
    const richContent = container.querySelector('#noteRichEditor').innerHTML.trim();
    if (publisherMode === 'note' && !richContent) return alert('请填写笔记内容！');

    saveMaterial({
      id: editingMaterialId || undefined,
      title,
      grade,
      subject,
      mode: publisherMode,
      coverUrl: publisherMode === 'comic' ? (draftPages[0]?.url || '') : '',
      pages: publisherMode === 'comic' ? [...draftPages] : [],
      richContent: publisherMode === 'note' ? richContent : '',
      authorName: user.name
    });
    editingMaterialId = null;
    draftPages = [];
    showToast(`🎉 已发布到【${getGradeShort(grade)} · ${subject}】复习库！`);
    renderTeacherMaterialsPanel(container, user, showToast);
  });

  container.querySelector('#filterTeacherGrade').addEventListener('change', (e) => { teacherGradeFilter = e.target.value; renderTeacherMaterialsPanel(container, user, showToast); });
  container.querySelector('#filterTeacherSubj').addEventListener('change', (e) => { teacherSubjectFilter = e.target.value; renderTeacherMaterialsPanel(container, user, showToast); });

  // 渲染已发布列表
  const listGrid = container.querySelector('#teacherMaterialsGrid');
  for (const mat of filtered) {
    const coverSrc = mat.coverUrl ? await resolveMediaUrl(mat.coverUrl) : '';
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      ${coverSrc ? `<img class="material-cover" src="${coverSrc}" alt="cover" />` : `<div class="material-cover" style="display:flex;align-items:center;justify-content:center;font-size:44px;">${mat.mode === 'comic' ? '🎨' : '📝'}</div>`}
      <div class="tag-row">
        <span class="mini-tag student">${getGradeShort(mat.grade)}</span>
        <span class="mini-tag both">${mat.subject}</span>
        <span class="mini-tag">${mat.mode === 'comic' ? `${mat.pages?.length || 0}页漫画` : '图文笔记'}</span>
      </div>
      <div class="item-title">${mat.title}</div>
      <div style="display:flex;gap:8px;margin-top:auto;">
        <button class="btn btn-sm btn-primary" style="flex:1;" data-act="preview">👁️ 预览</button>
        <button class="btn btn-sm btn-red" data-act="delete">🗑️ 删除</button>
      </div>
    `;
    card.querySelector('[data-act="preview"]').addEventListener('click', () => openMaterialReader(mat, user));
    card.querySelector('[data-act="delete"]').addEventListener('click', () => {
      if (confirm(`确定删除《${mat.title}》吗？`)) {
        deleteMaterial(mat.id);
        showToast('🗑️ 已删除资料');
        renderTeacherMaterialsPanel(container, user, showToast);
      }
    });
    listGrid.appendChild(card);
  }
}
