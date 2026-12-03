/**
 * WYX LAB — Home brand & lab entrances
 * Injects hero lines, a faint wave decoration and the
 * "Explore the Lab" card section. PJAX-safe, no dependencies.
 */
(function () {
  'use strict';

  var MOTION_KEY = 'wyx-motion';

  function motionOff() {
    return document.documentElement.getAttribute('data-wyx-motion') === 'off';
  }

  var HERO_TAGLINE = '探索物理、代码与生活。';
  var HERO_KEYWORDS = '物理 · 科研 · 代码 · 生活';

  var CARDS = [
    {
      href: '/tags/手性光/',
      icon: 'fas fa-microscope',
      title: '科研',
      desc: '手性光、光谱、COMSOL、科研与论文阅读'
    },
    {
      href: '/projects/',
      icon: 'fas fa-hammer',
      title: '项目',
      desc: '实验装置、软件、网页与正在构建的项目'
    },
    {
      href: '/categories/教程/',
      icon: 'fas fa-book-open',
      title: '笔记',
      desc: 'AI 工具、编程、技术与学习笔记'
    },
    {
      href: '/categories/随笔/',
      icon: 'fas fa-camera',
      title: '生活',
      desc: '摄影、旅行、观察与生活记录'
    }
  ];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function removeExisting() {
    document.querySelectorAll(
      '.wyxlab-hero-extra, .wyxlab-wave, #wyxlab-entrances'
    ).forEach(function (node) { node.remove(); });
  }

  function mountHero() {
    var siteInfo = document.querySelector('#page-header #site-info');
    if (!siteInfo) return;

    var extra = el('div', 'wyxlab-hero-extra');
    extra.appendChild(el('p', 'wyxlab-hero-tagline', HERO_TAGLINE));
    extra.appendChild(el('p', 'wyxlab-hero-keywords', HERO_KEYWORDS));
    var subtitle = siteInfo.querySelector('#site-subtitle');
    if (subtitle && subtitle.nextSibling) {
      siteInfo.insertBefore(extra, subtitle.nextSibling);
    } else {
      siteInfo.appendChild(extra);
    }

    var header = document.getElementById('page-header');
    if (header && !header.classList.contains('not-top-img') && !motionOff()) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'wyxlab-wave');
      svg.setAttribute('viewBox', '0 0 1440 320');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M0,160 C120,80 240,240 360,160 C480,80 600,240 720,160 C840,80 960,240 1080,160 C1200,80 1320,240 1440,160');
      svg.appendChild(path);
      header.appendChild(svg);
    }
  }

  function mountCards() {
    var recentPosts = document.getElementById('recent-posts');
    if (!recentPosts) return;

    var section = el('section', 'wyxlab-entrances');
    section.id = 'wyxlab-entrances';

    var title = el('h2', 'wyxlab-entrance-title', '实验室入口');
    section.appendChild(title);

    var grid = el('div', 'wyxlab-lab-grid');
    CARDS.forEach(function (card, index) {
      var link = el('a', 'wyxlab-lab-card');
      link.href = card.href;
      link.style.animationDelay = (index * 0.08) + 's';

      var icon = el('i', 'wyxlab-lab-icon ' + card.icon);
      icon.setAttribute('aria-hidden', 'true');
      link.appendChild(icon);
      link.appendChild(el('span', 'wyxlab-lab-name', card.title));
      link.appendChild(el('span', 'wyxlab-lab-desc', card.desc));
      grid.appendChild(link);
    });
    section.appendChild(grid);

    var anchor = document.getElementById('wyxlab-recent-logs');
    if (anchor && anchor.parentNode === recentPosts) {
      recentPosts.insertBefore(section, anchor);
    } else {
      recentPosts.insertBefore(section, recentPosts.firstChild);
    }
  }

  function mountCardLink() {
    var card = document.querySelector('.card-widget.card-info');
    if (!card || card.dataset.wyxAboutLink) return;
    card.dataset.wyxAboutLink = '1';
    card.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      if (window.pjax && window.pjax.loadUrl) {
        window.pjax.loadUrl('/about/');
      } else {
        window.location.href = '/about/';
      }
    });
  }

  function mountNavBackHome() {
    var blogInfo = document.querySelector('#body-wrap #blog-info');
    if (!blogInfo || blogInfo.querySelector('.nav-page-title')) return;
    if (document.getElementById('site-info')) return;

    var titleEl = document.querySelector('#page-site-info #site-title');
    var title = titleEl
      ? titleEl.textContent.trim()
      : (document.title || '').split(' - ')[0].trim();
    if (!title || title === 'WYX LAB') return;

    var link = document.createElement('a');
    link.className = 'nav-page-title';
    link.href = '/';

    var name = document.createElement('span');
    name.className = 'site-name';
    name.textContent = title;

    var back = document.createElement('span');
    back.className = 'site-name';
    var icon = document.createElement('i');
    icon.className = 'fa-solid fa-circle-arrow-left';
    icon.setAttribute('aria-hidden', 'true');
    back.appendChild(icon);
    back.appendChild(document.createTextNode(' 返回首页'));

    link.appendChild(name);
    link.appendChild(back);
    blogInfo.appendChild(link);
  }

  function mountSpotlight() {
    if (window.__wyxlabSpotlight) return;
    window.__wyxlabSpotlight = true;
    document.addEventListener('pointermove', function (e) {
      if (motionOff()) return;
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var card = e.target && e.target.closest
        ? e.target.closest('.wyxlab-lab-card, .wyxlab-project-card, .wyxlab-log-item, .wyxlab-about-project, .wyxlab-about-link-card, .recent-post-item, .card-widget, .tag-cloud-list a')
        : null;
      if (!card) return;
      var rect = card.getBoundingClientRect();
      card.style.setProperty('--wyx-spot-x', (e.clientX - rect.left) + 'px');
      card.style.setProperty('--wyx-spot-y', (e.clientY - rect.top) + 'px');
    }, { passive: true });
  }

  /* ---------- Search shortcut: Ctrl/Cmd + K, or "/" ---------- */
  function isTypingTarget(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
  }

  function openSearchByShortcut() {
    var trigger = document.querySelector('#search-button > .search') ||
      document.querySelector('#search-button .search');
    if (!trigger) return false;

    var dialog = document.querySelector('#local-search .search-dialog');
    var isOpen = dialog && window.getComputedStyle(dialog).display !== 'none';
    if (isOpen) {
      var input = dialog.querySelector('.local-search-input input');
      if (input) input.focus();
      return true;
    }
    trigger.click();
    return true;
  }

  function syncSearchHint() {
    var trigger = document.querySelector('#search-button .search');
    if (!trigger) return;
    var isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '');
    var hint = '搜索（' + (isMac ? '⌘' : 'Ctrl') + ' + K）';
    if (trigger.getAttribute('title') !== hint) trigger.setAttribute('title', hint);
  }

  function mountSearchShortcut() {
    syncSearchHint();
    if (window.__wyxSearchShortcut) return;
    window.__wyxSearchShortcut = true;

    document.addEventListener('keydown', function (e) {
      var key = e.key;

      // Ctrl / Cmd + K
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'k' || key === 'K')) {
        e.preventDefault();
        openSearchByShortcut();
        return;
      }

      // Plain "/" outside form fields
      if (key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        openSearchByShortcut();
      }
    });
  }

  function syncMotionButton(btn) {
    var off = motionOff();
    btn.classList.toggle('is-off', off);
    btn.setAttribute('title', off ? '开启动态效果' : '关闭动态效果');
    btn.setAttribute('aria-pressed', off ? 'false' : 'true');
  }

  function mountMotionToggle() {
    var host = document.querySelector('#rightside #rightside-config-hide');
    if (!host) return;

    var btn = document.getElementById('wyx-motion-toggle');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'wyx-motion-toggle';
      btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>';
      btn.addEventListener('click', function () {
        try {
          window.localStorage.setItem(MOTION_KEY, motionOff() ? 'on' : 'off');
        } catch (err) {
          window.location.reload();
          return;
        }
        window.location.reload();
      });
      host.insertBefore(btn, host.firstChild);
    }
    syncMotionButton(btn);
  }

  /* ---------- Mobile drawer: keep theme tools reachable ----------
     The floating right-side stack covers article text on phones. The
     original controls stay in #rightside (theme events are delegated
     there), and the drawer gets proxy buttons that click them. */
  function mountMobileDrawerTools() {
    var drawer = document.getElementById('sidebar-menus');
    if (!drawer) return;

    var mql = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;

    function refresh(row) {
      if (!row) return;

      var themeBtn = row.querySelector('[data-wyx-action="theme"]');
      if (themeBtn) {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        var icon = themeBtn.querySelector('i');
        var text = themeBtn.querySelector('.wyx-mobile-actions-text');
        if (icon) icon.className = 'fa-solid ' + (dark ? 'fa-sun' : 'fa-moon');
        if (text) text.textContent = dark ? '日间模式' : '夜间模式';
        themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      }

      var motionBtn = row.querySelector('[data-wyx-action="motion"]');
      if (motionBtn) {
        motionBtn.classList.toggle('is-off', motionOff());
        motionBtn.setAttribute('aria-pressed', motionOff() ? 'false' : 'true');
      }
    }

    function buildRow() {
      var row = drawer.querySelector('.wyx-mobile-actions');
      if (row) {
        refresh(row);
        return row;
      }

      row = el('div', 'wyx-mobile-actions');
      row.appendChild(el('span', 'wyx-mobile-actions-title', '显示设置'));

      var inner = el('div', 'wyx-mobile-actions-row');

      var motion = el('button', null);
      motion.type = 'button';
      motion.dataset.wyxAction = 'motion';
      motion.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>';
      motion.appendChild(el('span', 'wyx-mobile-actions-text', '动态效果'));
      motion.addEventListener('click', function () {
        var target = document.getElementById('wyx-motion-toggle');
        if (target) target.click();
      });

      var theme = el('button', null);
      theme.type = 'button';
      theme.dataset.wyxAction = 'theme';
      theme.innerHTML = '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
      theme.appendChild(el('span', 'wyx-mobile-actions-text', '夜间模式'));
      theme.addEventListener('click', function () {
        var target = document.getElementById('darkmode');
        if (target) target.click();
        window.setTimeout(function () {
          refresh(row);
          if (drawer.classList.contains('open')) {
            var mask = document.getElementById('menu-mask');
            if (mask) mask.click();
          }
        }, 180);
      });

      inner.appendChild(motion);
      inner.appendChild(theme);
      row.appendChild(inner);
      drawer.appendChild(row);
      refresh(row);
      return row;
    }

    function sync() {
      if (mql && mql.matches) {
        buildRow();
      } else {
        var row = drawer.querySelector('.wyx-mobile-actions');
        if (row) row.remove();
      }
    }

    sync();

    if (mql && !window.__wyxMobileToolsBound) {
      window.__wyxMobileToolsBound = true;
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', sync);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(sync);
      }
    }
  }

  function mount() {
    removeExisting();
    mountHero();
    mountCards();
    mountCardLink();
    mountNavBackHome();
    mountSpotlight();
    mountMotionToggle();
    mountMobileDrawerTools();
    mountSearchShortcut();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
  document.addEventListener('pjax:complete', mount);
})();
