/**
 * WYX LAB — homepage AI assistant
 * Floating bubble + chat panel. Talks to Zhipu BigModel (GLM-4.7-Flash)
 * through the ai.wyxlab.top HTTPS reverse proxy (API key injected
 * server-side, never shipped to the browser). Knowledge: build-time
 * catalog (wyx-ai-knowledge.js) + on-demand excerpts retrieved from the
 * static search.xml. PJAX-safe.
 */
(function () {
  'use strict';

  var API_BASE = 'https://ai.wyxlab.top/v1';
  var MODEL = 'glm-4.7-flash';
  var MAX_HISTORY = 4;
  var SEND_TRUNC = 250;
  var EXCERPT_LEN = 450;
  var TIMEOUT_MS = 120000;
  var RETRY_429 = 2;
  var RETRY_DELAY_MS = 6000;
  var KATEX_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';

  var CHIPS = [
    '博主在研究什么？',
    '推荐一篇手性光相关的文章',
    'COMSOL 仿真那篇讲了什么？',
    '这个网站是怎么搭起来的？'
  ];

  var AVATAR_ICON = [
    '<svg class="wyxai-avatar-icon" viewBox="0 0 36 36" aria-hidden="true" focusable="false">',
    '<path class="wyxai-avatar-orbit" d="M18 2.2 31.7 10.4v15.2L18 33.8 4.3 25.6V10.4Z" fill="none" stroke="currentColor" stroke-width="1.1" stroke-opacity=".35" stroke-dasharray="2.2 3"/>',
    '<path class="wyxai-avatar-body" d="M18 4.2 29.2 10.7v11.6L18 29.8 6.8 22.3V10.7Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    '<path class="wyxai-circuit" d="M10.4 10.8h4v3.2M25.6 10.8h-4v3.2M10.4 23.2h4v-3.2M25.6 23.2h-4v-3.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-opacity=".65" stroke-linecap="round" stroke-linejoin="round"/>',
    '<circle class="wyxai-orbit-node" cx="18" cy="2.2" r="1.6" fill="#8ce8ff"/>',
    '<circle class="wyxai-orbit-node" cx="31.7" cy="25.6" r="1.6" fill="#8ce8ff"/>',
    '<ellipse class="wyxai-eye" cx="13.8" cy="16.4" rx="1.45" ry="2" fill="currentColor"/>',
    '<ellipse class="wyxai-eye" cx="22.2" cy="16.4" rx="1.45" ry="2" fill="currentColor"/>',
    '<path class="wyxai-smile" d="M15.6 20.2h4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    '</svg>'
  ].join('');

  var STOP_GRAMS = {
    '什么': 1, '怎么': 1, '如何': 1, '可以': 1, '哪些': 1, '请问': 1, '博主': 1,
    '文章': 1, '介绍': 1, '一下': 1, '告诉': 1, '诉我': 1, '帮我': 1, '我想': 1,
    '了解': 1, '知道': 1, '是不是': 1, '有没有': 1, '为什么': 1, '是否': 1,
    '吗': 1, '呢': 1, '的': 1, '了': 1, '是': 1, '我': 1, '你': 1, '他': 1,
    '讲讲': 1, '说说': 1, '讲一': 1, '说一': 1, '关于': 1, '内容': 1, '总结': 1
  };

  function state() {
    if (!window.__wyxAi) {
      window.__wyxAi = {
        messages: [],
        busy: false,
        open: false,
        status: 'idle',
        entries: null,
        indexPromise: null,
        mathPromise: null,
        controller: null,
        timedOut: false
      };
    }
    return window.__wyxAi;
  }

  function apiConf() {
    try {
      var dev = JSON.parse(window.localStorage.getItem('wyx-ai-dev') || 'null');
      if (dev && typeof dev.base === 'string' && dev.base) {
        return { base: dev.base.replace(/\/+$/, ''), key: dev.key || '' };
      }
    } catch (e) { /* fall through to production endpoint */ }
    return { base: API_BASE, key: '' };
  }

  function motionOff() {
    return document.documentElement.getAttribute('data-wyx-motion') === 'off';
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- system prompt (stable prefix for server-side prompt cache) ---------- */

  function buildSystemPrompt() {
    var K = window.WYX_AI_KNOWLEDGE || {};
    var lines = [
      '你是个人博客 WYX LAB（https://www.wyxlab.top）首页的 AI 助手。博主网名「寰语~」，是一名研究手性光与光学仿真的本科生，这个站点是他的"个人数字实验室"。',
      '站点模块：文章归档 /archives/ ，项目作品 /projects/ ，实验日志 /lablog/ ，里程碑时间线 /timeline/ ，关于 /about/ ，导航栏有站内搜索。',
      '【全部文章目录】'
    ];
    (K.articles || []).forEach(function (a, i) {
      lines.push((i + 1) + '. 《' + a.title + '》 ' + a.date + ' 标签:' + (a.tags || []).join('、') + ' 链接:' + a.url + ' 简介:' + a.brief);
    });
    lines.push('【项目列表】');
    (K.projects || []).forEach(function (p) {
      lines.push('- ' + p.name + (p.subtitle ? '（' + p.subtitle + '）' : '') + ' 状态:' + p.status);
    });
    lines.push(
      '回答规则：',
      '1. 用简体中文，简洁友好，一般不超过 200 字，除非访客要求展开。',
      '2. 只依据上面的目录、随问题附带的【参考资料】和对话历史回答。资料里没有的细节就直说不知道，并建议访客用站内搜索或查看归档，绝不编造。',
      '3. 提到某篇文章或页面时，附上它的站内链接路径（如 /post/xxx/）。',
      '4. 你是助手，不是博主本人，不要冒充博主的语气和经历。',
      '5. 与博客无关的通用问题可以简短回答，但优先引导访客了解博主的内容。',
      '6. 写公式或带单位的物理量时用 LaTeX：行内用 \\( ... \\)，独立成行用 \\[ ... \\]，例如 \\( \\lambda = 633\\,\\mathrm{nm} \\)、比旋光度 \\([\\alpha]_D^{20}\\)。不要用 Unicode 上标或纯文本拼公式。'
    );
    return lines.join('\n');
  }

  var SYSTEM_PROMPT = null;
  function systemPrompt() {
    if (SYSTEM_PROMPT == null) SYSTEM_PROMPT = buildSystemPrompt();
    return SYSTEM_PROMPT;
  }

  /* ---------- retrieval over static search.xml ---------- */

  function stripTags(html) {
    return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function loadIndex() {
    var st = state();
    if (st.entries) return Promise.resolve(st.entries);
    if (!st.indexPromise) {
      st.indexPromise = fetch('/search.xml')
        .then(function (res) { return res.ok ? res.text() : Promise.reject(new Error('search.xml ' + res.status)); })
        .then(function (xml) {
          var doc = new DOMParser().parseFromString(xml, 'text/xml');
          var entries = [];
          var nodes = doc.getElementsByTagName('entry');
          for (var i = 0; i < nodes.length; i++) {
            var get = function (tag) {
              var n = nodes[i].getElementsByTagName(tag)[0];
              return n ? n.textContent : '';
            };
            entries.push({ title: get('title'), url: get('url'), text: stripTags(get('content')) });
          }
          st.entries = entries;
          return entries;
        })
        .catch(function () { st.indexPromise = null; return []; });
    }
    return st.indexPromise;
  }

  function queryGrams(question) {
    var grams = [];
    var runs = String(question).match(/[\u4e00-\u9fa5]{2,}|[A-Za-z][A-Za-z0-9_.-]{1,}/g) || [];
    runs.forEach(function (run) {
      if (/[\u4e00-\u9fa5]/.test(run)) {
        if (run.length >= 3 && run.length <= 6 && !STOP_GRAMS[run]) grams.push({ g: run, w: 3 });
        for (var i = 0; i + 2 <= run.length && grams.length < 28; i++) {
          var bi = run.slice(i, i + 2);
          if (!STOP_GRAMS[bi]) grams.push({ g: bi, w: 1 });
        }
      } else {
        grams.push({ g: run.toLowerCase(), w: 3 });
      }
    });
    return grams;
  }

  function countOccurrences(text, gram) {
    var count = 0, pos = text.indexOf(gram);
    while (pos >= 0 && count < 3) { count++; pos = text.indexOf(gram, pos + gram.length); }
    return count;
  }

  function retrieve(question, entries) {
    var grams = queryGrams(question);
    if (!grams.length || !entries.length) return null;
    var best = null, bestScore = 0;
    entries.forEach(function (entry) {
      var title = entry.title.toLowerCase();
      var text = entry.text.toLowerCase();
      var score = 0;
      grams.forEach(function (item) {
        var g = item.g.toLowerCase();
        score += countOccurrences(title, g) * 5 * item.w + countOccurrences(text, g) * item.w;
      });
      if (score > bestScore) { bestScore = score; best = entry; }
    });
    if (!best || bestScore < 6) return null;

    var text = best.text;
    var anchor = -1, anchorWeight = 0;
    grams.forEach(function (item) {
      var pos = text.toLowerCase().indexOf(item.g.toLowerCase());
      if (pos >= 0 && item.w > anchorWeight) { anchorWeight = item.w; anchor = pos; }
    });
    var start = Math.max(0, anchor - 150);
    var excerpt = text.slice(start, start + EXCERPT_LEN);
    if (start > 0) excerpt = '…' + excerpt;
    if (start + EXCERPT_LEN < text.length) excerpt += '…';
    return { title: best.title, url: best.url, excerpt: excerpt };
  }

  /* ---------- chat plumbing ---------- */

  function apiMessages(question, ref) {
    var st = state();
    var msgs = [{ role: 'system', content: systemPrompt() }];
    // last element is the empty assistant placeholder for the in-flight reply
    var history = st.messages.slice(0, -1).slice(-MAX_HISTORY);
    history.forEach(function (m, idx) {
      var content = m.content;
      var isLastUser = m.role === 'user' && idx === history.length - 1;
      if (isLastUser && ref) {
        content = '【参考资料】《' + ref.title + '》（' + ref.url + '）摘录：\n' + ref.excerpt + '\n\n【访客问题】' + content;
      } else if (content.length > SEND_TRUNC) {
        content = content.slice(0, SEND_TRUNC) + '…';
      }
      msgs.push({ role: m.role, content: content });
    });
    return msgs;
  }

  function setStatus(status) {
    state().status = status;
    var dot = document.querySelector('#wyxai-panel .wyxai-dot');
    if (dot) {
      dot.className = 'wyxai-dot' + (status === 'ok' ? ' is-ok' : status === 'err' ? ' is-err' : '');
      dot.title = status === 'ok' ? '助手在线' : status === 'err' ? '连接失败' : '未连接';
    }
  }

  function scrollMessages(force) {
    var box = document.querySelector('#wyxai-panel .wyxai-messages');
    if (!box) return;
    var nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    if (force || nearBottom) box.scrollTop = box.scrollHeight;
  }

  /* ---------- LaTeX (lazy KaTeX, typeset only after streaming ends) ---------- */

  function loadAsset(tag, src, attrs) {
    return new Promise(function (resolve, reject) {
      var node = document.createElement(tag);
      Object.keys(attrs).forEach(function (k) { node[k] = attrs[k]; });
      node.src = src; node.href = src;
      node.onload = resolve;
      node.onerror = function () { reject(new Error('failed: ' + src)); };
      document.head.appendChild(node);
    });
  }

  function ensureMath() {
    var st = state();
    if (!st.mathPromise) {
      st.mathPromise = Promise.all([
        loadAsset('link', KATEX_BASE + 'katex.min.css', { rel: 'stylesheet' }),
        loadAsset('script', KATEX_BASE + 'katex.min.js', {})
      ])
        .then(function () { return loadAsset('script', KATEX_BASE + 'contrib/auto-render.min.js', {}); })
        .then(function () { return true; })
        .catch(function () { st.mathPromise = null; return false; });
    }
    return st.mathPromise;
  }

  function hasMath(text) {
    return /\$\$|\$[^$\n]{1,300}\$|\\\(|\\\[/.test(String(text || ''));
  }

  function typeset(node, text) {
    if (!node || !hasMath(text)) return;
    ensureMath().then(function (ready) {
      if (!ready || typeof window.renderMathInElement !== 'function') return;
      try {
        window.renderMathInElement(node, {
          delimiters: [
            { left: '\\[', right: '\\]', display: true },
            { left: '\\(', right: '\\)', display: false },
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false,
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code']
        });
        node.classList.add('has-math');
        window.requestAnimationFrame(function () { scrollMessages(false); });
      } catch (e) { /* keep the raw source readable */ }
    });
  }

  function linkify(escaped) {
    return escaped.replace(
      /(https?:\/\/[^\s<，。；）)"'、]+|\/(?:post|projects|lablog|timeline|about|archives|tags|categories)\/[^\s<，。；）)"'、]*)/g,
      function (m) {
        var external = /^https?:/i.test(m) && m.indexOf(window.location.host) < 0;
        return '<a href="' + m + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + m + '</a>';
      }
    );
  }

  function renderContent(node, text) {
    var formatted = escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    node.innerHTML = linkify(formatted).replace(/\n/g, '<br>');
  }

  function messageNode(msg) {
    var node = el('div', 'wyxai-msg ' + (msg.role === 'user' ? 'is-user' : 'is-bot') + (msg.error ? ' is-error' : ''));
    if (msg.role === 'user') node.textContent = msg.content;
    else { renderContent(node, msg.content); typeset(node, msg.content); }
    return node;
  }

  function renderMessages() {
    var box = document.querySelector('#wyxai-panel .wyxai-messages');
    if (!box) return;
    var st = state();
    box.innerHTML = '';
    if (!st.messages.length) {
      box.appendChild(messageNode({ role: 'assistant', content: '你好！我是 WYX LAB 的 AI 助手，熟悉博主写过的文章和正在做的项目。想先了解哪方面？' }));
      var chips = el('div', 'wyxai-chips');
      CHIPS.forEach(function (text) {
        var chip = el('button', 'wyxai-chip', text);
        chip.type = 'button';
        chip.addEventListener('click', function () { send(text); });
        chips.appendChild(chip);
      });
      box.appendChild(chips);
    } else {
      st.messages.forEach(function (msg) { box.appendChild(messageNode(msg)); });
    }
    scrollMessages(true);
  }

  function setBusy(busy) {
    var st = state();
    st.busy = busy;
    var bubble = document.getElementById('wyxai-bubble');
    var panel = document.getElementById('wyxai-panel');
    if (bubble) bubble.classList.toggle('is-busy', busy);
    if (panel) panel.setAttribute('aria-busy', busy ? 'true' : 'false');
    var btn = document.querySelector('#wyxai-panel .wyxai-send');
    if (btn) {
      btn.innerHTML = busy
        ? '<i class="fa-solid fa-stop" aria-hidden="true"></i>'
        : '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i>';
      btn.title = busy ? '停止生成' : '发送';
      btn.setAttribute('aria-label', busy ? '停止生成' : '发送');
    }
  }

  function finishStream(botMsg, node, suffix) {
    if (suffix) botMsg.content += suffix;
    if (!botMsg.content) {
      botMsg.content = '（这次没有生成内容，请再试一次）';
      botMsg.error = true;
    }
    renderContent(node, botMsg.content);
    typeset(node, botMsg.content);
    setBusy(false);
    scrollMessages(false);
    var input = document.querySelector('#wyxai-panel textarea');
    if (input) input.focus();
  }

  function send(text) {
    var st = state();
    text = String(text || '').trim();
    if (!text || st.busy) return;

    var input = document.querySelector('#wyxai-panel textarea');
    if (input) { input.value = ''; input.style.height = ''; }

    st.messages.push({ role: 'user', content: text });
    var box = document.querySelector('#wyxai-panel .wyxai-messages');
    var chips = box && box.querySelector('.wyxai-chips');
    if (chips) chips.remove();
    if (box) box.appendChild(messageNode({ role: 'user', content: text }));

    var botMsg = { role: 'assistant', content: '' };
    st.messages.push(botMsg);
    var node = messageNode(botMsg);
    node.innerHTML = '<span class="wyxai-typing"><i></i><i></i><i></i></span>';
    if (box) box.appendChild(node);
    scrollMessages(true);
    setBusy(true);

    loadIndex().then(function (entries) {
      var ref = retrieve(text, entries);
      var conf = apiConf();
      var headers = { 'Content-Type': 'application/json' };
      if (conf.key) headers.Authorization = 'Bearer ' + conf.key;

      st.controller = new AbortController();
      st.timedOut = false;
      var timer = window.setTimeout(function () {
        st.timedOut = true;
        if (st.controller) st.controller.abort();
      }, TIMEOUT_MS);

      function attempt(triesLeft) {
        return fetch(conf.base + '/chat/completions', {
          method: 'POST',
          headers: headers,
          signal: st.controller.signal,
          body: JSON.stringify({
            model: MODEL,
            messages: apiMessages(text, ref),
            stream: true,
            max_tokens: 512,
            temperature: 0.6,
            thinking: { type: 'disabled' }
          })
        }).then(function (res) {
          // Free-tier flash models shed load with HTTP 429; back off and retry.
          if (res.status === 429 && triesLeft > 0) {
            return new Promise(function (resolve) {
              window.setTimeout(resolve, RETRY_DELAY_MS);
            }).then(function () {
              if (st.controller && st.controller.signal.aborted) throw new Error('aborted-retry');
              return attempt(triesLeft - 1);
            });
          }
          if (!res.ok) throw new Error('HTTP ' + res.status);
          setStatus('ok');
          var reader = res.body.getReader();
          var decoder = new TextDecoder();
          var buffer = '';
          var started = false;

          function pump() {
            return reader.read().then(function (chunk) {
              if (chunk.done) return;
              buffer += decoder.decode(chunk.value, { stream: true });
              var idx;
              while ((idx = buffer.indexOf('\n')) >= 0) {
                var line = buffer.slice(0, idx).trim();
                buffer = buffer.slice(idx + 1);
                if (line.indexOf('data:') !== 0) continue;
                var payload = line.slice(5).trim();
                if (payload === '[DONE]') continue;
                try {
                  var json = JSON.parse(payload);
                  var choice = json.choices && json.choices[0];
                  var delta = choice && choice.delta && choice.delta.content;
                  if (delta) {
                    if (!started) { started = true; node.innerHTML = ''; }
                    botMsg.content += delta;
                    renderContent(node, botMsg.content);
                    scrollMessages(false);
                  }
                } catch (e) { /* partial SSE frame, ignore */ }
              }
              return pump();
            });
          }
          return pump().then(function () {
            window.clearTimeout(timer);
            finishStream(botMsg, node, '');
          });
        });
      }

      return attempt(RETRY_429).catch(function (err) {
        window.clearTimeout(timer);
        if (st.controller && st.controller.signal.aborted && !st.timedOut) {
          finishStream(botMsg, node, botMsg.content ? '\n（已停止）' : '（已停止）');
          return;
        }
        setStatus('err');
        botMsg.error = true;
        var note;
        if (st.timedOut) {
          note = '（回答超时：助手服务可能正忙。请稍后再试，或直接用导航栏的站内搜索。）';
        } else if (err && err.message === 'HTTP 429') {
          note = '（助手正忙：免费通道排队的人有点多。请稍等片刻再问，或先用导航栏的站内搜索。）';
        } else {
          note = '（助手暂时不在线：服务波动或过载。你可以先用导航栏的站内搜索找文章。）';
        }
        botMsg.content = botMsg.content ? botMsg.content + '\n' + note : note;
        renderContent(node, botMsg.content);
        setBusy(false);
        scrollMessages(false);
      });
    });
  }

  function stopStream() {
    var st = state();
    if (st.controller) st.controller.abort();
  }

  /* ---------- DOM ---------- */

  function setOpen(open) {
    var st = state();
    st.open = open;
    var panel = document.getElementById('wyxai-panel');
    var bubble = document.getElementById('wyxai-bubble');
    if (panel) panel.hidden = !open;
    if (bubble) bubble.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderMessages();
      var input = panel && panel.querySelector('textarea');
      if (input) input.focus();
    }
  }

  function buildDom() {
    var root = el('div');
    root.id = 'wyxai-root';

    var bubble = el('button');
    bubble.id = 'wyxai-bubble';
    bubble.type = 'button';
    bubble.title = 'AI 助手 · 问问博主的文章';
    bubble.setAttribute('aria-label', '打开 AI 助手');
    bubble.setAttribute('aria-expanded', 'false');
    bubble.innerHTML = AVATAR_ICON;
    bubble.addEventListener('click', function () { setOpen(!state().open); });
    root.appendChild(bubble);

    var panel = el('section');
    panel.id = 'wyxai-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'AI 助手对话窗口');

    var header = el('header', 'wyxai-header');
    var headerIcon = el('span', 'wyxai-header-icon');
    headerIcon.innerHTML = AVATAR_ICON;
    header.appendChild(headerIcon);
    header.appendChild(el('span', 'wyxai-title', '实验室 AI 助手'));
    header.appendChild(el('span', 'wyxai-dot'));
    var spacer = el('span', 'wyxai-spacer');
    header.appendChild(spacer);
    var clear = el('button', 'wyxai-head-btn');
    clear.type = 'button';
    clear.title = '清空对话';
    clear.setAttribute('aria-label', '清空对话');
    clear.innerHTML = '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i>';
    clear.addEventListener('click', function () {
      if (state().busy) stopStream();
      state().messages = [];
      renderMessages();
    });
    header.appendChild(clear);
    var close = el('button', 'wyxai-head-btn');
    close.type = 'button';
    close.title = '收起';
    close.setAttribute('aria-label', '收起对话窗口');
    close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    close.addEventListener('click', function () { setOpen(false); });
    header.appendChild(close);
    panel.appendChild(header);

    panel.appendChild(el('div', 'wyxai-messages'));
    panel.lastChild.setAttribute('role', 'log');
    panel.lastChild.setAttribute('aria-live', 'polite');

    var form = el('form', 'wyxai-form');
    var input = el('textarea');
    input.rows = 1;
    input.placeholder = '问问博主的文章或项目…';
    input.setAttribute('aria-label', '输入问题');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (state().busy) return;
        send(input.value);
      }
    });
    input.addEventListener('input', function () {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 96) + 'px';
    });
    form.appendChild(input);
    var sendBtn = el('button', 'wyxai-send');
    sendBtn.type = 'submit';
    sendBtn.title = '发送';
    sendBtn.setAttribute('aria-label', '发送');
    sendBtn.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i>';
    form.appendChild(sendBtn);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state().busy) stopStream();
      else send(input.value);
    });
    panel.appendChild(form);

    panel.appendChild(el('p', 'wyxai-note', '智谱 GLM-4.7-Flash 驱动 · 回答仅供参考'));
    root.appendChild(panel);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state().open) setOpen(false);
    });

    return root;
  }

  function mount() {
    var root = document.getElementById('wyxai-root');
    if (!root) {
      root = buildDom();
      document.body.appendChild(root);
    } else if (!root.parentNode) {
      document.body.appendChild(root);
    }
    var st = state();
    var panel = document.getElementById('wyxai-panel');
    if (panel) panel.hidden = !st.open;
    if (st.open) renderMessages();
    setStatus(st.status);
    setBusy(st.busy);
    if (motionOff()) root.setAttribute('data-motion', 'off');
    else root.removeAttribute('data-motion');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
  document.addEventListener('pjax:complete', mount);
})();