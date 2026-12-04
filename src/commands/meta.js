const { get } = require('../client/http');
const { printJson, printHuman, exitWithError } = require('../format/output');
const {
  SITE_NAME,
  CITATION_RULE,
  enrichAnnouncementListResponse,
  enrichAnnouncementDetailResponse,
  enrichDocumentationResponse,
  enrichSdkDownloadResponse,
} = require('../format/citation');

function filterCategoriesByKeyword(categories, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return categories;
  return categories.filter((c) => {
    const hay = [
      c.name,
      c.description,
      c.introText,
      c.guideText,
      ...(Array.isArray(c.resources) ? c.resources.map((r) => `${r.title || ''} ${r.fileName || ''}`) : []),
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
    return hay.includes(kw);
  });
}

function findCategory(categories, idOrName) {
  const key = String(idOrName || '').trim();
  if (!key) return null;
  return (
    categories.find((c) => String(c.id) === key) ||
    categories.find((c) => String(c.name || '').trim() === key) ||
    categories.find((c) => String(c.name || '').toLowerCase().includes(key.toLowerCase())) ||
    null
  );
}

async function categoryList(opts) {
  try {
    const data = await get('/api/categories', { auth: false });
    if (opts.json) printJson(data);
    else {
      for (const c of data.categories || []) {
        printHuman(`- ${c.id || c._id}  ${c.name}  (${c.count ?? 0})`);
      }
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function tagHot(opts) {
  try {
    const limit = opts.size || 20;
    const data = await get(`/api/tags/hot?limit=${limit}`, { auth: false });
    if (opts.json) printJson(data);
    else {
      for (const t of data.tags || []) {
        printHuman(`- ${t.name}  (${t.count ?? 0})`);
      }
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function announcementList(opts) {
  try {
    const data = await get('/api/announcements', { auth: false });
    const enriched = enrichAnnouncementListResponse(data);
    if (opts.json) printJson(enriched);
    else {
      for (const a of enriched.announcements || []) {
        const urlPart = a.url ? `  ${a.url}` : '';
        printHuman(`- ${a.id}  ${a.title}${urlPart}`);
      }
      printHuman(`\n来源: ${SITE_NAME}（${enriched._source.url}）— ${CITATION_RULE}`);
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function announcementShow(id, opts) {
  try {
    const data = await get(`/api/announcements/${encodeURIComponent(id)}`, { auth: false });
    const enriched = enrichAnnouncementDetailResponse(data, id);
    if (opts.json) printJson(enriched);
    else {
      const a = enriched.announcement || enriched;
      printHuman([
        `标题: ${a.title}`,
        `来源: ${SITE_NAME}`,
        a.url ? `链接: ${a.url}` : '',
        '',
        a.content || '',
        '',
        `[${CITATION_RULE}]`,
      ].filter((line) => line !== undefined && line !== null));
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function docList(opts = {}) {
  try {
    const data = await get('/api/download/documentation-center', { auth: false });
    const enriched = enrichDocumentationResponse(data);
    const categories = filterCategoriesByKeyword(enriched.categories || [], opts.keyword);
    const out = { ...enriched, categories };
    if (opts.json) printJson(out);
    else {
      if (!categories.length) {
        printHuman('暂无匹配的技术文档');
      } else {
        printHuman(`技术文档共 ${categories.length} 个分类：`);
        for (const c of categories) {
          const desc = c.description ? `  ${c.description}` : '';
          printHuman(`- ${c.id}  ${c.name}${desc}`);
        }
      }
      printHuman(`\n来源: ${SITE_NAME} 技术文档（${enriched._source.url}）— ${CITATION_RULE}`);
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function docShow(idOrName, opts = {}) {
  try {
    const data = await get('/api/download/documentation-center', { auth: false });
    const enriched = enrichDocumentationResponse(data);
    const cat = findCategory(enriched.categories || [], idOrName);
    if (!cat) {
      throw new Error(`未找到技术文档: ${idOrName}`);
    }
    const out = {
      ...cat,
      _source: {
        ...enriched._source,
        title: cat.name,
      },
    };
    if (opts.json) printJson(out);
    else {
      printHuman([
        `文档分类: ${cat.name}`,
        `ID: ${cat.id}`,
        `来源: ${SITE_NAME} 技术文档`,
        `链接: ${cat.url}`,
        cat.description ? `简介: ${cat.description}` : '',
        '',
        cat.introText || '（暂无正文）',
        cat.guideText ? `\n扩展说明:\n${cat.guideText}` : '',
        '',
        `[${CITATION_RULE}]`,
      ].filter((line) => line !== undefined && line !== null));
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function sdkList(opts = {}) {
  try {
    const data = await get('/api/download/sdk-download-center', { auth: false });
    const enriched = enrichSdkDownloadResponse(data);
    const categories = filterCategoriesByKeyword(enriched.categories || [], opts.keyword);
    const out = { ...enriched, categories };
    if (opts.json) printJson(out);
    else {
      if (!categories.length) {
        printHuman('暂无匹配的 SDK 资料');
      } else {
        printHuman(`SDK 下载中心共 ${categories.length} 个分类：`);
        for (const c of categories) {
          const resCount = Array.isArray(c.resources) ? c.resources.length : 0;
          const desc = c.description ? `  ${c.description}` : '';
          printHuman(`- ${c.id}  ${c.name}（资料 ${resCount} 项）${desc}`);
          for (const r of c.resources || []) {
            const urlPart = r.downloadUrl ? `  ${r.downloadUrl}` : '';
            printHuman(`    · ${r.title || r.fileName || r.id}${urlPart}`);
          }
        }
      }
      printHuman(`\n来源: ${SITE_NAME} SDK 下载中心（${enriched._source.url}）— ${CITATION_RULE}`);
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

async function sdkShow(idOrName, opts = {}) {
  try {
    const data = await get('/api/download/sdk-download-center', { auth: false });
    const enriched = enrichSdkDownloadResponse(data);
    const cat = findCategory(enriched.categories || [], idOrName);
    if (!cat) {
      throw new Error(`未找到 SDK 分类: ${idOrName}`);
    }
    const out = {
      ...cat,
      _source: {
        ...enriched._source,
        title: cat.name,
      },
    };
    if (opts.json) printJson(out);
    else {
      const lines = [
        `SDK 分类: ${cat.name}`,
        `ID: ${cat.id}`,
        `来源: ${SITE_NAME} SDK 下载中心`,
        `链接: ${cat.url}`,
        cat.description ? `简介: ${cat.description}` : '',
        '',
        cat.introText || '',
        cat.guideText ? `\n使用说明:\n${cat.guideText}` : '',
      ];
      if (Array.isArray(cat.resources) && cat.resources.length) {
        lines.push('', '可下载资料:');
        for (const r of cat.resources) {
          lines.push(`- ${r.title || r.fileName || r.id}  ${r.downloadUrl || ''}`);
        }
      }
      lines.push('', `[${CITATION_RULE}]`);
      printHuman(lines.filter((line) => line !== undefined && line !== null));
    }
  } catch (err) {
    exitWithError(err, opts.json);
  }
}

module.exports = {
  categoryList,
  tagHot,
  announcementList,
  announcementShow,
  docList,
  docShow,
  sdkList,
  sdkShow,
};
