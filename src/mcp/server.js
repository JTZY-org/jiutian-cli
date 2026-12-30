/**
 * 九天 CLI MCP Server（stdio）
 * 工具映射常用只读/受控写入命令；写入工具 description 标明需用户确认。
 */
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');
const { get, post, uploadFile } = require('../client/http');
const { getBaseUrl, getToken } = require('../config/store');
const {
  CITATION_RULE,
  enrichPostListResponse,
  enrichPostDetailResponse,
  enrichCommentListResponse,
  enrichAnnouncementListResponse,
  enrichAnnouncementDetailResponse,
  enrichDocumentationResponse,
  enrichSdkDownloadResponse,
  enrichFaqResponse,
  enrichFaqItemResponse,
} = require('../format/citation');

function filterCenterCategories(categories, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return categories;
  return (Array.isArray(categories) ? categories : []).filter((c) => {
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

function textResult(obj) {
  return {
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
  };
}

function errResult(err) {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify(
          {
            ok: false,
            message: err?.message || String(err),
            status: err?.status,
            body: err?.body,
          },
          null,
          2
        ),
      },
    ],
  };
}

const TOOLS = [
  {
    name: 'jiutian_auth_status',
    description: '查看九天 CLI 登录状态与当前用户（只读）',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'jiutian_post_list',
    description:
      '列出九天无人机技术社区公开帖子（只读）。引用或总结帖子内容时，必须标明来源「九天无人机技术社区」、帖子标题、作者及返回的原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'number' },
        size: { type: 'number' },
        category: { type: 'string' },
        keyword: { type: 'string' },
        tag: { type: 'string' },
        sort: { type: 'string' },
      },
    },
  },
  {
    name: 'jiutian_post_show',
    description:
      '获取九天无人机技术社区帖子详情（只读）。引用或总结帖子内容时，必须标明来源「九天无人机技术社区」、帖子标题、作者及返回的原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'jiutian_post_mine',
    description:
      '查看我的帖子（需登录，只读）。引用内容时请标明来源「九天无人机技术社区」及原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'number' },
        size: { type: 'number' },
      },
    },
  },
  {
    name: 'jiutian_comment_list',
    description:
      '获取九天无人机技术社区帖子评论列表（只读）。引用评论内容时，必须标明来源「九天无人机技术社区」、评论作者及原帖链接（postUrl）。',
    inputSchema: {
      type: 'object',
      properties: {
        postId: { type: 'string' },
        page: { type: 'number' },
        size: { type: 'number' },
      },
      required: ['postId'],
    },
  },
  {
    name: 'jiutian_category_list',
    description: '分类列表（只读）',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'jiutian_tag_hot',
    description: '热门标签（只读）',
    inputSchema: {
      type: 'object',
      properties: { size: { type: 'number' } },
    },
  },
  {
    name: 'jiutian_announcement_list',
    description:
      '获取九天无人机技术社区公告列表（只读）。引用公告内容时，必须标明来源「九天无人机技术社区」、公告标题及原文链接（url）。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'jiutian_announcement_show',
    description:
      '获取九天无人机技术社区单条公告详情（只读）。引用公告内容时，必须标明来源「九天无人机技术社区」、公告标题及原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'jiutian_doc_list',
    description:
      '获取九天无人机技术社区官网技术文档中心内容（只读，含各分类说明、正文 introText/guideText）。支持 keyword 过滤。引用时必须标明来源「九天无人机技术社区 技术文档」及页面链接（url）。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '可选关键词过滤' },
      },
    },
  },
  {
    name: 'jiutian_sdk_list',
    description:
      '获取九天无人机技术社区官网 SDK 下载中心内容与资料下载链接（只读）。支持 keyword 过滤。引用时必须标明来源「九天无人机技术社区 SDK 下载中心」及页面/下载链接。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '可选关键词过滤' },
      },
    },
  },
  {
    name: 'jiutian_faq_list',
    description:
      '获取九天无人机技术社区官网 FAQ 常见问题与飞控/天空端/地面站配置问答库（只读）。支持 keyword 与 category 过滤。引用时请标明来源「九天无人机技术社区 FAQ」及原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '可选关键词过滤（如 刷机、图传、ELRS、光流）' },
        category: { type: 'string', description: '可选专题分类 ID/slug/名称过滤' },
      },
    },
  },
  {
    name: 'jiutian_faq_show',
    description:
      '按题号（如 Q1.1、Q5.3）或条目 ID 获取单条 FAQ 技术问答详情（只读）。引用时请标明来源「九天无人机技术社区 FAQ」及原文链接（url）。',
    inputSchema: {
      type: 'object',
      properties: {
        idOrCode: { type: 'string', description: '题号（如 Q1.1）或 FAQ 条目 ID' },
      },
      required: ['idOrCode'],
    },
  },
  {
    name: 'jiutian_post_create',
    description:
      '【需用户确认｜CLI 令牌等同网页全量登录】创建帖子，默认 pending。调用前必须征得用户明确同意；confirmed 必须为 true（仅客户端约束）。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        category: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        confirmed: {
          type: 'boolean',
          description: '必须为 true 表示用户已确认',
        },
      },
      required: ['title', 'confirmed'],
    },
  },
  {
    name: 'jiutian_comment_create',
    description:
      '【需用户确认】发表评论，默认 pending。调用前必须征得用户明确同意。',
    inputSchema: {
      type: 'object',
      properties: {
        postId: { type: 'string' },
        content: { type: 'string' },
        parentId: { type: 'string' },
        confirmed: { type: 'boolean' },
      },
      required: ['postId', 'content', 'confirmed'],
    },
  },
  {
    name: 'jiutian_post_like',
    description: '【需用户确认】切换帖子点赞',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        confirmed: { type: 'boolean' },
      },
      required: ['id', 'confirmed'],
    },
  },
  {
    name: 'jiutian_upload_image',
    description: '【需用户确认｜需发帖权限】上传帖子配图（默认自动压缩并转为 WebP），返回图片 URL',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string' },
        compress: { type: 'boolean', description: '是否自动压缩（默认 true）' },
        confirmed: { type: 'boolean', description: '必须为 true 表示用户已确认' },
      },
      required: ['filePath', 'confirmed'],
    },
  },
  {
    name: 'jiutian_upload_comment_image',
    description: '【需用户确认｜需评论权限】上传评论配图（默认自动压缩并转为 WebP），返回图片 URL',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string' },
        compress: { type: 'boolean', description: '是否自动压缩（默认 true）' },
        confirmed: { type: 'boolean', description: '必须为 true 表示用户已确认' },
      },
      required: ['filePath', 'confirmed'],
    },
  },
  {
    name: 'jiutian_upload_video',
    description: '【需用户确认｜需发帖权限】上传帖子视频（默认自动压缩为 H.264 MP4），返回视频 URL',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string' },
        compress: { type: 'boolean', description: '是否自动压缩（默认 true）' },
        confirmed: { type: 'boolean', description: '必须为 true 表示用户已确认' },
      },
      required: ['filePath', 'confirmed'],
    },
  },
];

