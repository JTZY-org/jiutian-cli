const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const COMPRESSIBLE_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const COMPRESSIBLE_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const COMPRESSIBLE_VIDEO_EXTS = new Set(['.mp4', '.webm', '.ogg', '.mov']);

const DEFAULT_IMAGE_MAX_WIDTH = 1920;
const DEFAULT_IMAGE_QUALITY = 82;
const DEFAULT_VIDEO_MAX_WIDTH = 1280;
const DEFAULT_VIDEO_CRF = 28;
const DEFAULT_VIDEO_PRESET = 'fast';
const DEFAULT_VIDEO_AUDIO_BITRATE = '96k';

let sharpLoader = undefined;
let ffmpegPathPromise = null;

function isCompressionGloballyDisabled() {
  const val = String(process.env.JIUTIAN_NO_COMPRESS || '').trim().toLowerCase();
  return val === '1' || val === 'true' || val === 'yes';
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function replaceExt(fileName, newExt) {
  const base = path.basename(fileName || 'image', path.extname(fileName || ''));
  return `${base || 'image'}${newExt}`;
}

function buildMeta(originalSize, compressedSize, compressed, extra = {}) {
  const savedBytes = Math.max(0, originalSize - compressedSize);
  const savedPercent =
    originalSize > 0 ? Number(((savedBytes / originalSize) * 100).toFixed(1)) : 0;
  return {
    compressed,
    originalSize,
    compressedSize,
    savedBytes,
    savedPercent,
    ...extra,
  };
}

function loadSharp() {
  if (sharpLoader === undefined) {
    try {
      sharpLoader = require('sharp');
    } catch {
      sharpLoader = null;
    }
  }
  return sharpLoader;
}

function checkExecutable(cmd, args = ['-version']) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    try {
      const child = spawn(cmd, args, { stdio: 'ignore', windowsHide: true });
      child.on('error', () => done(false));
      child.on('close', (code) => done(code === 0));
    } catch {
      done(false);
    }
  });
}

function resolveFfmpegPath() {
  if (!ffmpegPathPromise) {
    ffmpegPathPromise = (async () => {
      if (await checkExecutable('ffmpeg')) {
        return 'ffmpeg';
      }
      try {
        const binPath = require('ffmpeg-static');
        if (typeof binPath === 'string' && binPath && fs.existsSync(binPath)) {
          return binPath;
        }
      } catch {
        // ignore
      }
      return null;
    })();
  }
  return ffmpegPathPromise;
}

function isCompressibleImage(fileName, mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  const ext = path.extname(String(fileName || '')).toLowerCase();
  if (mime === 'image/gif' || mime === 'image/svg+xml' || ext === '.gif' || ext === '.svg') {
    return false;
  }
  return COMPRESSIBLE_IMAGE_MIMES.has(mime) || COMPRESSIBLE_IMAGE_EXTS.has(ext);
}

function isCompressibleVideo(fileName, mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  const ext = path.extname(String(fileName || '')).toLowerCase();
  return mime.startsWith('video/') || COMPRESSIBLE_VIDEO_EXTS.has(ext);
}

async function compressImageBuffer(
  buffer,
  fileName,
  mimeType = 'application/octet-stream',
  options = {}
) {
  const inputBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const originalSize = inputBuffer.length;

  if (options.disabled || isCompressionGloballyDisabled()) {
    return {
      buffer: inputBuffer,
      fileName,
      mimeType,
      meta: buildMeta(originalSize, originalSize, false, { reason: 'disabled' }),
    };
  }

  if (!isCompressibleImage(fileName, mimeType)) {
    return {
      buffer: inputBuffer,
      fileName,
      mimeType,
      meta: buildMeta(originalSize, originalSize, false, { reason: 'unsupported_format' }),
    };
  }

  const sharp = loadSharp();
  if (!sharp) {
    return {
      buffer: inputBuffer,
      fileName,
      mimeType,
      meta: buildMeta(originalSize, originalSize, false, {
        reason: 'sharp_unavailable',
        warning: '未安装 sharp，跳过图片自动压缩直接上传原图',
      }),
    };
  }

  const maxWidth = Number(options.maxWidth) || DEFAULT_IMAGE_MAX_WIDTH;
  const quality = Number(options.quality) || DEFAULT_IMAGE_QUALITY;

  try {
    const outBuffer = await sharp(inputBuffer, { failOn: 'none' })
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer();

    if (outBuffer.length > 0 && outBuffer.length < originalSize) {
      return {
        buffer: outBuffer,
        fileName: replaceExt(fileName, '.webp'),
        mimeType: 'image/webp',
        meta: buildMeta(originalSize, outBuffer.length, true, { format: 'webp', maxWidth, quality }),
      };
    }

    return {
      buffer: inputBuffer,
      fileName,
      mimeType,
      meta: buildMeta(originalSize, originalSize, false, { reason: 'larger_than_original' }),
    };
  } catch (err) {
    return {
      buffer: inputBuffer,
      fileName,
      mimeType,
      meta: buildMeta(originalSize, originalSize, false, {
        reason: 'compress_failed',
        warning: `图片压缩失败，已回退原图: ${err.message}`,
      }),
    };
  }
}

