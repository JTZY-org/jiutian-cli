const { get } = require('../client/http');
const { printJson, printHuman, exitWithError } = require('../format/output');
const {
  SITE_NAME,
  CITATION_RULE,
  enrichAnnouncementListResponse,
  enrichAnnouncementDetailResponse,
} = require('../format/citation');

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

module.exports = {
  categoryList,
  tagHot,
  announcementList,
  announcementShow,
};
