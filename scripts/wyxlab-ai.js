/**
 * WYX LAB — AI assistant knowledge generator
 * Emits js/wyx-ai-knowledge.js: a compact catalog of posts and
 * projects consumed by source/js/wyx-ai.js as the assistant's
 * system-prompt knowledge. Rebuilt automatically on every generate.
 */
'use strict';

const stripHtml = html => String(html == null ? '' : html)
  .replace(/<[^>]*>/g, ' ')
  .replace(/&[a-z#0-9]+;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const clamp = (text, max) => {
  const s = String(text || '').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('.'));
  return stop >= Math.floor(max / 3) ? cut.slice(0, stop + 1) : `${cut.replace(/\s+$/, '')}…`;
};

const names = list => (list && typeof list.toArray === 'function' ? list.toArray() : [])
  .map(item => item.name);

hexo.extend.generator.register('wyxlab_ai_knowledge', locals => {
  const posts = locals.posts.sort('-date').toArray();
  const articles = posts.map(post => ({
    title: post.title || '',
    url: '/' + String(post.path || '').replace(/^\/+/, ''),
    date: post.date ? post.date.format('YYYY-MM-DD') : '',
    categories: names(post.categories),
    tags: names(post.tags),
    brief: clamp(post.description || stripHtml(post.content), 80)
  }));

  const data = hexo.locals.get('data') || {};
  const projects = (Array.isArray(data.projects) ? data.projects : []).map(item => ({
    name: item.name || '',
    subtitle: item.subtitle || '',
    status: item.status || ''
  }));

  const payload = { articles, projects };
  return {
    path: 'js/wyx-ai-knowledge.js',
    data: 'window.WYX_AI_KNOWLEDGE=' + JSON.stringify(payload) + ';\n'
  };
});