/**
 * 论坛内容来源链接与引用标注辅助模块
 * 用于在 CLI 与 MCP 输出中统一补充原文 URL 及来源说明，便于 AI Agent 在回答时标明出处。
 */
const { getBaseUrl } = require('../config/store');

const SITE_NAME = '九天无人机技术社区';
const CITATION_RULE =
  '引用或总结本社区内容时，请标明来源为「九天无人机技术社区」，并附上原帖/公告标题、作者（如有）及原文链接。';

function normalizeBase(baseUrl) {
  return String(baseUrl || getBaseUrl() || 'https://forum.9tzy.cn').replace(/\/$/, '');
}

function buildPostUrl(id, baseUrl) {
  if (id === undefined || id === null || id === '') return null;
  return `${normalizeBase(baseUrl)}/posts/${encodeURIComponent(String(id))}`;
}

function buildAnnouncementUrl(id, baseUrl) {
  if (id === undefined || id === null || id === '') return null;
  return `${normalizeBase(baseUrl)}/announcements/${encodeURIComponent(String(id))}`;
}

function buildDocumentationUrl(baseUrl) {
  return `${normalizeBase(baseUrl)}/documentation`;
}

function buildSdkDownloadUrl(baseUrl) {
  return `${normalizeBase(baseUrl)}/sdk-download`;
}

function buildFaqUrl(code, baseUrl) {
  const base = `${normalizeBase(baseUrl)}/faq`;
  return code ? `${base}#${encodeURIComponent(String(code))}` : base;
}

function buildMaterialDownloadUrl(id, baseUrl) {
  if (id === undefined || id === null || id === '') return null;
  return `${normalizeBase(baseUrl)}/api/download/material/${encodeURIComponent(String(id))}`;
}

function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildSourceMeta({ url, title, author, baseUrl } = {}) {
  const siteUrl = normalizeBase(baseUrl);
  const meta = {
    site: SITE_NAME,
    siteUrl,
  };
  if (url) meta.url = url;
  if (title) meta.title = title;
  if (author) meta.author = author;
  meta.citationRule = CITATION_RULE;
  return meta;
}

function enrichPostItem(post, baseUrl) {
  if (!post || typeof post !== 'object') return post;
  const id = post.id ?? post._id;
  const url = post.url || post.postUrl || buildPostUrl(id, baseUrl);
  return url ? { ...post, url } : { ...post };
}

function enrichPostListResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const out = { ...data };
  if (Array.isArray(data.posts)) {
    out.posts = data.posts.map((p) => enrichPostItem(p, siteUrl));
  }
  if (Array.isArray(data.records)) {
    out.records = data.records.map((p) => enrichPostItem(p, siteUrl));
  }
  out._source = buildSourceMeta({ url: siteUrl, baseUrl: siteUrl });
  return out;
}

function enrichPostDetailResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const enriched = enrichPostItem(data, siteUrl);
  const author =
    data.author?.username ||
    data.author?.nickname ||
    data.author?.account ||
    (data.authorId ? String(data.authorId) : undefined);
  return {
    ...enriched,
    _source: buildSourceMeta({
      url: enriched.url,
      title: data.title,
      author,
      baseUrl: siteUrl,
    }),
  };
}

function enrichCommentListResponse(data, postId, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const postUrl = buildPostUrl(postId, siteUrl);
  return {
    ...data,
    ...(postUrl ? { postUrl } : {}),
    _source: buildSourceMeta({ url: postUrl || siteUrl, baseUrl: siteUrl }),
  };
}

function enrichAnnouncementItem(item, baseUrl) {
  if (!item || typeof item !== 'object') return item;
  const id = item.id ?? item._id;
  const url = item.url || buildAnnouncementUrl(id, baseUrl);
  return url ? { ...item, url } : { ...item };
}

function enrichAnnouncementListResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const out = { ...data };
  if (Array.isArray(data.announcements)) {
    out.announcements = data.announcements.map((a) => enrichAnnouncementItem(a, siteUrl));
  }
  out._source = buildSourceMeta({
    url: `${siteUrl}/announcements`,
    baseUrl: siteUrl,
  });
  return out;
}