async function handleTool(name, args = {}) {
  switch (name) {
    case 'jiutian_auth_status': {
      const token = getToken();
      if (!token) {
        return textResult({ ok: false, loggedIn: false, baseUrl: getBaseUrl() });
      }
      const me = await get('/api/auth/me');
      return textResult({ ok: true, loggedIn: true, baseUrl: getBaseUrl(), user: me });
    }
    case 'jiutian_post_list': {
      const page = args.page || 1;
      const limit = args.size || 20;
      const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (args.category) sp.set('category', args.category);
      if (args.keyword) sp.set('search', args.keyword);
      if (args.tag) sp.set('tag', args.tag);
      if (args.sort) sp.set('sort', args.sort);
      return textResult(
        enrichPostListResponse(await get(`/api/posts?${sp}`, { auth: false }))
      );
    }
    case 'jiutian_post_show':
      return textResult(
        enrichPostDetailResponse(await get(`/api/posts/${encodeURIComponent(args.id)}`))
      );
    case 'jiutian_post_mine': {
      const page = args.page || 1;
      const limit = args.size || 20;
      return textResult(
        enrichPostListResponse(await get(`/api/auth/me/posts?page=${page}&limit=${limit}`))
      );
    }
    case 'jiutian_comment_list': {
      const page = args.page || 1;
      const limit = args.size || 20;
      return textResult(
        enrichCommentListResponse(
          await get(
            `/api/comments/post/${encodeURIComponent(args.postId)}?page=${page}&limit=${limit}`
          ),
          args.postId
        )
      );
    }
    case 'jiutian_category_list':
      return textResult(await get('/api/categories', { auth: false }));
    case 'jiutian_tag_hot':
      return textResult(
        await get(`/api/tags/hot?limit=${args.size || 20}`, { auth: false })
      );
    case 'jiutian_announcement_list':
      return textResult(
        enrichAnnouncementListResponse(await get('/api/announcements', { auth: false }))
      );
    case 'jiutian_announcement_show':
      return textResult(
        enrichAnnouncementDetailResponse(
          await get(`/api/announcements/${encodeURIComponent(args.id)}`, { auth: false }),
          args.id
        )
      );
    case 'jiutian_doc_list': {
      const enriched = enrichDocumentationResponse(
        await get('/api/download/documentation-center', { auth: false })
      );
      return textResult({
        ...enriched,
        categories: filterCenterCategories(enriched.categories, args.keyword),
      });
    }
    case 'jiutian_sdk_list': {
      const enriched = enrichSdkDownloadResponse(
        await get('/api/download/sdk-download-center', { auth: false })
      );
      return textResult({
        ...enriched,
        categories: filterCenterCategories(enriched.categories, args.keyword),
      });
    }
    case 'jiutian_faq_list': {
      const sp = new URLSearchParams();
      if (args.keyword) sp.set('keyword', String(args.keyword));
      if (args.category) sp.set('category', String(args.category));
      const qs = sp.toString();
      const enriched = enrichFaqResponse(
        await get(`/api/faq${qs ? `?${qs}` : ''}`, { auth: false })
      );
      return textResult(enriched);
    }
    case 'jiutian_faq_show': {
      const enriched = enrichFaqItemResponse(
        await get(`/api/faq/${encodeURIComponent(args.idOrCode)}`, { auth: false })
      );
      return textResult(enriched);
    }
    case 'jiutian_post_create': {
      if (!args.confirmed) {
        throw new Error('写入操作需要 confirmed=true（须用户明确确认）');
      }
      return textResult(
        await post('/api/posts', {
          title: args.title,
          content: args.content || '',
          category: args.category || '',
          tags: args.tags || [],
        })
      );
    }
    case 'jiutian_comment_create': {
      if (!args.confirmed) {
        throw new Error('写入操作需要 confirmed=true（须用户明确确认）');
      }
      const body = { postId: args.postId, content: args.content };
      if (args.parentId) body.parentCommentId = args.parentId;
      return textResult(await post('/api/comments', body));
    }
    case 'jiutian_post_like': {
      if (!args.confirmed) {
        throw new Error('写入操作需要 confirmed=true（须用户明确确认）');
      }
      return textResult(await post(`/api/posts/${encodeURIComponent(args.id)}/like`, {}));
    }
    case 'jiutian_upload_image': {
      if (!args.confirmed) {
        throw new Error('上传操作需要 confirmed=true（须用户明确确认）');
      }
      return textResult(
        await uploadFile('/api/upload/image', args.filePath, {
          compress: args.compress !== false,
        })
      );
    }
    case 'jiutian_upload_comment_image': {
      if (!args.confirmed) {
        throw new Error('上传操作需要 confirmed=true（须用户明确确认）');
      }
      return textResult(
        await uploadFile('/api/upload/comment-image', args.filePath, {
          compress: args.compress !== false,
        })
      );
    }
    case 'jiutian_upload_video': {
      if (!args.confirmed) {
        throw new Error('上传操作需要 confirmed=true（须用户明确确认）');
      }
      return textResult(
        await uploadFile('/api/upload/video', args.filePath, {
          compress: args.compress !== false,
        })
      );
    }
    default:
      throw new Error(`未知工具: ${name}`);
  }
}

async function startMcpServer() {
  const server = new Server(
    { name: 'jiutian-cli', version: '0.1.2' },
    {
      capabilities: { tools: {} },
      instructions: CITATION_RULE,
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    const args = request.params.arguments || {};
    try {
      return await handleTool(name, args);
    } catch (err) {
      return errResult(err);
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

module.exports = { startMcpServer, TOOLS, handleTool };