async function compressVideoFile(filePath, options = {}) {
  const resolved = path.resolve(String(filePath || ''));
  const fileName = path.basename(resolved);
  const originalSize = fs.statSync(resolved).size;
  const noop = async () => {};

  if (options.disabled || isCompressionGloballyDisabled()) {
    return {
      uploadPath: resolved,
      fileName,
      mimeType: options.mimeType || 'video/mp4',
      cleanup: noop,
      meta: buildMeta(originalSize, originalSize, false, { reason: 'disabled' }),
    };
  }

  const ffmpegBin = await resolveFfmpegPath();
  if (!ffmpegBin) {
    return {
      uploadPath: resolved,
      fileName,
      mimeType: options.mimeType || 'video/mp4',
      cleanup: noop,
      meta: buildMeta(originalSize, originalSize, false, {
        reason: 'ffmpeg_unavailable',
        warning: '未检测到 ffmpeg，跳过视频自动压缩直接上传原视频（可安装系统 ffmpeg 或运行 pnpm add ffmpeg-static）',
      }),
    };
  }

  const maxWidth = Number(options.maxWidth) || DEFAULT_VIDEO_MAX_WIDTH;
  const crf = Number(options.crf) || DEFAULT_VIDEO_CRF;
  const preset = options.preset || DEFAULT_VIDEO_PRESET;
  const audioBitrate = options.audioBitrate || DEFAULT_VIDEO_AUDIO_BITRATE;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jiutian-video-'));
  const outName = replaceExt(fileName, '.mp4');
  const outPath = path.join(tmpDir, outName);

  const cleanup = async () => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  };

  const args = [
    '-y',
    '-i',
    resolved,
    '-vf',
    `scale='min(${maxWidth},iw)':-2`,
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-c:a',
    'aac',
    '-b:a',
    audioBitrate,
    outPath,
  ];

  try {
    await new Promise((resolve, reject) => {
      let stderrTail = '';
      const child = spawn(ffmpegBin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      child.stderr.on('data', (chunk) => {
        stderrTail = (stderrTail + chunk.toString()).slice(-1500);
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0 && fs.existsSync(outPath)) {
          resolve();
        } else {
          reject(new Error(`ffmpeg 退出码 ${code}: ${stderrTail.trim()}`));
        }
      });
    });

    const compressedSize = fs.statSync(outPath).size;
    if (compressedSize > 0 && compressedSize < originalSize) {
      return {
        uploadPath: outPath,
        fileName: outName,
        mimeType: 'video/mp4',
        cleanup,
        meta: buildMeta(originalSize, compressedSize, true, { format: 'mp4', maxWidth, crf }),
      };
    }

    await cleanup();
    return {
      uploadPath: resolved,
      fileName,
      mimeType: options.mimeType || 'video/mp4',
      cleanup: noop,
      meta: buildMeta(originalSize, originalSize, false, { reason: 'larger_than_original' }),
    };
  } catch (err) {
    await cleanup();
    return {
      uploadPath: resolved,
      fileName,
      mimeType: options.mimeType || 'video/mp4',
      cleanup: noop,
      meta: buildMeta(originalSize, originalSize, false, {
        reason: 'compress_failed',
        warning: `视频压缩失败，已回退原视频: ${err.message}`,
      }),
    };
  }
}

function logCompressionMeta(kind, fileName, meta) {
  if (!meta) return;
  if (meta.compressed) {
    console.error(
      `[jiutian] ${kind}已自动压缩: ${fileName} (${formatBytes(meta.originalSize)} → ${formatBytes(meta.compressedSize)}, 节省 ${meta.savedPercent}%)`
    );
  } else if (meta.warning) {
    console.error(`[jiutian] ${meta.warning}`);
  }
}

module.exports = {
  formatBytes,
  isCompressibleImage,
  isCompressibleVideo,
  compressImageBuffer,
  compressVideoFile,
  logCompressionMeta,
};