function enrichAnnouncementDetailResponse(data, id, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const target = data.announcement && typeof data.announcement === 'object' ? data.announcement : data;
  const itemId = target.id ?? target._id ?? id;
  const url = target.url || buildAnnouncementUrl(itemId, siteUrl);
  const out =
    data.announcement && typeof data.announcement === 'object'
      ? { ...data, announcement: { ...data.announcement, ...(url ? { url } : {}) } }
      : { ...data, ...(url ? { url } : {}) };
  out._source = buildSourceMeta({
    url: url || `${siteUrl}/announcements`,
    title: target.title,
    baseUrl: siteUrl,
  });
  return out;
}

function enrichCenterCategories(categories, pageUrl, siteUrl, includeDownloadUrl) {
  return (Array.isArray(categories) ? categories : []).map((cat) => {
    const out = {
      ...cat,
      url: pageUrl,
      introText: stripHtml(cat.introHtml),
      guideText: stripHtml(cat.guideHtml),
    };
    if (includeDownloadUrl && Array.isArray(cat.resources)) {
      out.resources = cat.resources.map((r) => ({
        ...r,
        downloadUrl: r.externalUrl || buildMaterialDownloadUrl(r.id, siteUrl) || r.fileUrl || '',
      }));
    }
    return out;
  });
}

function enrichDocumentationResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const pageUrl = buildDocumentationUrl(siteUrl);
  return {
    ...data,
    categories: enrichCenterCategories(data.categories, pageUrl, siteUrl, false),
    _source: buildSourceMeta({
      url: pageUrl,
      title: '技术文档中心',
      baseUrl: siteUrl,
    }),
  };
}

function enrichSdkDownloadResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const pageUrl = buildSdkDownloadUrl(siteUrl);
  return {
    ...data,
    categories: enrichCenterCategories(data.categories, pageUrl, siteUrl, true),
    _source: buildSourceMeta({
      url: pageUrl,
      title: 'SDK 下载中心',
      baseUrl: siteUrl,
    }),
  };
}

function enrichFaqResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const pageUrl = buildFaqUrl(null, siteUrl);
  const categories = (Array.isArray(data.categories) ? data.categories : []).map((cat) => ({
    ...cat,
    url: pageUrl,
    items: (Array.isArray(cat.items) ? cat.items : []).map((it) => ({
      ...it,
      url: buildFaqUrl(it.code || it.id, siteUrl),
    })),
  }));
  return {
    ...data,
    categories,
    markdownUrl: `${siteUrl}/docs/faq.md`,
    _source: buildSourceMeta({
      url: pageUrl,
      title: data.title || '常见问题与技术解答 (FAQ)',
      baseUrl: siteUrl,
    }),
  };
}

function enrichFaqItemResponse(data, baseUrl) {
  if (!data || typeof data !== 'object') return data;
  const siteUrl = normalizeBase(baseUrl);
  const item = data.item && typeof data.item === 'object' ? data.item : data;
  const url = buildFaqUrl(item.code || item.id, siteUrl);
  return {
    ...(data.item ? { ...data, item: { ...item, url } } : { ...item, url }),
    _source: buildSourceMeta({
      url,
      title: item.code ? `${item.code}：${item.question}` : item.question,
      baseUrl: siteUrl,
    }),
  };
}

module.exports = {
  SITE_NAME,
  CITATION_RULE,
  buildPostUrl,
  buildAnnouncementUrl,
  buildDocumentationUrl,
  buildSdkDownloadUrl,
  buildFaqUrl,
  buildMaterialDownloadUrl,
  stripHtml,
  buildSourceMeta,
  enrichPostItem,
  enrichPostListResponse,
  enrichPostDetailResponse,
  enrichCommentListResponse,
  enrichAnnouncementItem,
  enrichAnnouncementListResponse,
  enrichAnnouncementDetailResponse,
  enrichDocumentationResponse,
  enrichSdkDownloadResponse,
  enrichFaqResponse,
  enrichFaqItemResponse,
};
