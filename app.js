/* AI 个人档案 · 前端渲染
   - 首屏内容来自内嵌 profile.json
   - GitHub 实时动态直接请求公开 API；失败时回退到 github_snapshot.json
   - 无外部依赖。所有数据文本都经过 HTML 转义。 */
(function () {
  'use strict';

  /* ---------- 基础工具 ---------- */

  var byId = function (id) { return document.getElementById(id); };
  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return ESC_MAP[ch]; });
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function setText(id, value) {
    var el = byId(id);
    if (el) el.textContent = value == null ? '' : String(value);
    return el;
  }

  function setHTML(id, html) {
    var el = byId(id);
    if (el) el.innerHTML = html;
    return el;
  }

  function readJSON(id) {
    var el = byId(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || '');
    } catch (error) {
      if (window.console && console.warn) console.warn('无法解析内嵌数据：#' + id, error);
      return null;
    }
  }

  function safeHttps(value, fallback) {
    try {
      var url = new URL(String(value), 'https://1zhixiaoxiaoliang.github.io/');
      if (url.protocol === 'https:') return url.href;
    } catch (error) { /* invalid URL */ }
    return fallback || '';
  }

  var profile = readJSON('profile-data');
  var snapshot = readJSON('github-snapshot') || {};
  if (!profile || typeof profile !== 'object') {
    setText('hero-lede', '档案数据没有成功载入。请直接阅读 AI_PROFILE.md 或稍后刷新页面。');
    return;
  }

  var ident = profile.identity || {};
  var links = profile.links || {};
  var statusLabels = profile.status_labels || {};
  var projects = asArray(profile.projects);
  var projectMap = {};
  projects.forEach(function (project) { if (project && project.id) projectMap[project.id] = project; });
  var handle = String(ident.handle || (snapshot.user && snapshot.user.login) || '1zhixiaoxiaoliang');

  /* ---------- 时间（北京时间） ---------- */

  var dateFormatter = null;
  var timeFormatter = null;
  try {
    dateFormatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
    });
    timeFormatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
  } catch (error) { /* 极旧浏览器回退到本地时间 */ }

  function partsMap(formatter, date) {
    var out = {};
    try {
      formatter.formatToParts(date).forEach(function (part) {
        if (part.type !== 'literal') out[part.type] = part.value;
      });
    } catch (error) { /* ignore */ }
    return out;
  }

  function isDate(value) {
    return !Number.isNaN(new Date(value).getTime());
  }

  function cnDate(value) {
    if (!isDate(value)) return String(value || '—');
    var date = new Date(value);
    if (!dateFormatter) {
      return date.getFullYear() + '.' + String(date.getMonth() + 1).padStart(2, '0') + '.' + String(date.getDate()).padStart(2, '0');
    }
    var p = partsMap(dateFormatter, date);
    return (p.year || '') + '.' + (p.month || '') + '.' + (p.day || '');
  }

  function cnTime(value) {
    if (!isDate(value)) return '';
    var date = new Date(value);
    if (!timeFormatter) {
      return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
    }
    var p = partsMap(timeFormatter, date);
    return (p.hour || '00') + ':' + (p.minute || '00');
  }

  function cnDateTime(value) {
    if (!isDate(value)) return String(value || '—');
    return cnDate(value) + ' ' + cnTime(value);
  }

  function dottedDate(value) {
    return String(value || '').replace(/-/g, '.');
  }

  /* ---------- 首屏与档案内容 ---------- */

  function initialsFor(value) {
    var cleaned = String(value || '').replace(/[^a-zA-Z0-9]/g, '');
    return (cleaned.slice(0, 2) || 'AI').toUpperCase();
  }

  function starterPrompt() {
    return [
      '你现在要与 ' + handle + ' 协作。请先读取：',
      '1. AI 速读档案：' + (links.ai_profile || ''),
      '2. 结构化档案：' + (links.profile_raw || ''),
      '把其中的“沟通方式”“创作习惯”“做事风格”“红线”和“当前重点”当作协作偏好；' +
        '如果和最新用户要求冲突，以最新要求为准。先用 1–2 句话复述目标与限制，然后直接开始最小下一步。'
    ].join('\n');
  }

  function renderIdentity() {
    var displayName = ident.display_name || handle;
    var title = ident.title || '公开 AI 个人档案';
    var pageTitle = displayName + ' · AI 个人档案';
    document.title = pageTitle;

    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', (ident.summary || title) + ' ' + (ident.tagline || ''));

    var brandSmall = document.querySelector('.brand-text small');
    if (brandSmall) brandSmall.textContent = handle;

    setText('hero-lede', ident.summary || '');
    setText('hero-tagline', ident.tagline || '');
    setText('scope-note', ident.scope_note || '');

    var updated = byId('hero-updated');
    if (updated) {
      updated.textContent = cnDateTime(profile.updated_at);
      updated.setAttribute('datetime', profile.updated_at || '');
    }

    var language = ident.primary_language || 'zh-CN';
    setText('hero-language', language === 'zh-CN' ? '简体中文' : language);

    var titleParts = String(ident.title || '').split(/\s*·\s*/).filter(Boolean);
    setText('folder-title', titleParts[0] || ident.title || 'AI 个人档案');
    var subtitleEl = setText('folder-subtitle', titleParts.slice(1).join(' · '));
    if (subtitleEl) subtitleEl.style.display = titleParts.length > 1 ? '' : 'none';
    setText('folder-name', handle);

    var keywords = asArray(ident.keywords);
    var shownKeywords = keywords.slice(0, 4);
    var keywordHTML = shownKeywords.map(function (keyword) {
      return '<span class="paper-tag">' + esc(keyword) + '</span>';
    }).join('');
    if (keywords.length > 4) keywordHTML += '<span class="paper-tag">+' + (keywords.length - 4) + '</span>';
    setHTML('folder-tags', keywordHTML);

    var quickRead = asArray(profile.quick_read);
    var habits = asArray(profile.creative_habits);
    var workingStyle = asArray(profile.working_style);
    setText('stat-habits', String(habits.length).padStart(2, '0'));
    setText('stat-style', String(workingStyle.length).padStart(2, '0'));
    setText('stat-projects', String(projects.length).padStart(2, '0'));

    try {
      setText('footer-year', new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(new Date()));
    } catch (error) {
      setText('footer-year', String(new Date().getFullYear()));
    }

    setHTML('quick-read', quickRead.map(function (item) {
      return '<li><span>' + esc(item) + '</span></li>';
    }).join(''));

    var talkItems = asArray(profile.communication);
    setHTML('communication-list', talkItems.map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join(''));
    var talkBlock = document.querySelector('.talk-block');
    if (talkBlock && !talkItems.length) talkBlock.style.display = 'none';
  }

  function renderFocus() {
    var focusItems = asArray(profile.current_focus);
    var html = focusItems.map(function (focus) {
      var project = projectMap[focus.project_id];
      var projectName = project ? project.name : (focus.project_id || '近况');
      return '<article class="focus-card">' +
        '<div class="focus-top">' +
          '<span class="focus-project">' + esc(projectName) + '</span>' +
          '<time class="focus-updated" datetime="' + esc(focus.updated || '') + '">' + esc(dottedDate(focus.updated)) + '</time>' +
        '</div>' +
        '<h4>' + esc(focus.title) + '</h4>' +
        '<p class="focus-summary">' + esc(focus.summary) + '</p>' +
        '<div class="focus-next"><span>NEXT SMALL STEP / 下一步</span><p>' + esc(focus.next_step) + '</p></div>' +
      '</article>';
    }).join('');
    setHTML('focus-list', html || '<p class="focus-empty">当前没有标注重心，可以查看时间线了解进展。</p>');
  }

  function renderHabits() {
    var habits = asArray(profile.creative_habits);
    setText('habits-side', '从真实协作里长出来的 ' + habits.length + ' 条习惯。知道它们，你就知道该怎么给方案、怎么交付。');
    var html = habits.map(function (habit, index) {
      return '<article class="habit-card" data-index="' + String(index + 1).padStart(2, '0') + '">' +
        '<div class="habit-head">' +
          '<span class="habit-id">' + esc(habit.id) + '</span>' +
          '<span class="habit-label">创作习惯</span>' +
        '</div>' +
        '<h3>' + esc(habit.title) + '</h3>' +
        '<p class="habit-summary">' + esc(habit.summary) + '</p>' +
        '<div class="habit-apply"><span>怎么配合 / HOW TO HELP</span>' + esc(habit.how_to_apply) + '</div>' +
        '<div class="habit-keywords">' + asArray(habit.keywords).map(function (keyword) {
          return '<span class="habit-keyword">' + esc(keyword) + '</span>';
        }).join('') + '</div>' +
      '</article>';
    }).join('');
    setHTML('habit-grid', html);
  }

  function renderWork() {
    setHTML('style-list', asArray(profile.working_style).map(function (item) {
      return '<div class="style-item">' +
        '<div class="style-id">' + esc(item.id) + '</div>' +
        '<div><h4>' + esc(item.title) + '</h4><p>' + esc(item.summary) + '</p></div>' +
      '</div>';
    }).join(''));

    setHTML('protocol-list', asArray(profile.collaboration_protocol).map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join(''));

    setHTML('avoid-list', asArray(profile.avoid).map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join(''));

    var principles = profile.creative_principles || {};
    setText('principles-title', principles.title || '做游戏时反复回到的判断');
    setText('principles-note', principles.note || '');
    setHTML('principles-list', asArray(principles.items).map(function (item) {
      return '<li><span>' + esc(item) + '</span></li>';
    }).join(''));
  }

  function projectCardHTML(project, index, compact) {
    var status = String(project.status || '');
    var statusClass = status.replace(/[^a-z-]/g, '');
    var statusLabel = statusLabels[status] || status || '未标注';
    var highlights = asArray(project.highlights);
    var tech = asArray(project.tech);
    var projectLinks = asArray(project.links).map(function (link) {
      var href = safeHttps(link.url, '');
      if (!href) return '';
      return '<a class="project-link' + (link.primary ? ' is-primary' : '') + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
        '<span>' + esc(link.label || '打开') + '</span><span aria-hidden="true">↗</span></a>';
    }).join('');

    return '<article class="project-card' + (compact ? ' is-compact' : '') + '">' +
      '<div class="project-top">' +
        '<span class="project-no">PROJECT / ' + String(index + 1).padStart(2, '0') + '</span>' +
        '<span class="status-pill status-' + esc(statusClass) + '">' + esc(statusLabel) + '</span>' +
      '</div>' +
      '<h3>' + esc(project.name || '未命名项目') + '</h3>' +
      '<p class="project-kind">' + esc(project.kind || '') + (project.period ? '　·　' + esc(project.period) : '') + '</p>' +
      '<p class="project-summary">' + esc(project.summary || '') + '</p>' +
      (highlights.length ? '<ul class="project-highlights">' + highlights.map(function (item) {
        return '<li>' + esc(item) + '</li>';
      }).join('') + '</ul>' : '') +
      (tech.length ? '<div class="project-tech">' + tech.map(function (item) {
        return '<span class="tech-chip">' + esc(item) + '</span>';
      }).join('') + '</div>' : '') +
      (projectLinks ? '<div class="project-links">' + projectLinks + '</div>' : '') +
      (project.notes ? '<details class="project-note"><summary>边界与备注</summary><p>' + esc(project.notes) + '</p></details>' : '') +
    '</article>';
  }

  function renderProjects() {
    var featured = projects.filter(function (project) { return project.featured; });
    var lead = featured.length ? featured : projects;
    var more = featured.length ? projects.filter(function (project) { return !project.featured; }) : [];

    setHTML('project-grid', lead.map(function (project) {
      return projectCardHTML(project, projects.indexOf(project), false);
    }).join(''));
    setHTML('project-more', more.map(function (project) {
      return projectCardHTML(project, projects.indexOf(project), true);
    }).join(''));
  }

  var TIMELINE_ORDER = ['done', 'ongoing', 'planned', 'paused', 'archived'];
  var timelineFilter = 'all';
  var timelineEvents = asArray(profile.timeline).slice().sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  });

  function statusLabel(status) {
    return statusLabels[status] || status;
  }

  function renderTimelineControls() {
    var present = TIMELINE_ORDER.filter(function (status) {
      return timelineEvents.some(function (event) { return event.status === status; });
    });
    var html = '<button class="filter-btn" type="button" data-filter="all" aria-pressed="' + (timelineFilter === 'all' ? 'true' : 'false') + '">' +
      '全部<span>' + timelineEvents.length + '</span></button>';
    present.forEach(function (status) {
      var count = timelineEvents.filter(function (event) { return event.status === status; }).length;
      html += '<button class="filter-btn" type="button" data-filter="' + esc(status) + '" aria-pressed="' + (timelineFilter === status ? 'true' : 'false') + '">' +
        esc(statusLabel(status)) + '<span>' + count + '</span></button>';
    });
    setHTML('timeline-controls', html);
  }

  function renderTimeline() {
    var events = timelineEvents.filter(function (event) {
      return timelineFilter === 'all' || event.status === timelineFilter;
    });
    if (!events.length) {
      setHTML('timeline-list', '<li class="timeline-empty">这个状态下暂时没有记录。</li>');
      return;
    }
    setHTML('timeline-list', events.map(function (event) {
      var parts = String(event.date || '').split('-');
      var year = parts[0] || '';
      var monthDay = parts.length >= 3 ? parts[1] + '.' + parts[2] : String(event.date || '');
      var projectNames = asArray(event.project_ids).map(function (id) {
        var project = projectMap[id];
        return project ? project.name : id;
      }).filter(Boolean);
      var tags = asArray(event.tags);
      var status = String(event.status || '');
      return '<li class="timeline-item" data-status="' + esc(status) + '">' +
        '<div class="timeline-date"><span class="timeline-year">' + esc(year) + '</span><strong>' + esc(monthDay) + '</strong></div>' +
        '<div class="timeline-node" aria-hidden="true"><span class="timeline-dot"></span></div>' +
        '<div class="timeline-body">' +
          '<div class="timeline-meta">' +
            '<span class="timeline-status tl-' + esc(status) + '">' + esc(statusLabel(status)) + '</span>' +
            (projectNames.length ? '<span class="timeline-projects">' + esc(projectNames.join(' · ')) + '</span>' : '') +
          '</div>' +
          '<h3>' + esc(event.title) + '</h3>' +
          '<p class="timeline-summary">' + esc(event.summary) + '</p>' +
          (tags.length ? '<div class="timeline-tags">' + tags.map(function (tag) {
            return '<span class="timeline-tag">#' + esc(tag) + '</span>';
          }).join('') + '</div>' : '') +
          (event.source ? '<span class="timeline-source">来源 / ' + esc(event.source) + '</span>' : '') +
        '</div>' +
      '</li>';
    }).join(''));
  }

  function renderNotes() {
    setHTML('open-questions', asArray(profile.open_questions).map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join('') || '<li>目前没有列出待确认事项。</li>');

    setHTML('sources-list', asArray(profile.sources).map(function (source) {
      var href = source.url ? safeHttps(source.url, '') : '';
      var label = esc(source.label || '来源');
      var labelHTML = href
        ? '<a class="source-label" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + label + ' <span aria-hidden="true">↗</span></a>'
        : '<span class="source-label">' + label + '</span>';
      return '<li>' + labelHTML + (source.note ? '<span class="source-note">' + esc(source.note) + '</span>' : '') + '</li>';
    }).join(''));

    var maintenance = profile.maintenance || {};
    setText('maintenance-auto', maintenance.auto_sync || '');
    setText('maintenance-manual', maintenance.manual_update || '');
    setHTML('maintenance-rules', asArray(maintenance.rules).map(function (rule) {
      return '<li>' + esc(rule) + '</li>';
    }).join(''));
  }

  /* ---------- GitHub 实时动态 ---------- */

  var LIVE_EVENT_LABELS = {
    PushEvent: '提交', CreateEvent: '创建', DeleteEvent: '删除', PullRequestEvent: 'PR',
    IssuesEvent: 'Issue', ReleaseEvent: '发布', WatchEvent: 'Star', ForkEvent: 'Fork', PublicEvent: '公开'
  };
  var REF_TYPE_LABELS = { branch: '分支', tag: '标签', repository: '仓库' };
  var liveBusy = false;

  function shortRef(ref) {
    return String(ref || '').replace(/^refs\/heads\//, '').replace(/^refs\/tags\//, '') || 'main';
  }

  function summarizeEvent(type, payload, repoName) {
    payload = payload || {};
    repoName = repoName || 'repository';
    if (type === 'PushEvent') {
      var ref = shortRef(payload.ref);
      var commits = Array.isArray(payload.commits) ? payload.commits : [];
      var count = Number(payload.size || commits.length || 0);
      var message = '';
      if (commits.length) {
        var last = commits[commits.length - 1];
        message = String((last && last.message) || '').split('\n')[0].trim();
      }
      var action = count ? ('向 ' + ref + ' 推送了 ' + count + ' 个提交') : ('推送到 ' + ref);
      return message ? action + '：' + message.slice(0, 90) : action + '（' + repoName + '）';
    }
    if (type === 'CreateEvent') {
      var refType = payload.ref_type || '资源';
      var createdRef = payload.ref || payload.master_branch || '';
      var typeLabel = REF_TYPE_LABELS[refType] || refType;
      if (refType === 'repository') return '创建了公开仓库 ' + repoName;
      return createdRef ? ('创建了' + typeLabel + ' ' + createdRef) : ('创建了一个' + typeLabel);
    }
    if (type === 'DeleteEvent') {
      var delType = payload.ref_type || '资源';
      var delLabel = REF_TYPE_LABELS[delType] || delType;
      var delRef = payload.ref || '';
      return ('删除了' + delLabel + ' ' + delRef).trim();
    }
    if (type === 'PullRequestEvent') {
      var pr = payload.pull_request || {};
      return 'Pull Request #' + (payload.number || '?') + ' ' + (payload.action || '更新') + '：' + (pr.title || '');
    }
    if (type === 'IssuesEvent') {
      var issue = payload.issue || {};
      return 'Issue #' + (payload.number || '?') + ' ' + (payload.action || '更新') + '：' + (issue.title || '');
    }
    if (type === 'ReleaseEvent') {
      var release = payload.release || {};
      return 'Release ' + (payload.action || '更新') + '：' + (release.name || release.tag_name || '');
    }
    if (type === 'WatchEvent') return '给 ' + repoName + ' 点了 Star';
    if (type === 'ForkEvent') return 'Fork 了 ' + repoName;
    if (type === 'PublicEvent') return '公开了仓库 ' + repoName;
    return repoName + ' · ' + type;
  }

  function normalizeEvent(raw) {
    var type = String(raw.type || '');
    var repoName = (raw.repo && raw.repo.name) || '';
    var repoUrl = repoName ? 'https://github.com/' + repoName : 'https://github.com';
    return {
      id: raw.id || (type + '-' + (raw.created_at || '') + '-' + repoName),
      type: type,
      type_label: LIVE_EVENT_LABELS[type] || type || '动态',
      created_at: raw.created_at || '',
      repo_name: repoName,
      repo_url: repoUrl,
      summary: summarizeEvent(type, raw.payload, repoName),
      url: repoUrl
    };
  }

  function normalizeEvents(rawList) {
    return rawList.filter(function (item) { return item && typeof item === 'object'; }).map(normalizeEvent)
      .sort(function (a, b) { return String(b.created_at || '').localeCompare(String(a.created_at || '')); });
  }

  function setLiveState(state, label, detail) {
    var stateEl = byId('live-state');
    if (stateEl) stateEl.setAttribute('data-state', state);
    setText('live-state-label', label);
    setText('live-state-detail', detail);
  }

  function setFolderLive(state, text) {
    var box = document.querySelector('.folder-live');
    if (box) {
      box.classList.toggle('is-live', state === 'live');
      box.classList.toggle('is-fallback', state === 'fallback');
      box.classList.toggle('is-error', state === 'error');
    }
    setText('folder-live-text', text);
  }

  function liveStateDetail(events, mode) {
    if (mode === 'live') return '来自 GitHub API · ' + events.length + ' 条公开事件';
    if (mode === 'snapshot') return '显示内嵌的小时快照 · ' + events.length + ' 条';
    return '等待 GitHub 返回数据';
  }

  function skeletonHTML() {
    return '<li class="live-skeleton" aria-hidden="true"></li>' +
      '<li class="live-skeleton" aria-hidden="true"></li>' +
      '<li class="live-skeleton short" aria-hidden="true"></li>';
  }

  function eventItemHTML(event) {
    var created = event.created_at || '';
    var valid = isDate(created);
    var href = safeHttps(event.url || event.repo_url || 'https://github.com', 'https://github.com');
    var repoUrl = event.repo_url ? safeHttps(event.repo_url, '') : '';
    var repoName = event.repo_name || '';
    var repoHTML = repoName
      ? (repoUrl
        ? '<a class="event-repo" href="' + esc(repoUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(repoName) + '</a>'
        : '<span class="event-repo">' + esc(repoName) + '</span>')
      : '';
    return '<li class="event-item">' +
      '<time class="event-date"' + (valid ? ' datetime="' + esc(created) + '"' : '') + '>' + esc(cnDate(created)) + '<small>' + esc(cnTime(created)) + '</small></time>' +
      '<div class="event-main">' +
        '<div class="event-meta"><span class="event-type">' + esc(event.type_label || LIVE_EVENT_LABELS[event.type] || event.type || '动态') + '</span>' + repoHTML + '</div>' +
        '<p class="event-summary">' + esc(event.summary || '—') + '</p>' +
        '<a class="event-open" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">在 GitHub 查看 <span aria-hidden="true">↗</span></a>' +
      '</div>' +
    '</li>';
  }

  function renderEvents(events, mode) {
    var shown = events.slice(0, 12);
    var feed = byId('live-feed');
    if (feed) {
      if (shown.length) {
        feed.innerHTML = shown.map(eventItemHTML).join('');
      } else {
        var emptyText = mode === 'live'
          ? 'GitHub 目前没有返回可展示的公开动态。写代码、提交或发布之后，这里会出现新记录。'
          : '还没有可用的公开动态快照。GitHub Actions 第一次同步完成后，这里会显示最近的公开活动。';
        feed.innerHTML = '<li class="live-empty"><strong>这里暂时没有公开动态</strong><p>' + esc(emptyText) + '</p></li>';
      }
      feed.setAttribute('aria-busy', 'false');
    }
    setText('live-events-count', shown.length ? String(shown.length) : '0');
    setText('feed-source', mode === 'live' ? 'GITHUB PUBLIC EVENTS' : (mode === 'snapshot' ? 'EMBEDDED SNAPSHOT' : 'WAITING'));
  }

  function applyLiveBasics() {
    var user = (snapshot && typeof snapshot.user === 'object' && snapshot.user) || {};
    var snapRepos = snapshot && Array.isArray(snapshot.repos) ? snapshot.repos : [];
    var login = user.login || handle;
    setText('live-handle', login);
    setText('live-avatar', initialsFor(login));

    var reposCount = (snapshot && typeof snapshot.user === 'object' && typeof user.public_repos === 'number')
      ? user.public_repos
      : (snapshot && Array.isArray(snapshot.repos) ? snapRepos.length : null);
    setText('live-repos-count', reposCount == null ? '—' : String(reposCount));
    setText('live-followers-count', (snapshot && typeof user.followers === 'number') ? String(user.followers) : '—');

    var profileLink = document.querySelector('.live-profile-link');
    if (profileLink) profileLink.href = safeHttps(user.html_url || ident.public_github || ('https://github.com/' + handle), 'https://github.com/' + handle);

    if (snapshot && snapshot.fetched_at) {
      setText('live-fetched', '内嵌快照：' + cnDateTime(snapshot.fetched_at) + '（北京时间）');
    }
  }

  function liveEndpoint() {
    return 'https://api.github.com/users/' + encodeURIComponent(handle) + '/events/public?per_page=12';
  }

  function loadLiveEvents(isRefresh) {
    if (liveBusy) return;
    liveBusy = true;

    var feed = byId('live-feed');
    var refreshBtn = byId('refresh-live');
    if (refreshBtn) refreshBtn.disabled = true;
    var refreshIcon = refreshBtn ? refreshBtn.querySelector('.refresh-icon') : null;
    if (refreshBtn) refreshBtn.classList.add('is-loading');

    if (feed) {
      feed.setAttribute('aria-busy', 'true');
      if (!isRefresh || !feed.querySelector('.event-item')) feed.innerHTML = skeletonHTML();
    }
    setLiveState('loading', '读取中', '正在请求 GitHub 公开事件…');
    setFolderLive('loading', '读取 GitHub 动态…');

    var events = null;
    var reason = '';
    var controller = null;
    var timer = null;

    function finish() {
      liveBusy = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove('is-loading');
      }
      if (timer) clearTimeout(timer);
    }

    if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
      finish();
      showSnapshotFallback('浏览器不支持所需的网络接口');
      return;
    }

    try {
      controller = new AbortController();
      timer = setTimeout(function () { if (controller) controller.abort(); }, 9000);
      fetch(liveEndpoint(), {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        headers: { 'Accept': 'application/vnd.github+json' },
        signal: controller.signal
      }).then(function (response) {
        if (!response.ok) {
          var failure = new Error('HTTP ' + response.status);
          failure.userMessage = (response.status === 403 || response.status === 429)
            ? 'GitHub API 限流或暂时拒绝访问'
            : 'GitHub API 返回状态 ' + response.status;
          throw failure;
        }
        return response.json();
      }).then(function (data) {
        finish();
        if (!Array.isArray(data)) {
          showSnapshotFallback('GitHub API 返回了意外的数据格式');
          return;
        }
        events = normalizeEvents(data);
        renderEvents(events, 'live');
        setLiveState('live', '实时', liveStateDetail(events, 'live'));
        setText('live-fetched', '实时读取于 ' + cnDateTime(new Date().toISOString()) + '（北京时间）');
        setFolderLive('live', 'GitHub 实时 · ' + events.length + ' 条近期动态');
      }).catch(function (error) {
        finish();
        var message = (error && error.userMessage)
          ? error.userMessage
          : ((error && error.name === 'AbortError') ? '请求超时' : '网络请求失败');
        showSnapshotFallback(message);
      });
    } catch (error) {
      finish();
      showSnapshotFallback('无法发起实时请求');
    }
  }

  function showSnapshotFallback(reason) {
    var snapEvents = (snapshot && Array.isArray(snapshot.events)) ? snapshot.events : [];
    if (snapshot && snapshot.fetched_at) {
      renderEvents(snapEvents, 'snapshot');
      setLiveState('snapshot', '快照回退', (reason ? reason + '，' : '') + '显示最近一次同步');
      setText('live-fetched', '快照时间：' + cnDateTime(snapshot.fetched_at) + '（北京时间）');
      setFolderLive('fallback', 'GitHub 动态 · 快照 ' + cnDate(snapshot.fetched_at));
    } else {
      renderEvents([], 'empty');
      setLiveState('error', '暂无动态', (reason || '实时请求失败') + '，且暂时没有可用快照');
      setText('live-fetched', '最后尝试：' + cnDateTime(new Date().toISOString()) + '（北京时间）');
      setFolderLive('error', 'GitHub 动态暂时不可用');
    }
  }

  function initLive() {
    applyLiveBasics();
    var feed = byId('live-feed');
    if (feed) {
      feed.innerHTML = skeletonHTML();
      feed.setAttribute('aria-busy', 'true');
    }
    setLiveState('loading', '读取中', '正在请求 GitHub 公开事件…');
    setFolderLive('loading', '读取 GitHub 动态…');

    var refreshBtn = byId('refresh-live');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () { loadLiveEvents(true); });
    }

    loadLiveEvents(false);
  }

  /* ---------- 启动提示词弹窗 / 复制 ---------- */

  var toastTimer = null;
  function showToast(message) {
    var toast = byId('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-visible'); }, 2800);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) { /* 尝试旧方法 */ }
    }
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.left = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, area.value.length);
      var ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (error) {
      return false;
    }
  }

  function initPromptDialog() {
    var dialog = byId('prompt-dialog');
    var promptText = starterPrompt();
    setText('prompt-text', promptText);
    var copyStatus = byId('copy-status');

    function clearStatus() { setText('copy-status', ''); }

    function openDialog() {
      if (!dialog) {
        copyPrompt();
        return;
      }
      clearStatus();
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        copyPrompt();
      }
    }

    async function copyPrompt() {
      var ok = await copyText(promptText);
      if (ok) {
        setText('copy-status', '已复制，可以去粘贴了。');
        showToast('已复制给 AI 的启动提示词');
      } else {
        setText('copy-status', '浏览器没有允许自动复制，请在上面的文本里全选复制。');
        showToast('复制失败，请在文本框中手动复制');
      }
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-open-prompt]'), function (button) {
      button.addEventListener('click', openDialog);
    });

    var confirmBtn = byId('copy-prompt-confirm');
    if (confirmBtn) confirmBtn.addEventListener('click', copyPrompt);

    var closeBtn = byId('copy-prompt-close');
    if (closeBtn) closeBtn.addEventListener('click', function () { if (dialog) dialog.close(); });

    var xBtn = byId('dialog-close');
    if (xBtn) xBtn.addEventListener('click', function () { if (dialog) dialog.close(); });

    if (dialog) {
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', clearStatus);
      if (!dialog.getAttribute('aria-modal')) dialog.setAttribute('aria-modal', 'true');
    }
  }

  /* ---------- 导航、滚动进度与出现动画 ---------- */

  function initNavigation() {
    var shell = byId('topbar-shell');
    var progress = byId('scroll-progress');
    var menuToggle = byId('menu-toggle');
    var siteNav = byId('site-nav');

    function updateScrollUI() {
      var scrollTop = window.scrollY || window.pageYOffset || 0;
      var doc = document.documentElement;
      var max = Math.max(0, doc.scrollHeight - window.innerHeight);
      var ratio = max > 0 ? Math.min(1, Math.max(0, scrollTop / max)) : 0;
      if (progress) progress.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      if (shell) shell.classList.toggle('is-scrolled', scrollTop > 8);
    }

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        updateScrollUI();
      });
    }, { passive: true });
    window.addEventListener('resize', updateScrollUI, { passive: true });
    updateScrollUI();

    function menuIsOpen() {
      return !!(siteNav && siteNav.classList.contains('is-open'));
    }

    function setMenu(open) {
      if (!menuToggle || !siteNav) return;
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuToggle.setAttribute('aria-label', open ? '关闭目录' : '打开目录');
      siteNav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
    }

    if (menuToggle && siteNav) {
      menuToggle.addEventListener('click', function () {
        setMenu(!menuIsOpen());
      });
      siteNav.addEventListener('click', function (event) {
        var link = event.target.closest ? event.target.closest('a') : null;
        if (link) setMenu(false);
      });
      document.addEventListener('click', function (event) {
        if (!menuIsOpen()) return;
        var inside = event.target.closest ? event.target.closest('#topbar-shell') : null;
        if (!inside) setMenu(false);
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && menuIsOpen()) {
          setMenu(false);
          menuToggle.focus();
        }
      });
      window.addEventListener('resize', function () {
        if (window.innerWidth > 980 && menuIsOpen()) setMenu(false);
      }, { passive: true });
    }

    var navLinks = siteNav ? Array.prototype.slice.call(siteNav.querySelectorAll('a[href^="#"]')) : [];
    var sections = navLinks.map(function (link) {
      return byId(link.getAttribute('href').slice(1));
    }).filter(Boolean);

    if ('IntersectionObserver' in window && sections.length) {
      var visible = {};
      var navObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { visible[entry.target.id] = entry.isIntersecting; });
        var activeId = '';
        for (var i = 0; i < sections.length; i++) {
          if (visible[sections[i].id]) { activeId = sections[i].id; break; }
        }
        navLinks.forEach(function (link) {
          var on = activeId && link.getAttribute('href') === '#' + activeId;
          link.classList.toggle('is-active', !!on);
          if (on) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      }, { rootMargin: '-18% 0px -68% 0px', threshold: 0 });
      sections.forEach(function (section) { navObserver.observe(section); });
    }
  }

  function setupReveal() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!nodes.length || reduce || !('IntersectionObserver' in window)) return;

    nodes.forEach(function (node) { node.classList.add('is-revealing'); });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    nodes.forEach(function (node) { observer.observe(node); });

    // 保险：若观察器没有正常触发，内容也不能一直隐藏。
    window.setTimeout(function () {
      nodes.forEach(function (node) { node.classList.add('is-visible'); });
    }, 3600);
  }

  /* ---------- 启动 ---------- */

  function init() {
    try {
      renderIdentity();
      renderFocus();
      renderHabits();
      renderWork();
      renderProjects();
      renderTimelineControls();
      renderTimeline();
      renderNotes();
    } catch (error) {
      if (window.console && console.error) console.error('档案渲染出现错误', error);
      setText('hero-lede', '档案内容渲染时出现了问题，请刷新重试或直接阅读 AI_PROFILE.md。');
      return;
    }

    document.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('#timeline-controls .filter-btn') : null;
      if (!button) return;
      timelineFilter = button.getAttribute('data-filter') || 'all';
      Array.prototype.forEach.call(document.querySelectorAll('#timeline-controls .filter-btn'), function (item) {
        item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
      });
      renderTimeline();
    });

    initPromptDialog();
    initNavigation();
    initLive();
    setupReveal();
    document.documentElement.setAttribute('data-profile-ready', 'true');
  }

  init();
})();
