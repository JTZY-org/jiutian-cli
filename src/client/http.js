/**
 * 九天 CLI HTTP 客户端：Bearer + JSON / multipart（图片与视频自动压缩）
 */
const fs = require('fs');
const path = require('path');
const { getBaseUrl, getToken } = require('../config/store');
const {
  compressImageBuffer,
  compressVideoFile,
  isCompressibleImage,
  isCompressibleVideo,
  logCompressionMeta,
} = require('../utils/mediaCompressor');

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
};

class ApiError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function request(method, apiPath, { body, token, baseUrl, auth = true } = {}) {
  const root = (baseUrl || getBaseUrl()).replace(/\/$/, '');
  const url = `${root}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
  const headers = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const bearer = token !== undefined ? token : getToken();
  if (auth && bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!res.ok) {
    const msg =
      (data && (data.message || data.error || data.msg)) ||
      `HTTP ${res.status}`;
    throw new ApiError(String(msg), { status: res.status, body: data });
  }
  return data;
}

function get(apiPath, opts) {
  return request('GET', apiPath, opts);
}

function post(apiPath, body, opts) {
  return request('POST', apiPath, { ...opts, body });
}

function put(apiPath, body, opts) {
  return request('PUT', apiPath, { ...opts, body });
}

function del(apiPath, opts) {
  return request('DELETE', apiPath, opts);
}

async function uploadBuffer(
  apiPath,
  buffer,
  fileName,
  mimeType = 'application/octet-stream',
  { fieldName = 'file', token, baseUrl, compress = true, imageOptions } = {}
) {
  const bearer = token !== undefined ? token : getToken();
  if (!bearer) {
    throw new ApiError('尚未登录九天 CLI，请先运行: jiutian auth login', { status: 401 });
  }

  let uploadBuf = buffer;
  let uploadName = fileName;
  let uploadMime = mimeType;
  let compressionMeta = null;

  if (compress && isCompressibleImage(fileName, mimeType)) {
    const result = await compressImageBuffer(buffer, fileName, mimeType, imageOptions);
    uploadBuf = result.buffer;
    uploadName = result.fileName;
    uploadMime = result.mimeType;
    compressionMeta = result.meta;
    logCompressionMeta('图片', fileName, compressionMeta);
  }

  const form = new FormData();
  form.append(fieldName, new Blob([uploadBuf], { type: uploadMime }), uploadName);

  const root = (baseUrl || getBaseUrl()).replace(/\/$/, '');
  const url = `${root}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${bearer}`,
    },
    body: form,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!res.ok) {
    const msg =
      (data && (data.message || data.error || data.msg)) ||
      `HTTP ${res.status}`;
    throw new ApiError(String(msg), { status: res.status, body: data });
  }
  if (compressionMeta?.compressed) {
    return { ...data, compression: compressionMeta };
  }
  return data;
}

async function uploadFile(
  apiPath,
  filePath,
  { fieldName = 'file', token, baseUrl, compress = true, imageOptions, videoOptions } = {}
) {
  const resolved = path.resolve(String(filePath || ''));
  if (!fs.existsSync(resolved)) {
    throw new Error(`找不到本地文件: ${resolved}`);
  }

  const ext = path.extname(resolved).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';
  const fileName = path.basename(resolved);

  if (compress && isCompressibleVideo(fileName, mimeType)) {
    const compressed = await compressVideoFile(resolved, { ...videoOptions, mimeType });
    logCompressionMeta('视频', fileName, compressed.meta);
    try {
      const buf = fs.readFileSync(compressed.uploadPath);
      const data = await uploadBuffer(apiPath, buf, compressed.fileName, compressed.mimeType, {
        fieldName,
        token,
        baseUrl,
        compress: false,
      });
      if (compressed.meta?.compressed) {
        return { ...data, compression: compressed.meta };
      }
      return data;
    } finally {
      await compressed.cleanup();
    }
  }

  const buf = fs.readFileSync(resolved);
  return uploadBuffer(apiPath, buf, fileName, mimeType, {
    fieldName,
    token,
    baseUrl,
    compress,
    imageOptions,
  });
}

module.exports = {
  ApiError,
  request,
  get,
  post,
  put,
  del,
  uploadBuffer,
  uploadFile,
};
